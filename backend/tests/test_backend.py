"""python3 -m unittest discover -s backend/tests -t .      (needs node for the comparison with the menu's own code)"""
import base64
import io
import json
import os
import random
import shutil
import subprocess
import tempfile
import threading
import unittest
from unittest import mock

from backend import manage, security
from backend.app import create_app
from backend.menu import apply_edits, check_menu
from backend.storage import Conflict, FileStorage

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NODE = shutil.which("node") or "/opt/homebrew/bin/node"
MENU = json.loads(subprocess.run([NODE, os.path.join(ROOT, "backend/export-menu.mjs")], capture_output=True, check=True).stdout)
SECRET = "s" * 40
JPG = base64.b64encode(b"\xff\xd8\xff" + b"0" * 50).decode()


class Case(unittest.TestCase):
    def setUp(self):
        fast = mock.patch.object(security, "ROUNDS", 1000)
        fast.start(); self.addCleanup(fast.stop)
        self.dir = tempfile.mkdtemp(); self.addCleanup(shutil.rmtree, self.dir)
        self.store = FileStorage(self.dir)
        other = json.loads(json.dumps(MENU)); other["restaurant"].update(id="other", name="Other")
        self.store.put_menu("lorella", MENU); self.store.put_menu("other", other)
        for cafe in ("lorella", "other"):
            self.store.put_login(cafe, cafe, security.hash_password(f"{cafe}-password"))
        self.app = create_app(self.store, SECRET)

    def call(self, method, path, body=None, token=None, app=None, **env):
        raw = body if isinstance(body, bytes) else json.dumps(body).encode() if body is not None else b""
        env = {"REQUEST_METHOD": method, "PATH_INFO": path, "CONTENT_LENGTH": str(len(raw)), "wsgi.input": io.BytesIO(raw), "REMOTE_ADDR": "1.1.1.1", **env}
        if token:
            env["HTTP_AUTHORIZATION"] = f"Bearer {token}"
        got = {}
        out = b"".join((app or self.app)(env, lambda status, headers: got.update(status=int(status[:3]), headers=dict(headers))))
        return got["status"], json.loads(out) if "json" in got["headers"]["Content-Type"] else out

    def login(self, name="lorella"):
        return self.call("POST", "/api/console/login", {"username": name, "password": f"{name}-password"})[1]["token"]


class MenuRules(unittest.TestCase):
    def test_same_as_the_menu_itself(self):
        rnd = random.Random(7)
        ids, cats = [i["id"] for i in MENU["items"]], [c["id"] for c in MENU["categories"]]
        cases = [{}]
        for n in range(150):
            e = {"items": {i: rnd.choice([{"price": 5}, {"hidden": True}, {"badge": None}, {"details": {"allergens": None}}, {"nutritionInfo": {"fat": "1 g"}},
                                          {"categoryId": rnd.choice(cats)}, {"outOfStock": True}, {"keywords": []}]) for i in rnd.sample(ids, 12)}}
            e["order"] = {c: rnd.sample(ids + ["gone"], 20) for c in rnd.sample(cats, 3)}
            e["categories"] = {rnd.choice(cats): rnd.choice([{"hidden": True}, {"backSoon": None}, {"name": "X"}])}
            e["categoryOrder"] = rnd.sample(cats, rnd.randint(0, len(cats)))
            e["added"] = [{"id": f"n-{n}", "categoryId": rnd.choice(cats + ["gone"]), "name": "New", "price": 1}]
            e["restaurant"] = rnd.choice([{}, {"about": {"phone": "1"}}, {"heroes": ["a.jpg"]}])
            e["sections"] = rnd.choice([{}, {"promo": {"hidden": True}}, {"breakfast": {"slots": {"0": {"items": ["sw-01"]}, "3": {"title": "T"}}}}, {"bestsellers": {"title": "T", "hidden": None}}])
            cases.append(e)
        done = subprocess.run([NODE, os.path.join(ROOT, "backend/tests/apply.mjs")], input=json.dumps({"base": MENU, "cases": cases}), capture_output=True, text=True, check=True)
        before = json.dumps(MENU)
        for edits, theirs in zip(cases, json.loads(done.stdout)):
            self.assertEqual(apply_edits(MENU, edits), theirs)
        self.assertEqual(json.dumps(MENU), before, "the original menu must not be changed")
        self.assertEqual(apply_edits(MENU, {}), MENU)
        self.assertIsNone(check_menu(MENU))


