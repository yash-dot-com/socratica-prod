"""Serve the skill folder with caching off. python3 playground/serve.py [port]"""
import http.server, functools, os, sys

def version(root):
    # newest change to any engine or playground file; the page polls this and
    # reloads itself when it moves, so an open tab is never out of date
    newest = 0
    for sub in ('engine', 'playground'):
        for dirpath, _, files in os.walk(os.path.join(root, sub)):
            for f in files:
                newest = max(newest, os.path.getmtime(os.path.join(dirpath, f)))
    return str(int(newest * 1000))

class NoCache(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.startswith('/__version'):
            body = version(self.directory).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
    def log_message(self, *a):
        pass

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 5177
print(f'http://127.0.0.1:{port}/playground/')
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(NoCache, directory=root)).serve_forever()
