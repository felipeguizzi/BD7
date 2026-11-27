#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Servidor local para o clone do site (http://127.0.0.1:8080)."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site"


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
        ".woff2": "font/woff2",
        ".m3u8": "application/vnd.apple.mpegurl",
        ".ts": "video/mp2t",
        ".mp4": "video/mp4",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def do_POST(self):
        # Cloudflare RUM tenta reportar via POST; responde sem conteúdo.
        if self.path.startswith("/__save"):
            name = self.path.split("?", 1)[0].split("/")[-1] or "captured.html"
            name = "".join(c for c in name if c.isalnum() or c in "._-")
            length = int(self.headers.get("Content-Length", "0"))
            body = self.rfile.read(length)
            (SITE / ("__captured_" + name)).write_bytes(body)
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(("saved %d bytes" % len(body)).encode("utf-8"))
            return
        self.send_response(204)
        self.end_headers()

    def log_message(self, fmt, *args):
        print("[%s] %s" % (self.address_string(), fmt % args), flush=True)


def main():
    port = 8080
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print("Site local: http://127.0.0.1:%d/" % port, flush=True)
    print("Pasta: %s" % SITE, flush=True)
    print("Ctrl+C para encerrar.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.", flush=True)
        server.server_close()


if __name__ == "__main__":
    main()
