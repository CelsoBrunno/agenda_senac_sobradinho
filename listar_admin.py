#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Lista administradores no banco SQLite.
"""
from sqlalchemy import text

from app import app
from extensions import db


def listar_administradores():
    with app.app_context():
        try:
            print("=" * 60)
            print("LISTAGEM DE ADMINISTRADORES")
            print("=" * 60)

            result = db.session.execute(
                text("SELECT id, email, nome, ativo FROM administradores ORDER BY id")
            )
            admins = result.mappings().all()

            if admins:
                print(f"\nTotal de administradores: {len(admins)}\n")
                for admin in admins:
                    status = "ATIVO" if admin["ativo"] else "INATIVO"
                    print(f"  ID: {admin['id']}")
                    print(f"  Email: {admin['email']}")
                    print(f"  Nome: {admin['nome']}")
                    print(f"  Status: {status}")
                    print("-" * 60)
            else:
                print("\nNenhum administrador encontrado.")
                print("\nUse: python criar_admin.py")

        except Exception as e:
            print(f"Erro: {e}")
            import traceback
            traceback.print_exc()


if __name__ == "__main__":
    listar_administradores()
