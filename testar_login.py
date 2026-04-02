#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para testar se as credenciais de login funcionam.
Usa a mesma logica do app (SQLAlchemy).
"""
import os
import sys
from dotenv import load_dotenv

load_dotenv()

# Configura como o app
os.environ.setdefault('FLASK_APP', 'app.py')

def main():
    if len(sys.argv) < 3:
        print("Uso: python testar_login.py EMAIL SENHA")
        print("Exemplo: python testar_login.py 123@gmail.com 1234")
        sys.exit(1)

    email = sys.argv[1].strip().lower()
    senha = sys.argv[2]

    from app import app
    from blueprints.auth import verificar_login

    with app.app_context():
        admin = verificar_login(email, senha)
        if admin:
            print("OK! Login valido. Admin encontrado:", admin.get('nome'))
        else:
            print("FALHOU! Email ou senha incorretos, ou admin inativo.")
            # Verifica se o admin existe no banco
            from extensions import db
            from sqlalchemy import text
            r = db.session.execute(
                text("SELECT id, email, ativo FROM administradores WHERE email = :e"),
                {"e": email}
            )
            row = r.mappings().fetchone()
            if row:
                print(f"  (Admin existe: id={row['id']}, ativo={row['ativo']})")
            else:
                print("  (Admin nao encontrado no banco - execute criar_admin.py)")

if __name__ == "__main__":
    main()
