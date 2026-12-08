#!/usr/bin/env python3
"""Local development server for the game that never lets the browser cache files.

Phones (iOS Safari especially) keep ES modules cached across reloads, so a plain
`python3 -m http.server` can keep serving yesterday's code to a playtester.
Usage: python3 tools/serve.py [port]   (default 8642, listens on the LAN)
"""
import functools
import http.server
import pathlib
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8642
    web = pathlib.Path(__file__).resolve().parent.parent
    handler = functools.partial(NoCacheHandler, directory=str(web))
    with http.server.ThreadingHTTPServer(("0.0.0.0", port), handler) as server:
        print(f"Serving {web} on port {port} (no-store)")
        server.serve_forever()


if __name__ == "__main__":
    main()
