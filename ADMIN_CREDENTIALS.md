# Credenciais de administrador

## Acessar o painel admin

1. Rode o app localmente: `python app.py`
2. Abra `http://127.0.0.1:5000/admin`
3. Use o email e a senha cadastrados no banco SQLite (`instance/agenda.db`)

## Ver ou criar administradores

No diretório do projeto:

```bash
python listar_admin.py
python criar_admin.py
```

O `criar_admin.py` lista quem existe, pergunta email/nome/senha e cria ou atualiza o hash (bcrypt quando disponível).

### Consulta direta no SQLite (opcional)

```bash
sqlite3 instance/agenda.db "SELECT id, email, nome, ativo FROM administradores;"
```

Para inserir manualmente é preciso usar o mesmo hash que o app (`hash_senha` em `blueprints/auth.py`); o script `criar_admin.py` é o caminho recomendável.

### Credenciais de teste (podem não existir)

Pode haver exemplos antigos tipo `admin@senac.com` / `123456`; só funcionam se tiverem sido criados com `criar_admin.py`.

## Problemas comuns

### "Email ou senha incorretos"

- Verifique `ativo = 1` no registro
- Se trocou de SHA-256 para bcrypt (ou o contrário), gere a senha de novo com `criar_admin.py`

### "Nenhum administrador"

Execute `python criar_admin.py`

### Esqueci a senha

```bash
python criar_admin.py
```

Informe o email existente e a nova senha.

## Operação (saúde e backup)

- **Monitoramento**: `GET /health` retorna JSON `{"status":"ok","database":"ok"}`. Se o SQLite falhar, status `503` com `database: unavailable`.
- **Cópia de segurança**: `python backup_db.py` grava `instance/backups/agenda_AAAAMMDD_HHMMSS.db`.
- **Logs**: nível via `LOG_LEVEL` no `.env` (ex.: `INFO`, `DEBUG`).

## Segurança

- Não commite senhas em texto claro
- Use apenas hashes no banco
- Mantém o arquivo `.env` fora do repositório (já listado no `.gitignore`)
- Após login, a sessão é renovada (`session.clear()` antes de gravar o admin), reduzindo risco de fixação de sessão
- Respostas incluem cabeçalhos `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` (desative com `ENABLE_SECURITY_HEADERS=False` se necessário)
- Com `ENABLE_CSP=True` (padrão), o cabeçalho `Content-Security-Policy` restringe scripts aos arquivos locais com `nonce` validado por requisição. Use `ENABLE_CSP=False` só se algum recurso externo quebrar.
