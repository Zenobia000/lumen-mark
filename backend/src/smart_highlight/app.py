"""Smart Highlight 本機 API（localhost）：create_app() 註冊 blueprint 與錯誤處理器。"""

from os import getenv

from flask import Flask, jsonify, render_template
from werkzeug.exceptions import InternalServerError

from smart_highlight.application.reading.analyze_highlight import get_card_mode
from smart_highlight.application.policies.authorization import NotAuthorizedError
from smart_highlight.core.env_file import load_env_file
from smart_highlight.core.errors import ServiceError, api_error
from smart_highlight.infrastructure.web.blueprints import analyze, ask

# 與 extension/manifest.json 的 version 相同，改版時兩邊一起改（見 README 的 Versioning）。
VERSION = "0.1.0"


def create_app():
    app = Flask(__name__, template_folder="infrastructure/web/templates")
    app.json.ensure_ascii = False

    app.register_blueprint(analyze.bp)
    app.register_blueprint(ask.bp)

    @app.get("/")
    def home():
        return jsonify(project="Smart Highlight", mode=get_card_mode(), version=VERSION)

    @app.get("/analyze")
    def analyze_preview():
        return render_template("analyze_preview.html")

    @app.errorhandler(NotAuthorizedError)
    def not_authorized(exc):
        """授權被拒：403 NOT_AUTHORIZED，附 reason（與 purpose）；外呼 0 次。"""
        return api_error(exc.http_status, exc.code, str(exc), **exc.response_fields())

    @app.errorhandler(ServiceError)
    def service_error(exc):
        """三卡與問答的設定錯誤、Ollama 錯誤都由這裡轉成 API 錯誤格式。"""
        return api_error(exc.http_status, exc.code, str(exc), retryable=exc.retryable)

    @app.errorhandler(InternalServerError)
    def internal_error(_error):
        return api_error(500, "INTERNAL_ERROR", "本機分析服務發生錯誤，請稍後再試。")

    return app


app = create_app()


def main():
    # 只在「啟動伺服器」時載入 repo 根的 .env；import／測試不會讀，避免測試意外拿到金鑰。
    load_env_file()
    app.run(host=getenv("SMART_HIGHLIGHT_FLASK_HOST", "127.0.0.1"), port=5001, debug=False)


if __name__ == "__main__":
    main()
