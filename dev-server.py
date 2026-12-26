"""Local dev server: same as `python3 -m http.server`, but tells the browser never to
cache, so edits to JS, CSS and images show up on a normal reload. Development only.

    python3 dev-server.py 5173          # this computer only (http://localhost:5173)
    python3 dev-server.py 5173 --lan    # also phones on the same Wi-Fi (http://<this-mac's-ip>:5173)
"""
import http.server
import json
import os
import re
import socket
import sys
import threading
import time

ROOT = os.path.dirname(os.path.abspath(__file__))
FEEDBACK = os.path.join(ROOT, "_feedback")  # guests' comments: never served as a file, never deployed
feedback_lock = threading.Lock()


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    # Guest feedback sent from the menu while it runs on this server; the console's Feedback page reads it.
    def do_POST(self):
        def answer(status, body):
            raw = json.dumps(body).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
        self.close_connection = True
        size = int(self.headers.get("Content-Length") or 0) if (self.headers.get("Content-Length") or "0").isdigit() else 0
        if self.path != "/api/feedback" or self.headers.get("Origin") != f"http://{self.headers.get('Host')}":
            return answer(404, {"error": "Not found"})
        if not 0 < size <= 8000:
            return answer(413, {"error": "Too long"})
        try:
            b = json.loads(self.rfile.read(size))
            if b["mood"] not in ("bad", "okay", "good", "great"):
                raise ValueError
            entry = {"at": int(time.time() * 1000), "table": str(b.get("table") or "")[:8], "mood": b["mood"],
                     "reasons": [r for r in ("food", "beverage", "service", "ambience") if r in (b.get("reasons") or [])],
                     "comment": str(b.get("comment") or "")[:500]}
        except (ValueError, KeyError, TypeError):
            return answer(422, {"error": "Not valid feedback"})
        with feedback_lock:
            os.makedirs(FEEDBACK, exist_ok=True)
            with open(os.path.join(FEEDBACK, "feedback.jsonl"), "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        return answer(200, {"ok": True})

    # iOS Safari only plays <video> from servers that answer byte-range requests,
    # so serve a single "Range: bytes=a-b" with 206 Partial Content.
    def send_head(self):
        if os.path.realpath(self.translate_path(self.path)).lower().startswith(os.path.realpath(FEEDBACK).lower()):
            self.send_error(404)
            return None
        rng = self.headers.get("Range")
        m = re.fullmatch(r"bytes=(\d*)-(\d*)", rng.strip()) if rng else None
        path = self.translate_path(self.path)
        if not m or os.path.isdir(path) or not os.path.isfile(path):
            return super().send_head()
        size = os.path.getsize(path)
        a, b = m.groups()
        if a == "":
            start, end = max(0, size - int(b or 0)), size - 1
        else:
            start, end = int(a), min(int(b) if b else size - 1, size - 1)
        if start >= size or start > end:
            self.send_response(416)
            self.send_header("Content-Range", f"bytes */{size}")
            self.end_headers()
            return None
        f = open(path, "rb")
        f.seek(start)
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        return _Slice(f, end - start + 1)


class _Slice:
    """File wrapper that stops after n bytes, for copyfile() in a range response."""
    def __init__(self, f, n):
        self.f, self.n = f, n

    def read(self, size=-1):
        if self.n <= 0:
            return b""
        data = self.f.read(self.n if size < 0 else min(size, self.n))
        self.n -= len(data)
        return data

    def close(self):
        self.f.close()


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    # The default backlog of 5 resets connections when the page requests many
    # modules and images at once (seen as net::ERR_CONNECTION_RESET).
    request_queue_size = 128


def lan_ip():
    # Asks the OS which interface it would route out of; no packet is sent.
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 80))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    lan = "--lan" in sys.argv
    port = int(args[0]) if args else 5173
    host = "0.0.0.0" if lan else "127.0.0.1"
    print(f"TableTalk dev server on http://localhost:{port}", flush=True)
    if lan:
        ip = lan_ip()
        print(f"On your phone (same Wi-Fi): http://{ip or '<this-computer-ip>'}:{port}/?r=lorella&t=12", flush=True)
    Server((host, port), NoCacheHandler).serve_forever()