class Guests(Case):
    def test_menu(self):
        self.assertEqual(self.call("GET", "/api/restaurants/lorella"), (200, MENU["restaurant"]))
        self.assertEqual(self.call("GET", "/api/restaurants/lorella/items")[1], MENU["items"])
        self.assertEqual(self.call("GET", "/api/restaurants/lorella/categories")[1], MENU["categories"])
        for bad in ("nope", "..", "../lorella", "Lorella", ""):
            self.assertEqual(self.call("GET", f"/api/restaurants/{bad}")[0], 404, bad)
        self.assertEqual(self.call("DELETE", "/api/restaurants/lorella")[0], 405)

    def test_feedback(self):
        send = lambda **k: self.call("POST", "/api/feedback", {"restaurantId": "lorella", "table": "12", "mood": "good", **k})[0]
        self.assertEqual(send(reasons=["service", "food", "x"], comment=" ठीक <b> " + "a" * 900), 200)
        self.assertEqual(send(reasons="food", comment=5, table={"a": 1}), 200)
        self.assertEqual(send(mood="zzz"), 422)
        self.assertEqual(send(mood=["good"]), 422)
        self.assertEqual(send(restaurantId="nope"), 404)
        self.assertEqual(send(restaurantId=None), 404)
        self.assertEqual(send(comment="a" * 9000), 413)
        for raw in (b"", b"[1]", b"{", b"\xff"):
            self.assertEqual(self.call("POST", "/api/feedback", raw)[0], 400)
        rows = self.call("GET", "/api/console/feedback", token=self.login())[1]["feedback"]
        self.assertEqual(len(rows), 2)
        self.assertEqual((rows[1]["reasons"], len(rows[1]["comment"]), rows[1]["table"]), (["food", "service"], 500, "12"))
        self.assertEqual(self.call("GET", "/api/console/feedback", token=self.login("other"))[1]["feedback"], [])

    def test_feedback_limit_is_per_guest_address(self):
        body = {"restaurantId": "lorella", "mood": "good"}
        app = create_app(self.store, SECRET, trusted_proxies=1)
        seen = [self.call("POST", "/api/feedback", body, app=app, HTTP_X_FORWARDED_FOR=f"9.9.9.{n}, 2.2.2.2")[0] for n in range(61)]
        self.assertEqual((seen[59], seen[60]), (200, 429), "a made-up address must not get round the limit")
        self.assertEqual(self.call("POST", "/api/feedback", body, app=app, HTTP_X_FORWARDED_FOR="3.3.3.3")[0], 200)


