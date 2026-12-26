"""Where everything is kept. This is the only file that knows about storage.

FileStorage keeps each cafe in its own folder. To use a database instead, write a class with the same
methods as Storage and pass it to create_app(); nothing else needs to change.
"""
import fcntl
import json
import os
import re
import secrets
import threading
import time
from contextlib import contextmanager

CAFE_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
PHOTO_NAME = re.compile(r"[a-z0-9-]{1,80}\.jpg")
KEEP_HISTORY = 200


class Conflict(Exception):
    """The menu was changed by someone else since it was loaded."""


class Storage:
    def get_menu(self, cafe):
        """The cafe's original menu {restaurant, categories, items}, or None if there is no such cafe."""
        raise NotImplementedError

    def put_menu(self, cafe, menu):
        raise NotImplementedError

    def get_edits(self, cafe):
        """(edits, rev). rev changes on every save."""
        raise NotImplementedError

    def save_edits(self, cafe, edits, rev, note):
        """Saves only if rev is still current, else raises Conflict. Must be all-or-nothing, and must also add the
        previous edits to the history. Returns the new rev."""
        raise NotImplementedError

    def history(self, cafe, limit=50):
        """[{id, note}], newest first. id is the time in milliseconds."""
        raise NotImplementedError

    def get_history(self, cafe, history_id):
        """The edits as they were before that change, or None."""
        raise NotImplementedError

    def add_feedback(self, cafe, entry):
        raise NotImplementedError

    def feedback(self, cafe, limit=1000):
        """Newest first."""
        raise NotImplementedError

    def put_photo(self, cafe, name, data):
        raise NotImplementedError

    def get_photo(self, cafe, name):
        raise NotImplementedError

    def get_login(self, username):
        """{cafe, password} (password is a hash), or None."""
        raise NotImplementedError

    def put_login(self, username, cafe, password_hash):
        raise NotImplementedError

    def hit(self, key, seconds):
        """Counts one use of key and returns how many there were in the current window of that many seconds."""
        raise NotImplementedError


class FileStorage(Storage):
    def __init__(self, folder):
        self.folder = os.path.abspath(folder)
        self._hits, self._lock = {}, threading.Lock()

    # Cafe ids become folder names, so anything but a plain id is treated as "no such cafe".
    def _path(self, cafe, *parts):
        if not isinstance(cafe, str) or not CAFE_ID.fullmatch(cafe):
            raise KeyError(cafe)
        return os.path.join(self.folder, "cafes", cafe, *parts)

    @staticmethod
    def _read(path, default=None):
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except FileNotFoundError:
            return default

    @staticmethod
    def _write(path, data):
        """Writes beside the file, then swaps it in, so a crash can't leave half a file."""
        os.makedirs(os.path.dirname(path), exist_ok=True)
        raw = data if isinstance(data, bytes) else json.dumps(data, ensure_ascii=False, indent=1).encode()
        tmp = f"{path}.{secrets.token_hex(4)}.tmp"
        with open(tmp, "wb") as f:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)

    @contextmanager
    def _locked(self, name):
        os.makedirs(self.folder, exist_ok=True)
        with open(os.path.join(self.folder, f".{name}.lock"), "w") as f:
            fcntl.flock(f, fcntl.LOCK_EX)  # also holds between separate server processes
            yield

    def get_menu(self, cafe):
        try:
            return self._read(self._path(cafe, "menu.json"))
        except KeyError:
            return None

    def put_menu(self, cafe, menu):
        self._write(self._path(cafe, "menu.json"), menu)

    def get_edits(self, cafe):
        saved = self._read(self._path(cafe, "edits.json"), {"rev": "0", "edits": {}})
        return saved["edits"], saved["rev"]

    def save_edits(self, cafe, edits, rev, note):
        with self._locked(cafe):
            before, current = self.get_edits(cafe)
            if rev != current:
                raise Conflict
            ids = self._history_ids(cafe)
            stamp = max(int(time.time() * 1000), ids[0] + 1 if ids else 0)
            self._write(self._path(cafe, "history", f"{stamp}.json"), {"note": note, "edits": before})
            new = secrets.token_hex(8)
            self._write(self._path(cafe, "edits.json"), {"rev": new, "edits": edits})
            for old in self._history_ids(cafe)[KEEP_HISTORY:]:
                os.remove(self._path(cafe, "history", f"{old}.json"))
            return new

    def _history_ids(self, cafe):
        try:
            names = os.listdir(self._path(cafe, "history"))
        except FileNotFoundError:
            return []
        return sorted((int(n[:-5]) for n in names if re.fullmatch(r"\d+\.json", n)), reverse=True)

    def history(self, cafe, limit=50):
        rows = [(i, self._read(self._path(cafe, "history", f"{i}.json"))) for i in self._history_ids(cafe)[:limit]]
        return [{"id": str(i), "note": row["note"]} for i, row in rows if row]

    def get_history(self, cafe, history_id):
        if not re.fullmatch(r"\d{1,20}", str(history_id)):
            return None
        row = self._read(self._path(cafe, "history", f"{history_id}.json"))
        return row and row["edits"]

    def add_feedback(self, cafe, entry):
        with self._locked(cafe):
            with open(self._path(cafe, "feedback.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")

    def feedback(self, cafe, limit=1000):
        try:
            with open(self._path(cafe, "feedback.jsonl"), encoding="utf-8") as f:
                lines = f.readlines()[-limit:]
        except FileNotFoundError:
            return []
        out = []
        for line in reversed(lines):
            try:
                out.append(json.loads(line))
            except ValueError:
                pass  # one damaged line must not hide the rest
        return out

    def put_photo(self, cafe, name, data):
        if not PHOTO_NAME.fullmatch(name):
            raise ValueError(name)
        self._write(self._path(cafe, "photos", name), data)

    def get_photo(self, cafe, name):
        if not PHOTO_NAME.fullmatch(name):
            return None
        try:
            with open(self._path(cafe, "photos", name), "rb") as f:
                return f.read()
        except (FileNotFoundError, KeyError):
            return None

    def get_login(self, username):
        return self._read(os.path.join(self.folder, "logins.json"), {}).get(username)

    def put_login(self, username, cafe, password_hash):
        with self._locked("logins"):
            path = os.path.join(self.folder, "logins.json")
            self._write(path, {**self._read(path, {}), username: {"cafe": cafe, "password": password_hash}})

    def hit(self, key, seconds):
        # Kept in memory: enough for one server. A shared database should count here once there are several.
        now = time.time()
        with self._lock:
            if len(self._hits) > 10_000:
                self._hits = {k: v for k, v in self._hits.items() if v[1] > now}
            count, until = self._hits.get(key, (0, 0))
            count, until = (count + 1, until) if until > now else (1, now + seconds)
            self._hits[key] = (count, until)
            return count
