#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Copia instance/agenda.db para instance/backups/agenda_YYYYMMDD_HHMMSS.db
Uso: python backup_db.py
"""
import os
import shutil
import sys
from datetime import datetime
from pathlib import Path

_base = Path(__file__).resolve().parent
_instance = _base / 'instance'
src = Path(os.getenv('SQLITE_PATH', str(_instance / 'agenda.db')))

if not src.is_file():
    print(f'Arquivo nao encontrado: {src}')
    sys.exit(1)

dest_dir = _instance / 'backups'
dest_dir.mkdir(parents=True, exist_ok=True)
stamp = datetime.now().strftime('%Y%m%d_%H%M%S')
dest = dest_dir / f'agenda_{stamp}.db'
shutil.copy2(src, dest)
print(f'Backup criado: {dest}')
