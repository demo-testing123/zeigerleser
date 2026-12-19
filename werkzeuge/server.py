"""Lokaler Testserver ohne Zwischenspeicher: python werkzeuge/server.py [Port]"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Frisch(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webmanifest": "application/manifest+json"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(ThreadingHTTPServer):
    request_queue_size = 64          # Vorgabe 5: Beim Laden vieler Dateien auf einmal würden Verbindungen abgelehnt


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8778
Server(("127.0.0.1", port), partial(Frisch, directory=str(Path(__file__).parent.parent))).serve_forever()
