# 开发用静态服务器：额外支持 POST /shot 保存截图（仅调试用，游戏本身不需要）
import http.server, base64, os, sys, json
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), 'shots')
os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); body = json.loads(self.rfile.read(n))
        data = body['data'].split(',', 1)[1]; name = body.get('name', 'shot')
        with open(os.path.join(OUT, name + '.jpg'), 'wb') as f: f.write(base64.b64decode(data))
        self.send_response(200); self.send_header('Content-Type', 'text/plain'); self.end_headers(); self.wfile.write(b'ok')
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
