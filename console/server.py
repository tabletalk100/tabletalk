"""Menu console: a private page for changing the menu. This computer only.

    python3 console/server.py        # then open http://localhost:5180/console/

Saves changes to js/services/mock/menu-edits.js and photos to assets/img/uploads/.
Every save first keeps the previous version in _menu-history/. Nothing here publishes the live site.
"""
import sys
sys.dont_write_bytecode = True
import base64
import hashlib
import importlib.util
import json
import os
import re
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDITS = os.path.join(ROOT, "js/services/mock/menu-edits.js")
HISTORY = os.path.join(ROOT, "_menu-history")
UPLOADS = os.path.join(ROOT, "assets/img/uploads")
HEAD = ("/* Changes made in the menu console, laid over menu-data.js by menu.js. "
        "Written by console/server.py: edit it there, not here. */\nexport default ")
PARTS = {"added": list, "items": dict, "order": dict, "categories": dict, "categoryOrder": list, "restaurant": dict, "sections": dict}
KEEP = 200
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
lock = threading.Lock()

spec = importlib.util.spec_from_file_location("dev_server", os.path.join(ROOT, "dev-server.py"))
dev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dev)


class Refused(Exception):
    def __init__(self, status, message):
        self.status, self.message = status, message


def read_edits():
    with open(EDITS, encoding="utf-8") as f:
        text = f.read()
    data = json.loads(text.split("export default", 1)[1].strip().rstrip(";"))
    return data, hashlib.sha256(text.encode()).hexdigest()[:16]


def write_edits(data, note):
    before, _ = read_edits()
    os.makedirs(HISTORY, exist_ok=True)
    stamp = f"{int(time.time() * 1000)}"
    with open(os.path.join(HISTORY, stamp + ".json"), "w", encoding="utf-8") as f:
        json.dump({"note": note, "edits": before}, f, ensure_ascii=False)
    for old in history_ids()[KEEP:]:
        os.remove(os.path.join(HISTORY, old + ".json"))
    tmp = EDITS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(HEAD + json.dumps(data, ensure_ascii=False, indent=1) + ";\n")
    os.replace(tmp, EDITS)  # all or nothing, so a crash can't leave half a menu


def read_feedback():
    """Newest first; a damaged line is skipped rather than hiding the rest."""
    out = []
    try:
        with open(os.path.join(dev.FEEDBACK, "feedback.jsonl"), encoding="utf-8") as f:
            for line in f:
                try:
                    out.append(json.loads(line))
                except ValueError:
                    pass
    except FileNotFoundError:
        pass
    return out[::-1][:1000]


def history_ids():
    if not os.path.isdir(HISTORY):
        return []
    return sorted((n[:-5] for n in os.listdir(HISTORY) if re.fullmatch(r"\d+\.json", n)), key=int, reverse=True)


def load_history(hid):
    with open(os.path.join(HISTORY, hid + ".json"), encoding="utf-8") as f:
        return json.load(f)


class Handler(dev.NoCacheHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def log_message(self, fmt, *args):
        if self.command == "POST":
            super().log_message(fmt, *args)

    def reply(self, status, body):
        raw = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        # Only this computer's own address: stops other websites reaching in through a renamed host.
        if self.headers.get("Host") not in HOSTS:
            return self.reply(403, {"error": "Open the console at localhost."})
        path = self.path.split("?")[0]
        if path == "/console":
            self.send_response(301)
            self.send_header("Location", "/console/")
            self.end_headers()
            return None
        if path == "/api/console/edits":
            data, rev = read_edits()
            return self.reply(200, {"edits": data, "rev": rev})
        if path == "/api/console/history":
            return self.reply(200, {"history": [{"id": h, "note": load_history(h).get("note", "")} for h in history_ids()[:50]]})
        if path == "/api/console/feedback":
            return self.reply(200, {"feedback": read_feedback()})
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/feedback" and self.headers.get("Host") in HOSTS:
            return super().do_POST()  # sent from the menu in the preview
        try:
            if self.headers.get("Host") not in HOSTS or self.headers.get("X-Menu-Console") != "1" \
                    or self.headers.get("Origin", "").replace("http://", "") not in HOSTS:
                raise Refused(403, "This request didn't come from the console.")
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= 12_000_000:
                raise Refused(413, "That's too large to save.")
            body = json.loads(self.rfile.read(size))
            route = {"/api/console/save": self.save, "/api/console/restore": self.restore, "/api/console/photo": self.photo}.get(self.path)
            if not route or not isinstance(body, dict):
                raise Refused(404, "Unknown request.")
            with lock:
                self.reply(200, route(body))
        except Refused as e:
            self.close_connection = True
            self.reply(e.status, {"error": e.message})
        except (ValueError, KeyError, TypeError):
            self.reply(400, {"error": "The console sent something that couldn't be read. Nothing was saved."})

    def save(self, body):
        edits = body["edits"]
        if not isinstance(edits, dict) or any(k not in PARTS or not isinstance(v, PARTS[k]) for k, v in edits.items()):
            raise Refused(422, "These changes aren't in the right form. Nothing was saved.")
        if body.get("rev") != read_edits()[1]:
            raise Refused(409, "The menu was changed in another window. Reload this page, then make your change again.")
        write_edits(edits, str(body.get("note", ""))[:120])
        return {"rev": read_edits()[1]}

    def restore(self, body):
        hid = str(body["id"])
        if hid not in history_ids():
            raise Refused(404, "That earlier version is no longer kept.")
        edits = load_history(hid)["edits"]
        write_edits(edits, "Went back to an earlier version")
        return {"edits": edits, "rev": read_edits()[1]}

    def photo(self, body):
        raw = base64.b64decode(body["data"], validate=True)
        if raw[:3] != b"\xff\xd8\xff" or len(raw) > 6_000_000:
            raise Refused(422, "That photo couldn't be used. Try a JPG or PNG.")
        slug = re.sub(r"[^a-z0-9]+", "-", str(body.get("name", "")).lower()).strip("-")[:40] or "photo"
        os.makedirs(UPLOADS, exist_ok=True)
        name = f"{slug}-{hashlib.sha256(raw).hexdigest()[:10]}.jpg"
        with open(os.path.join(UPLOADS, name), "wb") as f:
            f.write(raw)
        return {"path": f"assets/img/uploads/{name}"}


if __name__ == "__main__":
    print(f"Menu console on http://localhost:{PORT}/console/", flush=True)
    dev.Server(("127.0.0.1", PORT), Handler).serve_forever()
