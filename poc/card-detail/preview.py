"""Loopback-only prototype with a fixed list of public preview assets."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
PORT = 18767
FILES = {'/': HERE / 'index.html', '/index.html': HERE / 'index.html'}
FILES['/dr-lin.png'] = HERE / 'dr-lin.png'
for font in ('FieldPixel.otf','PressStart2P-Regular.ttf','VT323-Regular.ttf'):
    FILES['/fonts/' + font] = HERE / 'fonts' / font
TYPES = {'.html':'text/html; charset=utf-8', '.png':'image/png', '.ttf':'font/ttf', '.otf':'font/otf'}
for name in ('01D.png', '02D.png'):
    FILES['/art/' + name] = HERE / 'art' / name

class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host') not in (f'localhost:{PORT}', f'127.0.0.1:{PORT}'):
            return self.send_error(404)
        file = FILES.get(urlsplit(self.path).path)
        if not file or file.is_symlink() or not file.is_file():
            return self.send_error(404)
        content = file.read_bytes()
        self.send_response(200)
        self.send_header('Content-Type', TYPES[file.suffix])
        self.send_header('Content-Length', str(len(content)))
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(content)

    do_HEAD = do_GET

if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', PORT), Preview).serve_forever()
