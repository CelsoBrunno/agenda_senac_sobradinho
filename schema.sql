-- =====================================================
-- Agenda Senac - Schema SQLite 3.x
-- Padrao: tabelas criadas pelo app (db.create_all).
-- Uso opcional: sqlite3 instance/agenda.db < schema.sql
-- =====================================================

PRAGMA foreign_keys = OFF;

DROP TABLE IF EXISTS feedback;
DROP TABLE IF EXISTS agendamentos;
DROP TABLE IF EXISTS turmas;
DROP TABLE IF EXISTS voluntarios;
DROP TABLE IF EXISTS administradores;
DROP TABLE IF EXISTS servicos;

PRAGMA foreign_keys = ON;

-- =====================================================

CREATE TABLE servicos (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  nome VARCHAR(100) NOT NULL,
  descricao TEXT,
  ativo BOOLEAN DEFAULT 1
);

CREATE TABLE turmas (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  nome VARCHAR(100) NOT NULL,
  servico_id INTEGER NOT NULL,
  turno VARCHAR(10) NOT NULL CHECK (turno IN ('MANHA', 'TARDE', 'NOITE')),
  data_inicio DATE NOT NULL,
  data_fim DATE NOT NULL,
  vagas_dia INTEGER NOT NULL DEFAULT 1,
  ativa BOOLEAN DEFAULT 1,
  FOREIGN KEY (servico_id) REFERENCES servicos (id)
);

CREATE TABLE voluntarios (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  nome VARCHAR(100) NOT NULL,
  telefone VARCHAR(20) NOT NULL
);

CREATE TABLE administradores (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  nome VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  senha VARCHAR(255) NOT NULL,
  ativo BOOLEAN DEFAULT 1,
  data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE agendamentos (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  voluntario_id INTEGER NOT NULL,
  turma_id INTEGER NOT NULL,
  data_agendada DATE NOT NULL,
  observacoes TEXT,
  status VARCHAR(12) DEFAULT 'AGENDADO' CHECK (status IN ('AGENDADO', 'CANCELADO', 'CONCLUIDO')),
  data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (voluntario_id) REFERENCES voluntarios (id),
  FOREIGN KEY (turma_id) REFERENCES turmas (id)
);

CREATE TABLE feedback (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  agendamento_id INTEGER DEFAULT NULL,
  comentario TEXT,
  nota INTEGER DEFAULT NULL,
  autor VARCHAR(100) NOT NULL,
  data_feedback TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (agendamento_id) REFERENCES agendamentos (id) ON DELETE SET NULL
);
