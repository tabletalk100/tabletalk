"""Runs the whole thing on this computer: menu, console and backend together. For trying it out, not for production.

    python3 -m backend.run            http://localhost:5190/?r=lorella&t=12   and   http://localhost:5190/console/
    python3 -m backend.run --lan      also for phones on the same Wi-Fi
"""
import mimetypes
import os
import secrets
import sys
import urllib.parse
from socketserver import ThreadingMixIn
from wsgiref.simple_server import WSGIRequestHandler, WSGIServer, make_server

from .app import create_app
from .storage import FileStorage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC = ("index.html", "css/", "js/", "assets/", "console/")  # nothing else in the project is served
CONFIG = b'<script>window.__TABLETALK_CONFIG__ = { apiBaseUrl: "/api", useMocks: false };</script>\n  '


class Server(ThreadingMixIn, WSGIServer):
    daemon_threads = True
    request_queue_size = 128


class Quiet(WSGIRequestHandler):
    def address_string(self):
        return self.client_address[0]

    def log_request(self, code="-", size="-"):
        if self.command == "POST" or str(code)[:1] in "45":
            super().log_request(code, size)


def with_site(app):
    def serve(env, start):
        path = urllib.parse.unquote(env.get("PATH_INFO", ""))
        if path.startswith("/api/"):
            return app(env, start)
        name = path.lstrip("/") + ("index.html" if path.endswith("/") else "")
        full = os.path.realpath(os.path.join(ROOT, name))
        inside = os.path.relpath(full, ROOT)
        if "\0" in name or not inside.startswith(PUBLIC) or inside.endswith(".py") or not os.path.isfile(full):
            start("404 Not Found", [("Content-Type", "text/plain")])
            return [b"Not found"]
        with open(full, "rb") as f:
            data = f.read()
        if inside == "index.html":
            data = data.replace(b'<script type="module" src="js/main.js">', CONFIG + b'<script type="module" src="js/main.js">')
        kind = "text/javascript" if full.endswith(".js") else mimetypes.guess_type(full)[0] or "application/octet-stream"
        start("200 OK", [("Content-Type", kind), ("Content-Length", str(len(data))), ("Cache-Control", "no-store")])
        return [data]
    return serve


def local_secret(folder):
    path = os.path.join(folder, "secret")
    if not os.path.exists(path):
        os.makedirs(folder, exist_ok=True)
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as f:
            f.write(secrets.token_hex(32))
    with open(path) as f:
        return f.read()


if __name__ == "__main__":
    data = os.environ.get("TABLETALK_DATA") or os.path.join(ROOT, "backend", "data")
    port = int(next((a for a in sys.argv[1:] if a.isdigit()), 5190))
    app = with_site(create_app(FileStorage(data), local_secret(data)))
    print(f"TableTalk on http://localhost:{port}", flush=True)
    make_server("0.0.0.0" if "--lan" in sys.argv else "127.0.0.1", port, app, Server, Quiet).serve_forever()
