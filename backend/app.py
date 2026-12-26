"""TableTalk backend: a standard Python web app (WSGI) with no packages to install.

    application = create_app(FileStorage("backend/data"), secret="at least 32 characters")

Guests (no login)
    GET  /api/health
    GET  /api/restaurants/<cafe>              also /categories and /items
    POST /api/feedback                        {restaurantId, table, mood, reasons, comment}
    GET  /api/photos/<cafe>/<name>.jpg
Console (Authorization: Bearer <token>); the login decides the cafe, never the request
    POST /api/console/login                   {username, password} -> {token}
    GET  /api/console/edits | history | feedback
    POST /api/console/save | restore | photo

Table ordering and guest phone login are switched off in the menu (js/config.js), so they aren't here.
Errors are {message, code}, which js/services/http.js already understands.
"""
import base64
import hashlib
import json
import logging
import re
import time

from . import security
from .menu import PARTS, apply_edits, check_menu
from .storage import Conflict

log = logging.getLogger("tabletalk")
STATUS = {200: "OK", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict",
          413: "Payload Too Large", 422: "Unprocessable Entity", 429: "Too Many Requests", 500: "Internal Server Error"}
MOODS = ("bad", "okay", "good", "great")
REASONS = ("food", "beverage", "service", "ambience")
SMALL, LARGE = 8_000, 9_000_000


class Problem(Exception):
    def __init__(self, status, code, message):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def _text(value, limit):
    return value.strip()[:limit] if isinstance(value, str) else ""