class Console(Case):
    def test_needs_login(self):
        good = self.login()
        for name in ("edits", "history", "feedback"):
            for token in (None, "x", "x.y", good[:-1] + ("0" if good[-1] != "0" else "1"), good.split(".")[0] + ".", "é.é"):
                self.assertEqual(self.call("GET", f"/api/console/{name}", token=token)[0], 401)
        for name in ("save", "restore", "photo"):
            self.assertEqual(self.call("POST", f"/api/console/{name}", {})[0], 401)
        self.assertEqual(self.call("GET", "/api/console/edits", token=good)[0], 200)
        with mock.patch("backend.security.time.time", return_value=9e9):
            self.assertEqual(self.call("GET", "/api/console/edits", token=good)[0], 401)
        self.assertEqual(self.call("GET", "/api/console/edits", token=security.make_token("z" * 40, "lorella", self.store.get_login("lorella")["password"]))[0], 401)
        self.store.put_login("lorella", "lorella", security.hash_password("a new password"))
        self.assertEqual(self.call("GET", "/api/console/edits", token=good)[0], 401, "a new password ends old logins")

    def test_wrong_password_and_lockout(self):
        wrong = lambda name: self.call("POST", "/api/console/login", {"username": name, "password": "no"})
        self.assertEqual(wrong("lorella")[0], 401)
        self.assertEqual(wrong("lorella")[1], wrong("nobody")[1], "must not reveal which names exist")
        for _ in range(8):
            wrong("lorella")
        self.assertEqual(self.call("POST", "/api/console/login", {"username": "lorella", "password": "lorella-password"})[0], 429)

    def test_save_conflict_history_restore(self):
        t = self.login()
        rev = self.call("GET", "/api/console/edits", token=t)[1]["rev"]
        save = lambda edits, rev, token=t: self.call("POST", "/api/console/save", {"edits": edits, "rev": rev, "note": "n"}, token)
        code, out = save({"items": {"st-01": {"price": 325}}}, rev)
        self.assertEqual(code, 200)
        self.assertEqual(save({}, rev)[0], 409)
        price = lambda cafe: next(i["price"] for i in self.call("GET", f"/api/restaurants/{cafe}/items")[1] if i["id"] == "st-01")
        self.assertEqual((price("lorella"), price("other")), (325, 319), "one cafe's change must not reach another")
        for bad in ({"x": {}}, {"items": []}, None, {"items": {"st-01": {"price": 0}}}, {"items": {"st-01": {"price": "9"}}}, {"items": {"st-01": 5}}, {"added": [{}]},
                    {"added": [{"id": "st-02", "categoryId": "starters", "name": "Twin", "price": 1}]}, {"restaurant": {"reviewUrl": "javascript:alert(1)"}},
                    {"restaurant": {"heroes": []}}, {"order": {"starters": 5}}, {"sections": {"breakfast": {"slots": 5}}}, {"items": {"st-01": {"name": " "}}}):
            self.assertEqual(save(bad, out["rev"])[0], 422, bad)
        rows = self.call("GET", "/api/console/history", token=t)[1]["history"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(self.call("POST", "/api/console/restore", {"id": rows[0]["id"]}, self.login("other"))[0], 404)
        self.assertEqual(self.call("POST", "/api/console/restore", {"id": "../edits"}, t)[0], 404)
        self.assertEqual(self.call("POST", "/api/console/restore", {"id": rows[0]["id"]}, t)[1]["edits"], {})
        self.assertEqual(price("lorella"), 319)

    def test_only_one_of_many_saves_at_once_wins(self):
        wins = []
        def go(n):
            try:
                wins.append(self.store.save_edits("lorella", {"items": {"st-01": {"price": n}}}, "0", "n"))
            except Conflict:
                pass
        threads = [threading.Thread(target=go, args=(n,)) for n in range(1, 21)]
        [t.start() for t in threads]; [t.join() for t in threads]
        self.assertEqual((len(wins), len(self.store.history("lorella"))), (1, 1))

    def test_photo(self):
        t = self.login()
        path = self.call("POST", "/api/console/photo", {"name": "../../Café Pizza!", "data": JPG}, t)[1]["path"]
        self.assertRegex(path, r"^api/photos/lorella/[a-z0-9-]+\.jpg$")
        self.assertEqual(self.call("GET", "/" + path), (200, base64.b64decode(JPG)))
        for bad in ("", "###", base64.b64encode(b"<svg>").decode(), None, 5):
            self.assertEqual(self.call("POST", "/api/console/photo", {"name": "x", "data": bad}, t)[0], 422, bad)
        for bad in ("lorella/../menu.json", "lorella/..%2fmenu.json", "../logins.json", "lorella/menu.json"):
            self.assertEqual(self.call("GET", f"/api/photos/{bad}")[0], 404, bad)


class Setup(Case):
    def test_manage(self):
        path = os.path.join(self.dir, "m.json")
        with open(path, "w") as f:
            json.dump(MENU, f)
        with mock.patch.dict(os.environ, TABLETALK_DATA=os.path.join(self.dir, "new")), mock.patch("builtins.print"):
            self.assertIn("no cafe", manage.main(["set-password", "a", "lorella"], ask=lambda _: "x" * 12))
            self.assertIn("different", manage.main(["add-cafe", "other", path]))
            self.assertIsNone(manage.main(["add-cafe", "lorella", path]))
            self.assertIn("too short", manage.main(["set-password", "a", "lorella"], ask=lambda _: "short"))
            self.assertIsNone(manage.main(["set-password", "A", "lorella"], ask=lambda _: "x" * 12))
            self.assertEqual(FileStorage(os.path.join(self.dir, "new")).get_login("a")["cafe"], "lorella")

    def test_needs_a_real_secret(self):
        for bad in ("", None, "short"):
            self.assertRaises(ValueError, create_app, self.store, bad)

    def test_errors_do_not_leak(self):
        with mock.patch.object(self.store, "get_menu", side_effect=RuntimeError("/secret/path")), self.assertLogs("tabletalk"):
            code, body = self.call("GET", "/api/restaurants/lorella")
        self.assertEqual((code, "secret" in json.dumps(body)), (500, False))


if __name__ == "__main__":
    unittest.main()
