# cSpell:disable
"""
Blueprint das APIs REST - servicos, turmas, agendamentos, voluntarios, feedbacks.
"""
import logging
from datetime import datetime
from flask import Blueprint, request, jsonify
from sqlalchemy import text, bindparam
from extensions import db
from db_util import last_inserted_id
from blueprints.auth import login_required

api_bp = Blueprint('api', __name__, url_prefix='/api')


def _data_para_iso_ymd(val):
    """SQLite/driver pode devolver DATE como str; normaliza para yyyy-mm-dd."""
    if val is None:
        return None
    if hasattr(val, 'strftime'):
        return val.strftime('%Y-%m-%d')
    s = str(val).strip()
    return s.split('T')[0][:10] if s else None


def _row_to_dict(row):
    """Converte RowMapping para dict, formatando datas quando necessário."""
    d = dict(row)
    for key in ('data_inicio', 'data_fim', 'data_agendada', 'data_feedback'):
        if key in d and d[key]:
            val = d[key]
            if hasattr(val, 'strftime'):
                d[key] = val.strftime('%Y-%m-%d') if 'date' in type(val).__name__.lower() else val.strftime('%Y-%m-%d %H:%M:%S')
    return d


# --- Serviços ---

@api_bp.route("/servicos", methods=["POST"])
@login_required
def criar_servico_api():
    try:
        dados = request.get_json()
        if not dados:
            return jsonify({"erro": "Dados inválidos"}), 400

        nome = dados.get("nome", "").strip()
        descricao = dados.get("descricao", "").strip()

        if not nome or len(nome) > 100:
            return jsonify({"erro": "Nome do serviço é obrigatório e deve ter no máximo 100 caracteres"}), 400
        if len(descricao) > 1000:
            return jsonify({"erro": "Descrição muito longa (máximo 1000 caracteres)"}), 400

        db.session.execute(
            text("INSERT INTO servicos (nome, descricao, ativo) VALUES (:nome, :desc, TRUE)"),
            {"nome": nome, "desc": descricao}
        )
        db.session.flush()
        servico_id = last_inserted_id(db.session)
        db.session.commit()

        return jsonify({"mensagem": "Serviço criado com sucesso!", "id": servico_id})
    except Exception as e:
        db.session.rollback()
        log.exception("Erro ao criar servico")
        return jsonify({"erro": "Erro ao criar serviço"}), 500


@api_bp.route("/servicos/<int:id>/status", methods=["PUT"])
@login_required
def atualizar_status_servico(id):
    try:
        dados = request.get_json()
        if not dados:
            return jsonify({"erro": "Dados inválidos"}), 400
        status = dados.get("status")
        if status not in ['ativo', 'inativo']:
            return jsonify({"erro": "Status deve ser 'ativo' ou 'inativo'"}), 400

        db.session.execute(
            text("UPDATE servicos SET ativo = :ativo WHERE id = :id"),
            {"ativo": status == 'ativo', "id": id}
        )
        db.session.commit()
        return jsonify({"mensagem": f"Serviço {status} com sucesso!"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"erro": "Erro ao atualizar status"}), 500


