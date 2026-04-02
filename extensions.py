# cSpell:disable
"""
Extensões Flask inicializadas sem app (pattern para blueprints).
"""
import logging
from sqlalchemy import event
from sqlalchemy.engine import Engine
from flask_sqlalchemy import SQLAlchemy
from flask import Flask, redirect, request
from functools import wraps
from flask import make_response

db = SQLAlchemy()
log = logging.getLogger(__name__)


@event.listens_for(Engine, "connect")
def _sqlite_enable_foreign_keys(dbapi_connection, _connection_record):
    if dbapi_connection.__class__.__module__.startswith("sqlite3"):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


# CSRF e Limiter - importações opcionais
csrf = None
limiter = None
CSRF_AVAILABLE = False
LIMITER_AVAILABLE = False

try:
    from flask_wtf.csrf import CSRFProtect, generate_csrf
    CSRF_AVAILABLE = True
except ImportError:
    generate_csrf = lambda: ""

try:
    from flask_limiter import Limiter
    from flask_limiter.util import get_remote_address
    LIMITER_AVAILABLE = True
except ImportError:
    get_remote_address = None


def init_extensions(app: Flask):
    """Inicializa extensões com o app Flask."""
    db.init_app(app)

    global csrf, limiter

    if CSRF_AVAILABLE:
        try:
            csrf = CSRFProtect(app)
        except Exception as e:
            log.warning("Erro ao configurar CSRF: %s", e)
            csrf = None

    if LIMITER_AVAILABLE and get_remote_address:
        try:
            default_limits = app.config.get('RATELIMIT_DEFAULT_LIMITS', [])
            limiter = Limiter(
                app=app,
                key_func=get_remote_address,
                default_limits=default_limits,
                storage_uri="memory://"
            )
        except Exception as e:
            log.warning("Erro ao configurar Rate Limiting: %s", e)
            limiter = None


def rate_limit_if_available(limit_str, methods=None):
    """Decorator opcional. Com `methods=['POST']`, só POST conta no limite.

    Nota: `limiter.limit(..., methods=[...])` junto de @no_cache / blueprint
    ainda limitava GET na prática (429 após 5 GETs). Usamos `exempt_when`."""
    def decorator(f):
        if LIMITER_AVAILABLE and limiter:
            if methods is not None:
                allowed = {m.upper() for m in methods}

                def exempt_when():
                    return request.method.upper() not in allowed

                return limiter.limit(limit_str, exempt_when=exempt_when)(f)
            return limiter.limit(limit_str)(f)
        return f
    return decorator


def exempt_csrf_if_needed(f):
    """Decorator para isentar rotas do CSRF."""
    if CSRF_AVAILABLE and csrf:
        return csrf.exempt(f)
    return f


def no_cache(f):
    """Decorator para desabilitar cache nas respostas."""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        response = make_response(f(*args, **kwargs))
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '0'
        return response
    return decorated_function


def force_https_before_request(app: Flask):
    """Registra before_request para forçar HTTPS em produção."""
    @app.before_request
    def _force_https():
        try:
            if app.config.get('FORCE_HTTPS', False) and not app.debug:
                proto = request.headers.get('X-Forwarded-Proto', 'http')
                if proto != 'https':
                    url = request.url.replace('http://', 'https://', 1)
                    return redirect(url, code=301)
        except Exception as e:
            log.warning("Erro ao verificar HTTPS: %s", e)
        return None
