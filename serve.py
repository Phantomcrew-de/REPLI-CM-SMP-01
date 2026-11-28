#!/usr/bin/env python3
"""
REPLI CM SMP-01 by Phantomcrew – sicherer lokaler Webserver (nur Python-Standardbibliothek).

Warum nicht einfach `python -m http.server`?
  * http.server lauscht standardmäßig auf ALLEN Netzwerkschnittstellen (0.0.0.0) -> jeder im
    selben WLAN könnte die Dateien abrufen. Dieser Server bindet ausschließlich an 127.0.0.1.
  * Schutz vor DNS-Rebinding: Nur Anfragen mit Host-Header localhost/127.0.0.1 werden beantwortet.
  * Sicherheits-Header (CSP, Permissions-Policy, nosniff, Clickjacking-Schutz, COOP/CORP).
  * Keine Verzeichnislisten, keine versteckten Dateien, nur GET/HEAD, Schutz gegen Path Traversal.
  * Korrekte MIME-Typen (Windows-Registry liefert für .js sonst teils text/plain -> Module laden nicht).

Aufruf:  python3 serve.py [--port 8080] [--no-browser]
"""
import argparse
import http.server
import os
import posixpath
import sys
import urllib.parse
import webbrowser

ROOT = os.path.dirname(os.path.abspath(__file__))
HOST = "127.0.0.1"

CSP = ("default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
       "connect-src 'self'; media-src 'self' blob:; worker-src 'self'; base-uri 'none'; "
       "form-action 'none'; object-src 'none'; frame-ancestors 'none'")

SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "microphone=(self), midi=(self), camera=(), geolocation=(), usb=(), serial=(), "
                          "payment=(), display-capture=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cache-Control": "no-store",
}

MIME = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8",
    ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".md": "text/markdown; charset=utf-8",
    ".txt": "text/plain; charset=utf-8", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
}

# Nur diese Bereiche des Projektordners werden ausgeliefert (Positivliste)
ALLOWED_TOP = {"index.html", "css", "js", "assets", "download"}


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "REPLI-CM"
    sys_version = ""

    def _allowed_host(self):
        host = (self.headers.get("Host") or "").lower()
        port = self.server.server_address[1]
        return host in (f"127.0.0.1:{port}", f"localhost:{port}")

    def _send_error(self, code, msg):
        body = msg.encode("utf-8")
        self.send_response(code)
        for k, v in SECURITY_HEADERS.items():
            self.send_header(k, v)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _resolve(self):
        path = urllib.parse.urlsplit(self.path).path
        path = urllib.parse.unquote(path, errors="strict")
        if "\x00" in path or "\\" in path:
            return None
        norm = posixpath.normpath(path)
        if norm in ("/", "."):
            norm = "/index.html"
        if norm == "/download":
            norm = "/download/index.html"
        parts = [p for p in norm.split("/") if p]
        if not parts or any(p.startswith(".") or p == ".." for p in parts):
            return None
        if parts[0] not in ALLOWED_TOP:
            return None
        full = os.path.realpath(os.path.join(ROOT, *parts))
        if not full.startswith(os.path.realpath(ROOT) + os.sep):
            return None
        if not os.path.isfile(full):
            return None
        return full

    def _serve(self, with_body):
        if not self._allowed_host():
            return self._send_error(421, "Misdirected Request")
        try:
            full = self._resolve()
        except (UnicodeDecodeError, ValueError):
            full = None
        if not full:
            return self._send_error(404, "Not Found")
        ext = os.path.splitext(full)[1].lower()
        ctype = MIME.get(ext)
        if not ctype:
            return self._send_error(404, "Not Found")
        with open(full, "rb") as f:
            data = f.read()
        self.send_response(200)
        for k, v in SECURITY_HEADERS.items():
            self.send_header(k, v)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if with_body:
            self.wfile.write(data)

    def do_GET(self):
        self._serve(True)

    def do_HEAD(self):
        self._serve(False)

    def _method_not_allowed(self):
        self._send_error(405, "Method Not Allowed")

    do_POST = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = do_TRACE = do_CONNECT = _method_not_allowed

    def log_message(self, fmt, *args):
        # Minimale Protokollierung ohne IP-Adressen/User-Agent (Datenminimierung)
        if os.environ.get("REPLICM_LOG"):
            sys.stderr.write("[REPLI CM] %s\n" % (fmt % args))


class Server(http.server.ThreadingHTTPServer):
    # Unter Windows würde SO_REUSEADDR erlauben, einen belegten Port zu "kapern" -> dort aus.
    allow_reuse_address = os.name != "nt"
    daemon_threads = True


def create_server(start):
    for port in range(start, start + 20):
        try:
            return Server((HOST, port), Handler)
        except OSError:
            continue
    raise SystemExit("Kein freier Port gefunden.")


def main():
    ap = argparse.ArgumentParser(description="REPLI CM SMP-01 lokal starten")
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--no-browser", action="store_true")
    args = ap.parse_args()
    if not (1024 <= args.port <= 65535):
        raise SystemExit("Port muss zwischen 1024 und 65535 liegen.")
    httpd = create_server(args.port)
    port = httpd.server_address[1]
    url = f"http://localhost:{port}/"
    print(f"REPLI CM SMP-01 läuft auf {url}  (nur auf diesem Rechner erreichbar – Beenden mit Strg+C)")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nBeendet.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
