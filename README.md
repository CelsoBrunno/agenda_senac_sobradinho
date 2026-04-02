# Agenda Senac · agenda_senac_sobradinho

Sistema web de **agendamento** para serviços educacionais (voluntários, turmas por turno, feedback). Interface pública para marcar e consultar agendamentos; **painel administrativo** para serviços, turmas, voluntários e relatórios.

## Stack

- **Python 3.10+** (recomendado)
- **Flask 3** (factory + blueprints)
- **SQLAlchemy / Flask-SQLAlchemy** — ORM e modelos
- **SQLite** — banco em `instance/agenda.db` (caminho configurável)
- **Flask-WTF** — formulários e CSRF (tokens nos templates)
- **Flask-Limiter** — limite de requisições (opcional, configurável)
- Frontend: HTML, CSS, JavaScript; **Flatpickr** (datas) em `static/vendor/flatpickr/`
- Ícones: Font Awesome (CDN referenciado nos templates, conforme CSP)

## Funcionalidades principais

- Página inicial, agendamento com escolha de serviço/turma/data, confirmação
- Consulta de agendamentos por telefone; cancelamento
- Formulário de feedback
- Login administrativo (`/admin`), painel `/adm` com abas e chamadas à API JSON
- API REST em `/api` (serviços, turmas, agendamentos, voluntários, feedbacks)
- Cabeçalhos de segurança, CSP com nonce em scripts, health check em `/health`

## Instalação

### 1. Clonar / copiar o projeto e criar ambiente virtual

```bash
cd agenda_senac
python -m venv .venv
```

**Windows (PowerShell):**

```powershell
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

**Linux / macOS:**

```bash
source .venv/bin/activate
pip install -r requirements.txt
```

### 2. Variáveis de ambiente

Copie o exemplo e ajuste (não commite o `.env` — já está no `.gitignore`):

```bash
copy env_example.txt .env
```

Variáveis importantes:

| Variável | Descrição |
|----------|-----------|
| `SECRET_KEY` | Chave secreta do Flask (obrigatória em produção) |
| `SQLITE_PATH` | Caminho opcional do arquivo `.db` |
| `SESSION_COOKIE_SECURE` | `True` atrás de HTTPS |
| `FORCE_HTTPS` | `True` em produção com HTTPS |
| `FLASK_DEBUG` | `False` em produção |
| `RATELIMIT_DEFAULT_LIMITS` | Ex.: `2000 per day;500 per hour` (opcional; vazio no dev evita 429 ao navegar) |

Veja `config.py` e `env_example.txt` para o restante.

### 3. Banco de dados

Na primeira execução, o app cria as tabelas com `db.create_all()` se o arquivo SQLite ainda não existir ou estiver vazio de metadados do SQLAlchemy.

Referência manual do esquema: `schema.sql` (uso opcional com `sqlite3`).

### 4. Administrador

Crie o primeiro usuário administrativo:

```bash
python criar_admin.py
```

Outros utilitários:

- `python listar_admin.py` — listar administradores
- `python backup_db.py` — cópia de `instance/agenda.db` para `instance/backups/`
- `python testar_login.py` — teste de login (se disponível no seu fluxo)

Senhas: se `bcrypt` estiver instalado (está em `requirements.txt`), o hash usa **bcrypt**.

## Executar a aplicação

```bash
python app.py
```

Por padrão o servidor sobe no endereço indicado no log do Werkzeug (geralmente `http://127.0.0.1:5000`).

- Área pública: `/`, `/agendar`, `/consultar`, `/feedback`, etc.
- Login admin: `/admin`
- Painel: `/adm` (após autenticação)

## Estrutura do projeto (resumo)

```
agenda_senac/
├── app.py              # Factory create_app(), CSP, registro de blueprints
├── config.py           # Configuração central (SQLite, sessão, headers, limiter)
├── extensions.py       # db, CSRF, Limiter, utilitários
├── db_util.py          # Helpers de banco
├── schema.sql          # DDL de referência (SQLite)
├── requirements.txt
├── env_example.txt
├── blueprints/
│   ├── auth.py         # Login / logout admin
│   ├── public.py       # Rotas públicas (agendar, consultar, feedback…)
│   ├── admin.py        # Renderização do painel /adm
│   └── api.py          # API REST /api/...
├── models/
│   ├── __init__.py     # Reexporta modelos (import side-effect para metadata)
│   └── models.py       # Modelos SQLAlchemy
├── templates/          # Jinja2
├── static/             # CSS, JS, img, vendor (Flatpickr)
└── instance/           # agenda.db e backups (não versionar o .db)
```

## Segurança (leitura rápida)

- Use `SECRET_KEY` forte e estável em produção; habilite `SESSION_COOKIE_SECURE` e `FORCE_HTTPS` com HTTPS.
- Revise as configurações de Flask-WTF (`WTF_CSRF_*`) conforme a política de CSRF desejada.
- O limiter em memória é adequado para um único processo; em múltiplos workers, considere backend compartilhado (ex.: Redis).
- Não exponha `instance/` nem backups em servidores web abertos.

## Licença e uso

Uso institucional / educacional conforme acordo do Senac ou da instituição mantenedora. Ajuste esta seção se houver licença formal.
