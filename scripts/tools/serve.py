"""本機測試伺服器：不讓瀏覽器快取，改完程式重新整理就看得到新畫面。

執行：python scripts/tools/serve.py          （按 Ctrl+C 結束）
"""
from functools import partial
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "127.0.0.1"   # 只有這台電腦連得到
PORT = 8794
ROOT = Path(__file__).resolve().parents[2]
STATIC_DIRS = tuple(ROOT / subdir for subdir in ("extension", "tests/browser", "tests/fixtures"))


class NoCacheHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if not any(path.is_relative_to(folder) for folder in STATIC_DIRS):
            self.send_error(HTTPStatus.NOT_FOUND)
            return None
        return super().send_head()

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), partial(NoCacheHandler, directory=str(ROOT)))
    print(f"Dashboard 示範資料：http://{HOST}:{PORT}/extension/dashboard/dashboard.html?demo=1", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