class App:
    def __init__(self, storage, secret, photo_base="api/photos", trusted_proxies=0):
        """photo_base: where the browser loads uploaded photos from. trusted_proxies: how many proxies or load
        balancers of yours sit in front, so guests are told apart by their own address."""
        if len(secret or "") < 32:
            raise ValueError("Set a secret of at least 32 characters.")
        self.store, self.secret = storage, secret
        self.photo_base, self.trusted_proxies = photo_base.rstrip("/"), trusted_proxies

    # ---------- plumbing ----------
    def __call__(self, environ, start_response):
        headers = [("X-Content-Type-Options", "nosniff")]
        try:
            status, body, extra = self.route(environ)
        except Problem as p:
            status, body, extra = p.status, {"message": p.message, "code": p.code}, []
        except Exception:
            log.exception("Request failed")  # details stay in the log, never in the answer
            status, body, extra = 500, {"message": "Something went wrong. Try again.", "code": "server_error"}, []
        if not isinstance(body, bytes):
            body = json.dumps(body, ensure_ascii=False).encode()
            headers += [("Content-Type", "application/json; charset=utf-8"), ("Cache-Control", "no-store")]
        headers += extra + [("Content-Length", str(len(body)))]
        start_response(f"{status} {STATUS[status]}", headers)
        return [b"" if environ["REQUEST_METHOD"] == "HEAD" else body]

    def route(self, env):
        method, path = env["REQUEST_METHOD"], env.get("PATH_INFO", "")
        method = "GET" if method == "HEAD" else method
        routes = [
            ("GET", r"/api/health", lambda: {"ok": True}),
            ("GET", r"/api/restaurants/([^/]+)", lambda cafe: self.menu(cafe)["restaurant"]),
            ("GET", r"/api/restaurants/([^/]+)/(categories|items)", lambda cafe, part: self.menu(cafe)[part]),
            ("POST", r"/api/feedback", lambda: self.send_feedback(env)),
            ("GET", r"/api/photos/([^/]+)/([^/]+)", self.photo),
            ("POST", r"/api/console/login", lambda: self.login(env)),
            ("GET", r"/api/console/(edits|history|feedback)", lambda name: getattr(self, f"console_{name}")(self.who(env))),
            ("POST", r"/api/console/(save|restore|photo)", lambda name: getattr(self, f"console_{name}")(self.who(env), self.body(env, LARGE))),
        ]
        found = False
        for verb, pattern, run in routes:
            match = re.fullmatch(pattern, path)
            if match and verb == method:
                result = run(*match.groups())
                return result if isinstance(result, tuple) else (200, result, [])
            found = found or bool(match)
        raise Problem(405, "method_not_allowed", "That can't be done here.") if found else Problem(404, "not_found", "Not found.")

    def body(self, env, limit):
        try:
            size = int(env.get("CONTENT_LENGTH") or 0)
        except ValueError:
            size = 0
        if size > limit:
            raise Problem(413, "too_large", "That's too large to send.")
        try:
            data = json.loads(env["wsgi.input"].read(size))
        except (ValueError, RecursionError):
            data = None
        if not isinstance(data, dict):
            raise Problem(400, "bad_request", "The request couldn't be read.")
        return data

    def caller(self, env):
        chain = [p.strip() for p in env.get("HTTP_X_FORWARDED_FOR", "").split(",") if p.strip()]
        n = self.trusted_proxies
        # Counted from the right: entries further left can be made up by the caller.
        return chain[-n] if 0 < n <= len(chain) else env.get("REMOTE_ADDR", "")

    # ---------- guests ----------
    def original(self, cafe):
        menu = self.store.get_menu(cafe)
        if not menu:
            raise Problem(404, "restaurant_not_found", "We couldn't find this restaurant. Scan the QR code on your table again.")
        return menu

    def menu(self, cafe):
        return apply_edits(self.original(cafe), self.store.get_edits(cafe)[0])

    def send_feedback(self, env):
        data = self.body(env, SMALL)
        cafe, reasons = data.get("restaurantId"), data.get("reasons")
        self.original(cafe)
        if data.get("mood") not in MOODS:
            raise Problem(422, "invalid_mood", "Pick how your visit was.")
        # Generous, because everyone on the cafe's Wi-Fi shares one address.
        if self.store.hit(f"feedback:{cafe}:{self.caller(env)}", 600) > 60:
            raise Problem(429, "too_many", "Too much feedback at once. Try again in a few minutes.")
        entry = {"at": int(time.time() * 1000), "table": re.sub(r"[^\w-]", "", str(data.get("table") or ""))[:8], "mood": data["mood"],
                 "reasons": [r for r in REASONS if isinstance(reasons, list) and r in reasons], "comment": _text(data.get("comment"), 500)}
        self.store.add_feedback(cafe, entry)
        return {"ok": True}

    def photo(self, cafe, name):
        data = self.store.get_photo(cafe, name)
        if data is None:
            raise Problem(404, "not_found", "Not found.")
        # The name changes whenever the photo does, so phones may keep it for good.
        return 200, data, [("Content-Type", "image/jpeg"), ("Cache-Control", "public, max-age=31536000, immutable")]

    # ---------- console ----------
    def login(self, env):
        data = self.body(env, SMALL)
        username, password = _text(data.get("username"), 60).lower(), data.get("password")
        password = password if isinstance(password, str) else ""
        tries = max(self.store.hit(f"login:{username}", 900), self.store.hit(f"login-from:{self.caller(env)}", 900) // 3)
        if tries > 10:
            raise Problem(429, "too_many", "Too many tries. Wait 15 minutes, then try again.")
        found = self.store.get_login(username)
        if not security.password_matches(password, found and found["password"]):
            raise Problem(401, "wrong_login", "That name or password isn't right.")
        return {"token": security.make_token(self.secret, username, found["password"])}

    def who(self, env):
        """The cafe this login belongs to."""
        kind, _, token = env.get("HTTP_AUTHORIZATION", "").partition(" ")
        read = security.read_token(self.secret, token) if kind == "Bearer" else None
        found = read and self.store.get_login(read[0])
        if not found or not security.token_is_current(read[1], found["password"]):
            raise Problem(401, "login_needed", "Log in to continue.")
        return found["cafe"]

    def console_edits(self, cafe):
        edits, rev = self.store.get_edits(cafe)
        return {"cafe": cafe, "base": self.original(cafe), "edits": edits, "rev": rev}

    def console_history(self, cafe):
        return {"history": self.store.history(cafe)}

    def console_feedback(self, cafe):
        return {"feedback": self.store.feedback(cafe)}

    def _save(self, cafe, edits, rev, note):
        if not isinstance(edits, dict) or any(k not in PARTS or not isinstance(v, PARTS[k]) for k, v in edits.items()):
            raise Problem(422, "bad_edits", "These changes aren't in the right form. Nothing was saved.")
        try:
            wrong = check_menu(apply_edits(self.original(cafe), edits))
        except (KeyError, TypeError, AttributeError, ValueError):
            wrong = "These changes aren't in the right form."
        if wrong:
            raise Problem(422, "bad_edits", f"{wrong} Nothing was saved.")
        try:
            return self.store.save_edits(cafe, edits, rev, note)
        except Conflict:
            raise Problem(409, "conflict", "The menu was changed in another window. Reload this page, then make your change again.") from None

    def console_save(self, cafe, data):
        return {"rev": self._save(cafe, data.get("edits"), data.get("rev"), _text(data.get("note"), 120))}

    def console_restore(self, cafe, data):
        edits = self.store.get_history(cafe, data.get("id"))
        if edits is None:
            raise Problem(404, "not_found", "That earlier version is no longer kept.")
        return {"edits": edits, "rev": self._save(cafe, edits, self.store.get_edits(cafe)[1], "Went back to an earlier version")}

    def console_photo(self, cafe, data):
        try:
            raw = base64.b64decode(data.get("data") or "", validate=True)
        except (ValueError, TypeError):
            raw = b""
        if raw[:3] != b"\xff\xd8\xff" or len(raw) > 6_000_000:
            raise Problem(422, "bad_photo", "That photo couldn't be used. Try a JPG or PNG.")
        slug = re.sub(r"[^a-z0-9]+", "-", _text(data.get("name"), 80).lower()).strip("-")[:40].strip("-") or "photo"
        name = f"{slug}-{hashlib.sha256(raw).hexdigest()[:16]}.jpg"
        self.store.put_photo(cafe, name, raw)
        return {"path": f"{self.photo_base}/{cafe}/{name}"}


def create_app(storage, secret, **options):
    return App(storage, secret, **options)
