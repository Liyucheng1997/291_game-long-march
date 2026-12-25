# 本地启动器：自动挑一个可用端口，启动服务器并打开浏览器
import functools, http.server, os, sys, threading, webbrowser

class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()
    def log_message(self, *a): pass

class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128  # 模块文件多，默认的 5 会拒绝连接
    daemon_threads = True
    allow_reuse_address = False

def main():
    root = os.path.dirname(os.path.abspath(__file__))
    handler = functools.partial(Handler, directory=root)
    # 端口尽量固定：存档按地址保存，换端口会看不到旧存档
    for port in (18765, 28765, 38765, 0):
        try:
            srv = Server(('127.0.0.1', port), handler)
            break
        except OSError:
            continue
    url = f'http://127.0.0.1:{srv.server_address[1]}/'
    print(f'《长征》已启动：{url}\n关闭这个窗口即可退出。', flush=True)
    if '--no-open' not in sys.argv:
        threading.Timer(0.4, webbrowser.open, (url,)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass

if __name__ == '__main__':
    main()
