# cSpell:disable
"""
Blueprint do painel administrativo.
"""
import logging
from datetime import datetime
from flask import Blueprint, render_template, request, redirect, url_for, flash, session
from sqlalchemy import text
from extensions import db, no_cache
from blueprints.auth import login_required

admin_bp = Blueprint('admin', __name__)
log = logging.getLogger(__name__)


@admin_bp.route("/adm", methods=['GET', 'POST'])
@login_required
@no_cache
def adm():
    try:
        if request.method == 'POST':
            if 'nome_servico' in request.form:
                nome_servico = request.form['nome_servico']
                descricao_servico = request.form.get('descricao_servico', '')
                db.session.execute(
                    text("INSERT INTO servicos (nome, descricao, ativo) VALUES (:nome, :desc, TRUE)"),
                    {"nome": nome_servico, "desc": descricao_servico}
                )
                db.session.commit()
                flash('Serviço cadastrado com sucesso!', 'success')
                return redirect(url_for('admin.adm'))

            elif 'agendamento_id' in request.form:
                agendamento_id = request.form['agendamento_id']
                acao = request.form['acao']
                if acao == 'confirmar':
                    db.session.execute(
                        text("UPDATE agendamentos SET status = 'CONCLUIDO' WHERE id = :aid"),
                        {"aid": agendamento_id}
                    )
                    flash('Agendamento confirmado com sucesso!', 'success')
                elif acao == 'cancelar':
                    db.session.execute(
                        text("UPDATE agendamentos SET status = 'CANCELADO' WHERE id = :aid"),
                        {"aid": agendamento_id}
                    )
                    flash('Agendamento cancelado com sucesso!', 'success')
                db.session.commit()
                return redirect(url_for('admin.adm'))

        result = db.session.execute(text("SELECT id, nome, descricao FROM servicos WHERE ativo = TRUE"))
        servicos = [dict(r) for r in result.mappings().all()]

        result = db.session.execute(text("""
            SELECT
                COALESCE(COUNT(*), 0) as total_agendamentos,
                COALESCE(SUM(CASE WHEN status = 'AGENDADO' THEN 1 ELSE 0 END), 0) as agendados,
                COALESCE(SUM(CASE WHEN status = 'CONCLUIDO' THEN 1 ELSE 0 END), 0) as concluidos,
                COALESCE(SUM(CASE WHEN status = 'CANCELADO' THEN 1 ELSE 0 END), 0) as cancelados
            FROM agendamentos
        """))
        stats_gerais = result.mappings().fetchone()

        data_filtro = request.args.get('data_filtro')
        data_para_calculo = data_filtro if data_filtro else datetime.now().date().isoformat()

        result = db.session.execute(text("""
            SELECT s.id as servico_id, s.nome as servico_nome, t.turno,
                   t.vagas_dia as capacidade, COUNT(a.id) as agendamentos
            FROM turmas t
            JOIN servicos s ON t.servico_id = s.id
            LEFT JOIN agendamentos a ON t.id = a.turma_id
                AND DATE(a.data_agendada) = :data
                AND a.status IN ('AGENDADO', 'CONCLUIDO')
            WHERE t.ativa = TRUE AND t.data_inicio <= :data1 AND t.data_fim >= :data2
            GROUP BY s.id, s.nome, t.turno, t.vagas_dia
            ORDER BY s.nome, t.turno
        """), {"data": data_para_calculo, "data1": data_para_calculo, "data2": data_para_calculo})
        ocupacao_por_servico = [dict(r) for r in result.mappings().all()]

        ocupacao_detalhada = []
        total_capacidade = 0
        total_agendamentos = 0
        for item in ocupacao_por_servico:
            capacidade = item['capacidade']
            agends = item['agendamentos']
            taxa = round((agends / capacidade) * 100) if capacidade > 0 else 0
            ocupacao_detalhada.append({
                'servico_id': item['servico_id'],
                'servico_nome': item['servico_nome'],
                'turno': item['turno'],
                'capacidade': capacidade,
                'agendamentos': agends,
                'taxa_ocupacao': taxa,
                'vagas_disponiveis': capacidade - agends
            })
            total_capacidade += capacidade
            total_agendamentos += agends

        taxa_ocupacao_geral = round((total_agendamentos / total_capacidade) * 100) if total_capacidade > 0 else 0

        result = db.session.execute(
            text("SELECT COUNT(*) as hoje FROM agendamentos WHERE DATE(data_agendada) = :data AND status IN ('AGENDADO', 'CONCLUIDO')"),
            {"data": data_para_calculo}
        )
        agendamentos_hoje = result.mappings().fetchone()["hoje"] or 0

        result = db.session.execute(text("""
            SELECT COUNT(*) AS semana FROM agendamentos
            WHERE strftime('%G-%V', data_agendada) = strftime('%G-%V', 'now', 'localtime')
            AND status IN ('AGENDADO', 'CONCLUIDO')
        """))
        total_semana = result.mappings().fetchone()["semana"]

        result = db.session.execute(text("SELECT ROUND(AVG(nota), 1) AS media FROM feedback"))
        avaliacao_media = result.mappings().fetchone()["media"] or 0

        result = db.session.execute(text("SELECT id, nome, descricao, ativo FROM servicos ORDER BY nome"))
        todos_servicos = [dict(r) for r in result.mappings().all()]

        status_filtro = request.args.get('status_filtro')
        query = """
            SELECT a.id, v.nome as cliente, v.telefone, s.nome as servico, a.data_agendada,
                CASE WHEN t.turno = 'MANHA' THEN '08:00' WHEN t.turno = 'TARDE' THEN '14:00' WHEN t.turno = 'NOITE' THEN '19:00' END as hora,
                a.status, a.observacoes
            FROM agendamentos a
            JOIN voluntarios v ON a.voluntario_id = v.id
            JOIN turmas t ON a.turma_id = t.id
            JOIN servicos s ON t.servico_id = s.id
            WHERE 1=1
        """
        params = {}
        if data_filtro:
            query += " AND DATE(a.data_agendada) = :data_filtro"
            params["data_filtro"] = data_filtro
        if status_filtro and status_filtro != 'all':
            query += " AND a.status = :status_filtro"
            params["status_filtro"] = status_filtro
        query += " ORDER BY a.data_agendada DESC, a.id DESC LIMIT 50"

        result = db.session.execute(text(query), params)
        todos_agendamentos = [dict(r) for r in result.mappings().all()]

        for agendamento in todos_agendamentos:
            if agendamento.get('data_agendada'):
                if isinstance(agendamento['data_agendada'], datetime):
                    agendamento['data_formatada'] = agendamento['data_agendada'].strftime('%d/%m/%Y')
                else:
                    try:
                        data_obj = datetime.strptime(str(agendamento['data_agendada']), '%Y-%m-%d')
                        agendamento['data_formatada'] = data_obj.strftime('%d/%m/%Y')
                    except (ValueError, TypeError):
                        agendamento['data_formatada'] = str(agendamento['data_agendada'])
            else:
                agendamento['data_formatada'] = 'Data não disponível'

        result = db.session.execute(text("""
            SELECT s.nome, COUNT(a.id) as total
            FROM servicos s
            LEFT JOIN turmas t ON s.id = t.servico_id
            LEFT JOIN agendamentos a ON t.id = a.turma_id
            WHERE date(a.data_agendada) >= date('now', '-30 days', 'localtime')
            AND a.status IN ('AGENDADO', 'CONCLUIDO')
            GROUP BY s.id, s.nome
            ORDER BY total DESC
            LIMIT 5
        """))
        servicos_populares = [dict(r) for r in result.mappings().all()]

        result = db.session.execute(text("""
            SELECT ROUND((SUM(CASE WHEN status = 'CONCLUIDO' THEN 1 ELSE 0 END) /
                NULLIF(SUM(CASE WHEN status IN ('CONCLUIDO', 'AGENDADO') THEN 1 ELSE 0 END), 0)) * 100, 1) as taxa_comparecimento
            FROM agendamentos
            WHERE date(data_agendada) >= date('now', '-30 days', 'localtime')
        """))
        taxa_comparecimento = result.mappings().fetchone()["taxa_comparecimento"] or 0

        result = db.session.execute(text("""
            SELECT CASE WHEN t.turno = 'MANHA' THEN '08:00' WHEN t.turno = 'TARDE' THEN '14:00' WHEN t.turno = 'NOITE' THEN '19:00' END as horario,
                COUNT(a.id) as total
            FROM agendamentos a
            JOIN turmas t ON a.turma_id = t.id
            WHERE date(a.data_agendada) >= date('now', '-30 days', 'localtime')
            AND a.status IN ('AGENDADO', 'CONCLUIDO')
            GROUP BY t.turno
            ORDER BY total DESC
            LIMIT 1
        """))
        horario_pico = result.mappings().fetchone()
        horario_pico_str = horario_pico['horario'] if horario_pico else '14:00'

        result = db.session.execute(text("""
            SELECT COUNT(DISTINCT voluntario_id) as novos_clientes
            FROM agendamentos
            WHERE strftime('%Y-%m', data_agendada) = strftime('%Y-%m', 'now', 'localtime')
            AND status IN ('AGENDADO', 'CONCLUIDO')
        """))
        novos_clientes = result.mappings().fetchone()["novos_clientes"]

        result = db.session.execute(text("""
            SELECT v.nome as cliente, s.nome as servico, a.data_agendada,
                CASE WHEN t.turno = 'MANHA' THEN '08:00' WHEN t.turno = 'TARDE' THEN '14:00' WHEN t.turno = 'NOITE' THEN '19:00' END as hora,
                a.status
            FROM agendamentos a
            JOIN voluntarios v ON a.voluntario_id = v.id
            JOIN turmas t ON a.turma_id = t.id
            JOIN servicos s ON t.servico_id = s.id
            WHERE strftime('%G-%V', a.data_agendada) = strftime('%G-%V', 'now', 'localtime')
            AND a.status IN ('AGENDADO', 'CONCLUIDO')
            ORDER BY a.data_agendada ASC,
                CASE t.turno WHEN 'MANHA' THEN 1 WHEN 'TARDE' THEN 2 WHEN 'NOITE' THEN 3 ELSE 4 END
            LIMIT 15
        """))
        agendamentos_semana = [dict(r) for r in result.mappings().all()]

        for agendamento in agendamentos_semana:
            if agendamento.get('data_agendada'):
                if isinstance(agendamento['data_agendada'], datetime):
                    agendamento['data_simples'] = agendamento['data_agendada'].strftime('%d/%m')
                else:
                    try:
                        data_obj = datetime.strptime(str(agendamento['data_agendada']), '%Y-%m-%d')
                        agendamento['data_simples'] = data_obj.strftime('%d/%m')
                    except (ValueError, TypeError):
                        agendamento['data_simples'] = 'N/D'
            else:
                agendamento['data_simples'] = 'N/D'

        return render_template(
            "adm.html",
            total_agendamentos=stats_gerais['total_agendamentos'],
            servicos_ativos=len(servicos),
            taxa_ocupacao_geral=taxa_ocupacao_geral,
            avaliacao_media=avaliacao_media,
            agendamentos_hoje=agendamentos_hoje,
            pendentes=stats_gerais['agendados'],
            confirmados=stats_gerais['concluidos'],
            total_semana=total_semana,
            todos_servicos=todos_servicos,
            todos_agendamentos=todos_agendamentos,
            servicos_populares=servicos_populares,
            taxa_comparecimento=taxa_comparecimento,
            horario_pico=horario_pico_str,
            novos_clientes=novos_clientes,
            agendamentos_semana=agendamentos_semana,
            admin_nome=session.get('admin_nome', 'Administrador'),
            ocupacao_detalhada=ocupacao_detalhada,
            total_capacidade=total_capacidade,
            total_agendamentos_dia=total_agendamentos,
            data_para_calculo=data_para_calculo
        )

    except Exception as e:
        log.exception("Erro no painel admin")
        flash('Erro ao carregar painel administrativo.', 'error')
        return redirect(url_for('auth.admin_login_page'))