@api_bp.route("/servicos")
def api_servicos():
    try:
        result = db.session.execute(text("SELECT id, nome, descricao, ativo FROM servicos ORDER BY nome"))
        servicos = [dict(r) for r in result.mappings().all()]
        return jsonify(servicos)
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/servicos/<int:id>")
def api_servico_por_id(id):
    try:
        result = db.session.execute(
            text("SELECT id, nome, descricao, ativo FROM servicos WHERE id = :id"),
            {"id": id}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Serviço não encontrado"}), 404
        return jsonify(dict(row))
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/servicos/<int:id>", methods=["PUT"])
@login_required
def atualizar_servico(id):
    try:
        dados = request.get_json()
        if not dados:
            return jsonify({"erro": "Dados inválidos"}), 400
        nome = (dados.get("nome") or "").strip()
        descricao = (dados.get("descricao") or "").strip()
        if not nome:
            return jsonify({"erro": "Nome do serviço é obrigatório"}), 400
        if len(nome) > 100:
            return jsonify({"erro": "Nome deve ter no máximo 100 caracteres"}), 400
        if len(descricao) > 1000:
            return jsonify({"erro": "Descrição muito longa (máximo 1000 caracteres)"}), 400

        db.session.execute(
            text("UPDATE servicos SET nome = :nome, descricao = :desc WHERE id = :id"),
            {"nome": nome, "desc": descricao, "id": id}
        )
        db.session.commit()
        return jsonify({"mensagem": "Serviço atualizado com sucesso!"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/servicos/<int:id>", methods=["DELETE"])
@login_required
def deletar_servico(id):
    try:
        result = db.session.execute(
            text("SELECT id, nome FROM servicos WHERE id = :id"),
            {"id": id}
        )
        servico_row = result.mappings().fetchone()
        if not servico_row:
            return jsonify({"erro": "Serviço não encontrado"}), 404
        servico_nome = servico_row["nome"]

        result = db.session.execute(
            text("SELECT id FROM turmas WHERE servico_id = :id"),
            {"id": id}
        )
        turmas_ids = [r["id"] for r in result.mappings().all()]

        agendamentos_excluidos = 0
        feedbacks_atualizados = 0

        for turma_id in turmas_ids:
            result = db.session.execute(
                text("SELECT id FROM agendamentos WHERE turma_id = :tid"),
                {"tid": turma_id}
            )
            agendamentos_ids = [r["id"] for r in result.mappings().all()]

            if agendamentos_ids:
                stmt = text(
                    "UPDATE feedback SET agendamento_id = NULL WHERE agendamento_id IN :ids"
                ).bindparams(bindparam("ids", expanding=True))
                r = db.session.execute(stmt, {"ids": agendamentos_ids})
                feedbacks_atualizados += r.rowcount

            r = db.session.execute(
                text("DELETE FROM agendamentos WHERE turma_id = :tid"),
                {"tid": turma_id}
            )
            agendamentos_excluidos += r.rowcount

        if turmas_ids:
            db.session.execute(
                text("DELETE FROM turmas WHERE servico_id = :id"),
                {"id": id}
            )
        turmas_excluidas = len(turmas_ids)

        db.session.execute(
            text("DELETE FROM servicos WHERE id = :id"),
            {"id": id}
        )
        db.session.commit()

        mensagem = f"Serviço '{servico_nome}' excluído com sucesso!"
        if turmas_excluidas > 0:
            mensagem += f" {turmas_excluidas} turma(s) excluída(s)."
        if agendamentos_excluidos > 0:
            mensagem += f" {agendamentos_excluidos} agendamento(s) excluído(s)."
        if feedbacks_atualizados > 0:
            mensagem += f" {feedbacks_atualizados} feedback(s) atualizado(s)."

        return jsonify({"mensagem": mensagem})
    except Exception as e:
        db.session.rollback()
        log.exception("Erro ao excluir servico id=%s", id)
        return jsonify({"erro": str(e)}), 500


# --- Turmas ---

@api_bp.route("/turmas", methods=["POST"])
@login_required
def criar_turma_api():
    try:
        dados = request.get_json()
        if not dados:
            return jsonify({"erro": "Dados inválidos"}), 400

        nome = dados.get("nome", "").strip()
        servico_id = dados.get("servico_id")
        turno = (dados.get("turno") or "").strip().upper()
        data_inicio = (dados.get("data_inicio") or "").strip()
        data_fim = (dados.get("data_fim") or "").strip()
        vagas_dia = dados.get("vagas_dia", 1)

        if not all([nome, servico_id, turno, data_inicio, data_fim]):
            return jsonify({"erro": "Todos os campos são obrigatórios"}), 400

        try:
            servico_id = int(servico_id)
        except (ValueError, TypeError):
            return jsonify({"erro": "ID do serviço deve ser um número"}), 400

        if turno not in ['MANHA', 'TARDE', 'NOITE']:
            return jsonify({"erro": "Turno inválido. Use: MANHA, TARDE ou NOITE"}), 400
        if servico_id <= 0:
            return jsonify({"erro": "ID do serviço inválido"}), 400

        try:
            vagas_dia = int(vagas_dia)
        except (ValueError, TypeError):
            return jsonify({"erro": "Vagas por dia deve ser um número"}), 400
        if vagas_dia < 1 or vagas_dia > 50:
            return jsonify({"erro": "O número de vagas deve ser entre 1 e 50"}), 400

        try:
            datetime.strptime(data_inicio, '%Y-%m-%d')
            datetime.strptime(data_fim, '%Y-%m-%d')
        except ValueError:
            return jsonify({"erro": "Formato de data inválido. Use YYYY-MM-DD"}), 400

        result = db.session.execute(
            text("SELECT id, nome FROM servicos WHERE id = :sid"),
            {"sid": servico_id}
        )
        if not result.mappings().fetchone():
            return jsonify({"erro": "Serviço não encontrado"}), 404

        db.session.execute(
            text("""
                INSERT INTO turmas (nome, servico_id, turno, data_inicio, data_fim, vagas_dia, ativa)
                VALUES (:nome, :sid, :turno, :di, :df, :vagas, TRUE)
            """),
            {"nome": nome, "sid": servico_id, "turno": turno, "di": data_inicio, "df": data_fim, "vagas": vagas_dia}
        )
        db.session.flush()
        turma_id = last_inserted_id(db.session)
        db.session.commit()

        return jsonify({
            "mensagem": "Turma criada com sucesso!",
            "id": turma_id,
            "nome": nome,
            "servico_id": servico_id
        })
    except Exception as e:
        db.session.rollback()
        log.exception("Erro ao criar turma")
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/servicos/<int:servico_id>/turmas")
def api_turmas_por_servico(servico_id):
    try:
        result = db.session.execute(
            text("""
                SELECT t.id, t.nome, t.turno, t.data_inicio, t.data_fim, t.vagas_dia, t.ativa, s.nome as servico_nome
                FROM turmas t
                JOIN servicos s ON t.servico_id = s.id
                WHERE t.servico_id = :sid
                ORDER BY t.turno, t.data_inicio
            """),
            {"sid": servico_id}
        )
        turmas = []
        for r in result.mappings().all():
            t = dict(r)
            if t.get('data_inicio'):
                t['data_inicio_formatada'] = t['data_inicio'].strftime('%d/%m/%Y') if hasattr(t['data_inicio'], 'strftime') else str(t['data_inicio'])
            if t.get('data_fim'):
                t['data_fim_formatada'] = t['data_fim'].strftime('%d/%m/%Y') if hasattr(t['data_fim'], 'strftime') else str(t['data_fim'])
            turmas.append(t)
        return jsonify(turmas)
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas")
def api_turmas():
    try:
        result = db.session.execute(text("""
            SELECT t.id, t.nome, t.turno, s.nome AS servico, t.data_inicio, t.data_fim, t.vagas_dia, t.ativa
            FROM turmas t
            JOIN servicos s ON t.servico_id = s.id
            ORDER BY t.id DESC
        """))
        turmas = [_row_to_dict(r) for r in result.mappings().all()]
        return jsonify(turmas)
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/<int:id>")
def api_turma_por_id(id):
    try:
        result = db.session.execute(
            text("""
                SELECT t.id, t.nome, t.turno, t.data_inicio, t.data_fim, t.vagas_dia, t.ativa, t.servico_id, s.nome as servico_nome
                FROM turmas t
                JOIN servicos s ON t.servico_id = s.id
                WHERE t.id = :id
            """),
            {"id": id}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Turma não encontrada"}), 404
        return jsonify(_row_to_dict(row))
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/<int:id>", methods=["PUT"])
@login_required
def atualizar_turma(id):
    try:
        dados = request.get_json()
        if not dados:
            return jsonify({"erro": "Dados inválidos"}), 400

        nome = (dados.get("nome") or "").strip()
        turno = (dados.get("turno") or "").strip().upper()
        data_inicio = (dados.get("data_inicio") or "").strip()
        data_fim = (dados.get("data_fim") or "").strip()
        try:
            vagas_dia = int(dados.get("vagas_dia", 1))
        except (ValueError, TypeError):
            return jsonify({"erro": "Vagas por dia deve ser um número"}), 400

        if not all([nome, turno, data_inicio, data_fim]):
            return jsonify({"erro": "Todos os campos são obrigatórios"}), 400
        if vagas_dia < 1 or vagas_dia > 50:
            return jsonify({"erro": "O número de vagas deve ser entre 1 e 50"}), 400
        if turno not in ['MANHA', 'TARDE', 'NOITE']:
            return jsonify({"erro": "Turno inválido. Use: MANHA, TARDE ou NOITE"}), 400

        try:
            datetime.strptime(data_inicio, '%Y-%m-%d')
            datetime.strptime(data_fim, '%Y-%m-%d')
        except ValueError:
            return jsonify({"erro": "Formato de data inválido. Use YYYY-MM-DD"}), 400

        db.session.execute(
            text("UPDATE turmas SET nome = :nome, turno = :turno, data_inicio = :di, data_fim = :df, vagas_dia = :vagas WHERE id = :id"),
            {"nome": nome, "turno": turno, "di": data_inicio, "df": data_fim, "vagas": vagas_dia, "id": id}
        )
        db.session.commit()
        return jsonify({"mensagem": "Turma atualizada com sucesso!"})
    except Exception as e:
        db.session.rollback()
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/<int:id>", methods=["DELETE"])
@login_required
def deletar_turma(id):
    try:
        result = db.session.execute(
            text("SELECT id, nome FROM turmas WHERE id = :id"),
            {"id": id}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Turma não encontrada"}), 404
        turma_nome = row["nome"]

        result = db.session.execute(
            text("SELECT id FROM agendamentos WHERE turma_id = :id"),
            {"id": id}
        )
        agendamentos_ids = [r["id"] for r in result.mappings().all()]

        feedbacks_atualizados = 0
        if agendamentos_ids:
            stmt = text("UPDATE feedback SET agendamento_id = NULL WHERE agendamento_id IN :ids").bindparams(
                bindparam("ids", expanding=True)
            )
            r = db.session.execute(stmt, {"ids": agendamentos_ids})
            feedbacks_atualizados = r.rowcount

        r = db.session.execute(
            text("DELETE FROM agendamentos WHERE turma_id = :id"),
            {"id": id}
        )
        agendamentos_excluidos = r.rowcount

        db.session.execute(text("DELETE FROM turmas WHERE id = :id"), {"id": id})
        db.session.commit()

        mensagem = f"Turma '{turma_nome}' excluída com sucesso!"
        if agendamentos_excluidos > 0:
            mensagem += f" {agendamentos_excluidos} agendamento(s) excluído(s)."
        if feedbacks_atualizados > 0:
            mensagem += f" {feedbacks_atualizados} feedback(s) atualizado(s)."

        return jsonify({"mensagem": mensagem})
    except Exception as e:
        db.session.rollback()
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/datas_disponiveis")
def api_datas_disponiveis():
    try:
        servico_id = request.args.get('servico_id')
        turno = request.args.get('turno')
        if not servico_id or not turno:
            return jsonify({"erro": "servico_id e turno são obrigatórios"}), 400

        result = db.session.execute(
            text("""
                SELECT data_inicio, data_fim, vagas_dia
                FROM turmas
                WHERE servico_id = :sid AND turno = :turno AND COALESCE(ativa, 1) = 1
                AND date(data_fim) >= date('now', 'localtime')
                ORDER BY date(data_inicio) ASC
                LIMIT 1
            """),
            {"sid": servico_id, "turno": turno}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Nenhuma turma disponível para este serviço e turno"}), 404

        d = dict(row)
        return jsonify({
            "data_inicio": _data_para_iso_ymd(d.get('data_inicio')),
            "data_fim": _data_para_iso_ymd(d.get('data_fim')),
            "vagas_dia": d['vagas_dia']
        })
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/<int:turma_id>/verificar")
def verificar_turma_criada(turma_id):
    try:
        result = db.session.execute(
            text("""
                SELECT t.id, t.nome, t.turno, t.data_inicio, t.data_fim, t.vagas_dia, t.ativa, s.nome as servico_nome
                FROM turmas t
                JOIN servicos s ON t.servico_id = s.id
                WHERE t.id = :tid
            """),
            {"tid": turma_id}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Turma não encontrada"}), 404
        return jsonify(_row_to_dict(row))
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/buscar")
def api_buscar_turma():
    try:
        servico_id = request.args.get('servico_id')
        turno = request.args.get('turno')
        if not servico_id or not turno:
            return jsonify({"erro": "servico_id e turno são obrigatórios"}), 400

        result = db.session.execute(
            text("""
                SELECT id, nome, servico_id, turno, vagas_dia, ativa
                FROM turmas
                WHERE servico_id = :sid AND turno = :turno AND COALESCE(ativa, 1) = 1
                AND date(data_fim) >= date('now', 'localtime')
                ORDER BY date(data_inicio) ASC
                LIMIT 1
            """),
            {"sid": servico_id, "turno": turno}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Nenhuma turma ativa encontrada para este serviço e turno"}), 404
        return jsonify({
            "turma_id": row["id"],
            "turma_nome": row["nome"],
            "turno": row["turno"],
            "vagas_dia": row["vagas_dia"],
            "ativa": row["ativa"]
        })
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/turmas/vagas_disponiveis")
def api_vagas_disponiveis():
    try:
        turma_id = request.args.get('turma_id')
        data = request.args.get('data')
        if not turma_id or not data:
            return jsonify({"erro": "turma_id e data são obrigatórios"}), 400

        result = db.session.execute(
            text("SELECT id, nome, servico_id, turno, vagas_dia FROM turmas WHERE id = :tid AND COALESCE(ativa, 1) = 1"),
            {"tid": turma_id}
        )
        row = result.mappings().fetchone()
        if not row:
            return jsonify({"erro": "Turma não encontrada"}), 404

        result = db.session.execute(
            text("""
                SELECT COUNT(*) as agendamentos_count
                FROM agendamentos
                WHERE turma_id = :tid AND data_agendada = :data
                AND status IN ('AGENDADO', 'CONCLUIDO')
            """),
            {"tid": turma_id, "data": data}
        )
        agendamentos_count = result.mappings().fetchone()["agendamentos_count"]
        vagas_disponiveis = max(0, row['vagas_dia'] - agendamentos_count)

        return jsonify({
            "turma_id": row["id"],
            "turma_nome": row["nome"],
            "turno": row["turno"],
            "vagas_total": row["vagas_dia"],
            "vagas_ocupadas": agendamentos_count,
            "vagas_disponiveis": vagas_disponiveis,
            "data": data
        })
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


# --- Agendamentos e Calendário ---

@api_bp.route("/agendamentos")
@login_required
def api_agendamentos():
    try:
        result = db.session.execute(text("""
            SELECT a.id, v.nome AS cliente, v.telefone, s.nome AS servico,
                DATE_FORMAT(a.data_agendada, '%%Y-%%m-%%d') AS data, t.turno, a.status, a.observacoes
            FROM agendamentos a
            JOIN voluntarios v ON a.voluntario_id = v.id
            JOIN turmas t ON a.turma_id = t.id
            JOIN servicos s ON t.servico_id = s.id
            ORDER BY a.data_agendada DESC
            LIMIT 100
        """))
        return jsonify([dict(r) for r in result.mappings().all()])
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


@api_bp.route("/agendamentos/calendario/<int:year>/<int:month>")
def api_agendamentos_calendario(year, month):
    try:
        result = db.session.execute(
            text("""
                SELECT DAY(a.data_agendada) as dia, COUNT(a.id) as total_agendamentos
                FROM agendamentos a
                WHERE YEAR(a.data_agendada) = :yr AND MONTH(a.data_agendada) = :mo
                AND a.status != 'CANCELADO'
                GROUP BY DAY(a.data_agendada)
                ORDER BY dia
            """),
            {"yr": year, "mo": month}
        )
        agendamentos_dict = {r["dia"]: r["total_agendamentos"] for r in result.mappings().all()}
        return jsonify({"ano": year, "mes": month, "agendamentos": agendamentos_dict})
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


# --- Voluntários ---

@api_bp.route("/voluntarios")
@login_required
def api_voluntarios():
    try:
        result = db.session.execute(text("SELECT id, nome, telefone FROM voluntarios ORDER BY nome LIMIT 100"))
        return jsonify([dict(r) for r in result.mappings().all()])
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


# --- Feedbacks ---

@api_bp.route("/feedbacks")
def api_feedbacks():
    try:
        result = db.session.execute(text("""
            SELECT f.id, f.autor, f.nota, f.comentario, f.data_feedback
            FROM feedback f
            ORDER BY f.data_feedback DESC
        """))
        feedbacks = []
        for r in result.mappings().all():
            d = dict(r)
            if d.get('data_feedback') and hasattr(d['data_feedback'], 'isoformat'):
                d['data_feedback'] = d['data_feedback'].isoformat()
            feedbacks.append(d)
        return jsonify(feedbacks)
    except Exception as e:
        return jsonify({"erro": str(e)}), 500


# --- CSRF Token ---

@api_bp.route("/csrf-token")
def get_csrf_token():
    try:
        from extensions import CSRF_AVAILABLE, csrf
        from flask_wtf.csrf import generate_csrf
        if CSRF_AVAILABLE and csrf:
            return jsonify({'csrf_token': generate_csrf()})
    except Exception:
        pass
    return jsonify({'csrf_token': ''})
