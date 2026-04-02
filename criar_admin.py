#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para criar ou atualizar administrador (SQLite via SQLAlchemy).
"""
from sqlalchemy import text

from app import app
from extensions import db
from blueprints.auth import hash_senha


def criar_administrador():
    with app.app_context():
        try:
            print("=" * 50)
            print("GERENCIADOR DE ADMINISTRADORES")
            print("=" * 50)

            result = db.session.execute(
                text("SELECT id, email, nome, ativo FROM administradores ORDER BY id")
            )
            admins = result.mappings().all()

            if admins:
                print("\nAdministradores existentes:")
                for admin in admins:
                    status = "Ativo" if admin["ativo"] else "Inativo"
                    print(f"  - ID: {admin['id']} | Email: {admin['email']} | Nome: {admin['nome']} | {status}")
            else:
                print("\nNenhum administrador encontrado no banco.")

            print("\n" + "=" * 50)
            print("CRIAR/ATUALIZAR ADMINISTRADOR")
            print("=" * 50)

            email = input("\nEmail do administrador: ").strip().lower()
            if not email:
                print("Email e obrigatorio!")
                return

            nome = input("Nome do administrador: ").strip()
            if not nome:
                nome = "Administrador"

            senha = input("Senha: ").strip()
            if not senha:
                print("Senha e obrigatoria!")
                return

            result = db.session.execute(
                text("SELECT id, email, nome FROM administradores WHERE email = :email"),
                {"email": email},
            )
            admin_existente = result.mappings().fetchone()

            if admin_existente:
                print(f"\nAdministrador com email {email} ja existe!")
                atualizar = input("Deseja atualizar a senha? (s/n): ").strip().lower()
                if atualizar == "s":
                    senha_hash = hash_senha(senha)
                    db.session.execute(
                        text(
                            "UPDATE administradores SET senha = :senha, nome = :nome, ativo = 1 "
                            "WHERE email = :email"
                        ),
                        {"senha": senha_hash, "nome": nome, "email": email},
                    )
                    db.session.commit()
                    print(f"Administrador {email} atualizado com sucesso!")
                else:
                    print("Operacao cancelada.")
            else:
                senha_hash = hash_senha(senha)
                db.session.execute(
                    text(
                        "INSERT INTO administradores (email, nome, senha, ativo) "
                        "VALUES (:email, :nome, :senha, 1)"
                    ),
                    {"email": email, "nome": nome, "senha": senha_hash},
                )
                db.session.commit()
                print(f"Administrador {email} criado com sucesso!")

            print("\n" + "=" * 50)
            print("CREDENCIAIS DE ACESSO:")
            print("=" * 50)
            print(f"Email: {email}")
            print(f"Senha: {senha}")
            print("\nGuarde essas credenciais com seguranca.")
            print("=" * 50)

        except Exception as e:
            db.session.rollback()
            print(f"Erro: {e}")
            import traceback
            traceback.print_exc()


if __name__ == "__main__":
    criar_administrador()
