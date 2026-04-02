# cSpell:disable
"""
Agenda Senac - Aplicação Flask.
Factory pattern com blueprints.
"""
import logging
import os
import secrets
import sys
from flask import Flask, g, render_template, request
from dotenv import load_dotenv
from sqlalchemy import text

load_dotenv()


def _configure_logging(app: Flask) -> None:
    level_name = app.config.get('LOG_LEVEL', 'INFO')
    level = getattr(logging, level_name, logging.INFO)
    root = logging.getLogger()
    if not root.handlers:
        logging.basicConfig(
            level=level,
            format='%(asctime)s %(levelname)s %(name)s %(message)s',
            stream=sys.stderr,
        )
    else:
        root.setLevel(level)
    logging.getLogger('werkzeug').setLevel(
        logging.INFO if level <= logging.INFO else level
    )


def create_app(config=None):
    """Cria e configura a aplicação Flask."""
    app = Flask(__name__)

    app.config.from_object('config')
    if config:
        app.config.update(config)

    _configure_logging(app)
    log = logging.getLogger(__name__)

    if not os.getenv('SECRET_KEY'):
        log.warning('SECRET_KEY nao definida no .env; usando valor gerado (cookies invalidam ao reiniciar).')

    from extensions import (
        init_extensions,
        force_https_before_request,
        db,
        LIMITER_AVAILABLE,
        limiter,
    )
    init_extensions(app)
    import models  # noqa: F401 — registra tabelas no metadata antes do create_all
    with app.app_context():
        db.create_all()
    force_https_before_request(app)

    @app.before_request
    def _csp_nonce():
        if app.config.get('ENABLE_CSP', True):
            g.csp_nonce = secrets.token_hex(16)
        else:
            g.csp_nonce = ''

    @app.after_request
    def _security_headers(response):
        if app.config.get('ENABLE_SECURITY_HEADERS', True):
            for key, val in app.config.get('SECURITY_HEADERS', {}).items():
                response.headers.setdefault(key, val)
        if app.config.get('ENABLE_CSP', True):
            nonce = getattr(g, 'csp_nonce', None)
            if nonce:
                response.headers['Content-Security-Policy'] = (
                    "default-src 'self'; "
                    "script-src 'self' 'nonce-%s'; "
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
                    "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com data:; "
                    "img-src 'self' data: blob:; "
                    "connect-src 'self'; "
                    "base-uri 'self'; "
                    "form-action 'self'; "
                    "frame-ancestors 'self'"
                ) % nonce
        return response

    @app.route('/health')
    def health():
        try:
            db.session.execute(text('SELECT 1'))
            return {'status': 'ok', 'database': 'ok'}, 200
        except Exception as e:
            log.warning('Health check falhou: %s', e)
            try:
                db.session.rollback()
            except Exception:
                pass
            return {'status': 'degraded', 'database': 'unavailable'}, 503

    if LIMITER_AVAILABLE and limiter:
        limiter.exempt(health)
        static_view = app.view_functions.get('static')
        if static_view:
            limiter.exempt(static_view)

    @app.errorhandler(413)
    def request_entity_too_large(_e):
        if request.path.startswith('/api'):
            return {'erro': 'dados enviados excedem o limite permitido'}, 413
        return render_template('errors/413.html'), 413

    @app.errorhandler(404)
    def not_found(_e):
        if request.path.startswith('/api'):
            return {'erro': 'recurso nao encontrado'}, 404
        return render_template('errors/404.html'), 404

    @app.errorhandler(500)
    def internal_error(_e):
        log.exception('Erro interno do servidor')
        try:
            db.session.rollback()
        except Exception:
            pass
        if request.path.startswith('/api'):
            return {'erro': 'erro interno do servidor'}, 500
        return render_template('errors/500.html'), 500

    from blueprints.auth import auth_bp
    from blueprints.public import public_bp
    from blueprints.admin import admin_bp
    from blueprints.api import api_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(public_bp)
    app.register_blueprint(admin_bp)
    app.register_blueprint(api_bp)

    @app.route('/favicon.ico')
    def favicon():
        return '', 204

    @app.context_processor
    def inject_csrf_and_csp():
        def get_csrf():
            try:
                from extensions import CSRF_AVAILABLE, csrf
                from flask_wtf.csrf import generate_csrf
                if CSRF_AVAILABLE and csrf:
                    return generate_csrf()
            except Exception as e:
                log.debug('Erro ao gerar CSRF token: %s', e)
            return ""

        return dict(csrf_token=get_csrf, csp_nonce=getattr(g, 'csp_nonce', '') or '')

    return app


app = create_app()


if __name__ == '__main__':
    debug_mode = os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    app.run(debug=debug_mode)
