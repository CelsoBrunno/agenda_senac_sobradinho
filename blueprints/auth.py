# cSpell:disable
"""
Blueprint de autenticação - login e logout admin.
"""
import logging
import re
from functools import wraps
from flask import Blueprint, render_template, request, redirect, url_for, flash, session
from sqlalchemy import text
from extensions import db, no_cache, rate_limit_if_available

auth_bp = Blueprint('auth', __name__)
log = logging.getLogger(__name__)

# bcrypt opcional
BCRYPT_AVAILABLE = False
try:
    import bcrypt
    BCRYPT_AVAILABLE = True
except ImportError:
    pass


def hash_senha(senha):
    if BCRYPT_AVAILABLE:
        salt = bcrypt.gensalt()
        return bcrypt.hashpw(senha.encode('utf-8'), salt).decode('utf-8')
    import hashlib
    return hashlib.sha256(senha.encode('utf-8')).hexdigest()


def verificar_senha(senha_plain, senha_hash):
    try:
        if senha_hash is None:
            return False
        # Garante bytes para bcrypt (hash pode vir como str do SQLite/driver)
        if isinstance(senha_hash, bytes):
            hash_bytes = senha_hash
        else:
            hash_bytes = str(senha_hash).encode('utf-8')
        if BCRYPT_AVAILABLE:
            return bcrypt.checkpw(senha_plain.encode('utf-8'), hash_bytes)
        import hashlib
        return hashlib.sha256(senha_plain.encode('utf-8')).hexdigest() == str(senha_hash)
    except Exception:
        return False


def verificar_login(email, senha):
    try:
        result = db.session.execute(
            text("SELECT id, email, nome, senha FROM administradores WHERE email = :email AND COALESCE(ativo, 0) = 1 LIMIT 1"),
            {"email": email}
        )
        admin_row = result.mappings().fetchone()
        if not admin_row:
            return None
        admin = dict(admin_row)
        senha_ok = verificar_senha(senha, admin['senha'])
        if senha_ok:
            del admin['senha']
            return admin
        return None
    except Exception as e:
        log.exception("Erro ao verificar login")
        return None


def login_required(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'admin_logado' not in session:
            flash('Faça login para acessar esta página', 'error')
            return redirect(url_for('auth.admin_login_page'))
        return f(*args, **kwargs)
    return decorated_function


@auth_bp.route("/admin", methods=['GET', 'POST'])
@no_cache
@rate_limit_if_available("5 per minute", methods=["POST"])
def admin_login_page():
    if 'admin_logado' in session:
        return redirect(url_for('admin.adm'))

    if request.method == 'POST':
        email = request.form.get('email', '').strip().lower()
        senha = request.form.get('senha', '').strip()

        if not email or not senha:
            flash('Preencha todos os campos', 'error')
            return render_template('admin.html')

        if not re.match(r'^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$', email):
            flash('Email inválido', 'error')
            return render_template('admin.html')

        if len(senha) > 128:
            flash('Senha muito longa', 'error')
            return render_template('admin.html')

        admin = verificar_login(email, senha)

        if admin:
            session.clear()
            session.permanent = True
            session['admin_logado'] = True
            session['admin_id'] = admin['id']
            session['admin_nome'] = admin['nome']
            session['admin_email'] = admin['email']
            flash(f'Bem-vindo, {admin["nome"]}!', 'success')
            return redirect(url_for('admin.adm'))
        else:
            flash('Email ou senha incorretos', 'error')
            return render_template('admin.html')

    return render_template('admin.html')


@auth_bp.route("/logout")
@no_cache
def logout():
    session.clear()
    flash('Logout realizado com sucesso', 'success')
    return redirect(url_for('auth.admin_login_page'))
