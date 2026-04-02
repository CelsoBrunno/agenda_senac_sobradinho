# cSpell:disable
"""
Modelos SQLAlchemy que refletem o schema atual do banco.
"""
from datetime import datetime, date
from extensions import db


class Administrador(db.Model):
    __tablename__ = 'administradores'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    nome = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(100), nullable=False, unique=True)
    senha = db.Column(db.String(255), nullable=False)
    ativo = db.Column(db.Boolean, default=True)
    data_criacao = db.Column(db.DateTime, default=datetime.utcnow)

    def __repr__(self):
        return f'<Administrador {self.email}>'


class Servico(db.Model):
    __tablename__ = 'servicos'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    nome = db.Column(db.String(100), nullable=False)
    descricao = db.Column(db.Text)
    ativo = db.Column(db.Boolean, default=True)

    turmas = db.relationship('Turma', backref='servico', lazy='dynamic')

    def __repr__(self):
        return f'<Servico {self.nome}>'


class Turma(db.Model):
    __tablename__ = 'turmas'

    TURNO_ENUM = ['MANHA', 'TARDE', 'NOITE']

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    nome = db.Column(db.String(100), nullable=False)
    servico_id = db.Column(db.Integer, db.ForeignKey('servicos.id'), nullable=False)
    turno = db.Column(db.Enum('MANHA', 'TARDE', 'NOITE', native_enum=False), nullable=False)
    data_inicio = db.Column(db.Date, nullable=False)
    data_fim = db.Column(db.Date, nullable=False)
    vagas_dia = db.Column(db.Integer, nullable=False, default=1)
    ativa = db.Column(db.Boolean, default=True)

    agendamentos = db.relationship('Agendamento', backref='turma', lazy='dynamic')

    def __repr__(self):
        return f'<Turma {self.nome}>'


class Voluntario(db.Model):
    __tablename__ = 'voluntarios'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    nome = db.Column(db.String(100), nullable=False)
    telefone = db.Column(db.String(20), nullable=False)

    agendamentos = db.relationship('Agendamento', backref='voluntario', lazy='dynamic')

    def __repr__(self):
        return f'<Voluntario {self.nome}>'


class Agendamento(db.Model):
    __tablename__ = 'agendamentos'

    STATUS_ENUM = ['AGENDADO', 'CANCELADO', 'CONCLUIDO']

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    voluntario_id = db.Column(db.Integer, db.ForeignKey('voluntarios.id'), nullable=False)
    turma_id = db.Column(db.Integer, db.ForeignKey('turmas.id'), nullable=False)
    data_agendada = db.Column(db.Date, nullable=False)
    observacoes = db.Column(db.Text)
    status = db.Column(
        db.Enum('AGENDADO', 'CANCELADO', 'CONCLUIDO', native_enum=False),
        default='AGENDADO',
    )
    data_criacao = db.Column(db.DateTime, default=datetime.utcnow)

    feedbacks = db.relationship('Feedback', backref='agendamento', lazy='dynamic', foreign_keys='Feedback.agendamento_id')

    def __repr__(self):
        return f'<Agendamento {self.id}>'


class Feedback(db.Model):
    __tablename__ = 'feedback'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    agendamento_id = db.Column(db.Integer, db.ForeignKey('agendamentos.id', ondelete='SET NULL'))
    comentario = db.Column(db.Text)
    nota = db.Column(db.Integer)
    autor = db.Column(db.String(100), nullable=False)
    data_feedback = db.Column(db.DateTime, default=datetime.utcnow)

    def __repr__(self):
        return f'<Feedback {self.id}>'
