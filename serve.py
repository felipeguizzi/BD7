#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Servidor local para o clone do site (http://127.0.0.1:8080 por padrão)."""
import socket
import sys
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


def escolher_porta(preferida=8080):
    """Usa a porta preferida; se ocupada, procura a próxima livre."""
    candidatas = [preferida] + list(range(preferida + 1, preferida + 20))
    for porta in candidatas:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(("127.0.0.1", porta))
                return porta
            except OSError:
                continue
    raise SystemExit("Nenhuma porta livre encontrada entre %d e %d." % (preferida, candidatas[-1]))


def main():
    preferida = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    porta = escolher_porta(preferida)
    server = ThreadingHTTPServer(("127.0.0.1", porta), Handler)
    print("Site local: http://127.0.0.1:%d/" % porta, flush=True)
    print("Pasta: %s" % SITE, flush=True)
    print("Ctrl+C para encerrar.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.", flush=True)
        server.server_close()


if __name__ == "__main__":
    main()
