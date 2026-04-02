# cSpell:disable
"""
Configurações centralizadas do aplicativo Agenda Senac.
Banco: SQLite (arquivo em instance/agenda.db).
"""
import os
import secrets
from dotenv import load_dotenv

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))
_env_path = os.path.join(_BASE_DIR, '.env')
load_dotenv(_env_path)

_INSTANCE_DIR = os.path.join(_BASE_DIR, 'instance')
os.makedirs(_INSTANCE_DIR, exist_ok=True)
_sqlite_path = os.getenv('SQLITE_PATH') or os.path.join(_INSTANCE_DIR, 'agenda.db')
_sqlite_uri = 'sqlite:///' + os.path.abspath(_sqlite_path).replace('\\', '/')
SQLALCHEMY_DATABASE_URI = _sqlite_uri
SQLALCHEMY_ENGINE_OPTIONS = {
    "connect_args": {"check_same_thread": False},
    "pool_pre_ping": True,
}

SQLALCHEMY_TRACK_MODIFICATIONS = False

SECRET_KEY = os.getenv('SECRET_KEY') or secrets.token_hex(32)

# Limite de tamanho do body (POST / upload de formularios), em bytes
MAX_CONTENT_LENGTH = int(os.getenv('MAX_CONTENT_LENGTH', str(512 * 1024)))

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = 'Lax'
SESSION_COOKIE_SECURE = os.getenv('SESSION_COOKIE_SECURE', 'False').lower() == 'true'
PERMANENT_SESSION_LIFETIME = 3600

FORCE_HTTPS = os.getenv('FORCE_HTTPS', 'False').lower() == 'true'

# logging: DEBUG, INFO, WARNING, ERROR
LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO').upper()

# Cabeçalhos de segurança em respostas HTTP (desative só se quebrar integração)
ENABLE_SECURITY_HEADERS = os.getenv('ENABLE_SECURITY_HEADERS', 'True').lower() == 'true'

SECURITY_HEADERS = {
    'X-Frame-Options': 'SAMEORIGIN',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
}

# Content-Security-Policy (scripts com nonce nos templates). Desative se algo quebrar.
ENABLE_CSP = os.getenv('ENABLE_CSP', 'True').lower() == 'true'

# Flask-Limiter: limites globais contam TODAS as rotas (HTML, API, etc.).
# Sem .env, fica vazio no dev — evita 429 ao navegar (antes /static também entrava no teto).
# Em produção defina no .env, ex.: RATELIMIT_DEFAULT_LIMITS=2000 per day;500 per hour
_rl = os.getenv('RATELIMIT_DEFAULT_LIMITS')
if _rl is not None and _rl.strip():
    RATELIMIT_DEFAULT_LIMITS = [x.strip() for x in _rl.split(';') if x.strip()]
else:
    RATELIMIT_DEFAULT_LIMITS = []

WTF_CSRF_ENABLED = True
WTF_CSRF_TIME_LIMIT = 3600
WTF_CSRF_CHECK_DEFAULT = False
WTF_CSRF_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']
