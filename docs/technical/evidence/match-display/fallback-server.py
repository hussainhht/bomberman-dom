from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlparse
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*args,**kwargs):super().__init__(*args,directory='/private/tmp/bombing-bad-match-display-20261016/build',**kwargs)
 def do_GET(self):
  if urlparse(self.path).path.endswith('.woff2'):
   self.send_response(503);self.send_header('Content-Type','text/plain');self.end_headers();self.wfile.write(b'Fixture font failure');return
  super().do_GET()
ThreadingHTTPServer(('127.0.0.1',5218),Handler).serve_forever()
