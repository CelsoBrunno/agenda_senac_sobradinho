# cSpell:disable
"""Helpers de banco (SQLite)."""
from sqlalchemy import text


def last_inserted_id(session) -> int | None:
    """Retorna o id do ultimo INSERT na conexao atual (SQLite: last_insert_rowid)."""
    return session.execute(text("SELECT last_insert_rowid()")).scalar()
