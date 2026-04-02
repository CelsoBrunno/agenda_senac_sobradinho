# cSpell:disable
"""
Blueprint de rotas públicas - agendamento, consulta, feedback.
"""
import logging
from datetime import datetime
from flask import Blueprint, render_template, request, redirect, url_for, flash, session
from sqlalchemy import text
from extensions import db, exempt_csrf_if_needed
from db_util import last_inserted_id

public_bp = Blueprint('public', __name__)
log = logging.getLogger(__name__)


def horario_para_turno(horario_str):
    mapping = {"08:00": "MANHA", "14:00": "TARDE", "19:00": "NOITE"}
    return mapping.get(horario_str)


@public_bp.route('/')
def index():
    return render_template("index.html")


@public_bp.route("/agendar")
def agendar():
    servicos = []
    try:
        result = db.session.execute(text("SELECT id, nome FROM servicos WHERE ativo = TRUE"))
        rows = result.mappings().all()
        servicos = [dict(r) for r in rows]
    except Exception:
        log.exception("Erro ao buscar servicos em /agendar")
        servicos = []

    try:
        return render_template("agendar.html", servicos=servicos)
    except Exception:
        log.exception("Erro ao renderizar template /agendar")
        return "<h1>Erro ao carregar página. Tente novamente mais tarde.</h1>", 500


@public_bp.route("/confirmacao", methods=["POST"])
def confirmacao():
    try:
        servico_value = request.form.get("desiredService")
        full_name = request.form.get("fullName", "").strip()
        phone = request.form.get("phone", "").strip()
        data_iso = request.form.get("dataISO", "").strip()
        hour = request.form.get("hour", "").strip()
        observations = request.form.get("observations", "").strip()

        if not servico_value or not full_name or not phone or not data_iso or not hour:
            flash("Preencha todos os campos obrigatórios.", "error")
            return redirect(url_for("public.agendar"))

        if len(full_name) > 100:
            flash("Nome muito longo (máximo 100 caracteres).", "error")
            return redirect(url_for("public.agendar"))

        if len(phone) > 20:
            flash("Telefone inválido.", "error")
            return redirect(url_for("public.agendar"))

        if len(observations) > 1000:
            flash("Observações muito longas (máximo 1000 caracteres).", "error")
            return redirect(url_for("public.agendar"))

        try:
            datetime.strptime(data_iso, '%Y-%m-%d')
        except ValueError:
            flash("Data inválida.", "error")
            return redirect(url_for("public.agendar"))

        turno = horario_para_turno(hour)
        if not turno:
            flash("Horário inválido.", "error")
            return redirect(url_for("public.agendar"))

        result = db.session.execute(
            text("SELECT id, nome FROM servicos WHERE id=:sid AND ativo = TRUE LIMIT 1"),
            {"sid": servico_value}
        )
        servico_row = result.mappings().fetchone()
        if not servico_row:
            flash("Serviço selecionado não existe ou está inativo.", "error")
            return redirect(url_for("public.agendar"))

        servico_nome = servico_row["nome"]

        result = db.session.execute(
            text("""
                SELECT id, nome, servico_id, turno, vagas_dia FROM turmas
                WHERE servico_id=:sid AND turno=:turno AND ativa = TRUE LIMIT 1
            """),
            {"sid": servico_value, "turno": turno}
        )
        turma_row = result.mappings().fetchone()
        if not turma_row:
            flash(f"Não há turmas disponíveis para {servico_nome} no turno da {turno.lower()}.", "error")
            return redirect(url_for("public.agendar"))

        turma = dict(turma_row)

        result = db.session.execute(
            text("""
                SELECT COUNT(*) as agendamentos_na_data
                FROM agendamentos
                WHERE turma_id = :tid AND data_agendada = :data AND status != 'CANCELADO'
            """),
            {"tid": turma["id"], "data": data_iso}
        )
        agendamentos_existentes = result.mappings().fetchone()["agendamentos_na_data"]

        if agendamentos_existentes >= turma['vagas_dia']:
            flash(f"Desculpe, não há vagas disponíveis para esta data. Máximo de {turma['vagas_dia']} vaga(s) por dia.", "error")
            return redirect(url_for("public.agendar"))

        session.permanent = True
        session["dados_agendamento"] = {
            "servico_id": servico_value,
            "servico_nome": servico_nome,
            "full_name": full_name,
            "phone": phone,
            "data_iso": data_iso,
            "hour": hour,
            "turno": turno,
            "turma_id": turma["id"],
            "observations": observations
        }

        return render_template("confirmacao.html", agendamento=session["dados_agendamento"])

    except Exception:
        log.exception("Erro em /confirmacao")
        flash("Erro ao processar agendamento. Tente novamente.", "error")
        return redirect(url_for("public.agendar"))


@public_bp.route("/salvar_agendamento", methods=["POST"])
def salvar_agendamento():
    dados = session.get("dados_agendamento")
    if not dados:
        flash("Refaça o agendamento, dados não encontrados.", "error")
        return redirect(url_for("public.agendar"))

    try:
        result = db.session.execute(
            text("SELECT id FROM voluntarios WHERE telefone=:tel LIMIT 1"),
            {"tel": dados["phone"]}
        )
        volunt_row = result.mappings().fetchone()

        if volunt_row:
            voluntario_id = volunt_row["id"]
        else:
            db.session.execute(
                text("INSERT INTO voluntarios (nome, telefone) VALUES (:nome, :tel)"),
                {"nome": dados["full_name"], "tel": dados["phone"]}
            )
            db.session.flush()
            voluntario_id = last_inserted_id(db.session)

        observations = dados.get("observations", "")

        db.session.execute(
            text("""
                INSERT INTO agendamentos (voluntario_id, turma_id, data_agendada, observacoes, status)
                VALUES (:vid, :tid, :data, :obs, 'AGENDADO')
            """),
            {"vid": voluntario_id, "tid": dados["turma_id"], "data": dados["data_iso"], "obs": observations}
        )
        db.session.commit()

        session.pop("dados_agendamento", None)
        flash("Agendamento salvo com sucesso!", "success")
        return redirect(url_for("public.agendar"))

    except Exception as err:
        db.session.rollback()
        log.exception("Erro ao salvar agendamento")
        flash("Erro ao salvar agendamento. Tente novamente.", "error")
        return redirect(url_for("public.agendar"))


@public_bp.route("/feedback")
def feedback():
    return render_template("feedback.html")


@public_bp.route("/salvar_feedback", methods=["POST"])
def salvar_feedback():
    try:
        nome = request.form.get("nome", "").strip()
        rating = request.form.get("nota", "0").strip()
        comentario = request.form.get("comentario", "").strip()

        if not nome:
            flash("Por favor, informe seu nome.", "error")
            return redirect(url_for("public.feedback"))

        if len(nome) > 100:
            flash("Nome muito longo (máximo 100 caracteres).", "error")
            return redirect(url_for("public.feedback"))

        if not comentario:
            flash("Por favor, escreva um comentário.", "error")
            return redirect(url_for("public.feedback"))

        if len(comentario) > 2000:
            flash("Comentário muito longo (máximo 2000 caracteres).", "error")
            return redirect(url_for("public.feedback"))

        try:
            nota = int(rating) if rating else 0
        except ValueError:
            nota = 0

        if nota < 1 or nota > 5:
            flash("Por favor, avalie o serviço com 1 a 5 estrelas.", "error")
            return redirect(url_for("public.feedback"))

        db.session.execute(
            text("INSERT INTO feedback (autor, nota, comentario, agendamento_id) VALUES (:autor, :nota, :comentario, :aid)"),
            {"autor": nome, "nota": nota, "comentario": comentario, "aid": None}
        )
        db.session.commit()

        flash("Feedback enviado com sucesso! Obrigado pela sua contribuição.", "success")
        return redirect(url_for("public.feedback"))

    except Exception as err:
        db.session.rollback()
        log.exception("Erro ao salvar feedback")
        flash("Erro ao salvar feedback. Tente novamente.", "error")
        return redirect(url_for("public.feedback"))


@public_bp.route("/consultar", methods=["GET", "POST"])
@exempt_csrf_if_needed
def consultar():
    if request.method == "GET":
        try:
            return render_template("consultar.html")
        except Exception:
            log.exception("Erro ao renderizar /consultar GET")
            return "<h1>Erro ao carregar página. Tente novamente mais tarde.</h1>", 500

    telefone = request.form.get("telefone", "").strip()
    if not telefone:
        flash("Por favor, informe seu telefone.", "error")
        return render_template("consultar.html")

    try:
        result = db.session.execute(
            text("SELECT id, nome, telefone FROM voluntarios WHERE telefone = :tel LIMIT 1"),
            {"tel": telefone}
        )
        voluntario_row = result.mappings().fetchone()

        if not voluntario_row:
            flash(f"❌ Nenhum agendamento encontrado para: {telefone}", "error")
            return render_template("consultar.html")

        voluntario = dict(voluntario_row)

        result = db.session.execute(
            text("""
                SELECT a.id, a.voluntario_id, a.turma_id, a.data_agendada, a.observacoes, a.status,
                       s.nome as servico_nome, t.turno
                FROM agendamentos a
                INNER JOIN turmas t ON a.turma_id = t.id
                INNER JOIN servicos s ON t.servico_id = s.id
                WHERE a.voluntario_id = :vid
                ORDER BY a.data_agendada DESC
            """),
            {"vid": voluntario['id']}
        )
        rows = result.mappings().all()
        agendamentos = [dict(r) for r in rows]

        if not agendamentos:
            flash(f"📭 Voluntário encontrado mas não há agendamentos para: {telefone}", "info")
            return render_template("consultar.html")

        for agendamento in agendamentos:
            if agendamento.get('data_agendada'):
                try:
                    if isinstance(agendamento['data_agendada'], datetime):
                        agendamento['data_formatada'] = agendamento['data_agendada'].strftime('%d/%m/%Y')
                    elif isinstance(agendamento['data_agendada'], str):
                        data_obj = datetime.strptime(agendamento['data_agendada'], '%Y-%m-%d')
                        agendamento['data_formatada'] = data_obj.strftime('%d/%m/%Y')
                    else:
                        agendamento['data_formatada'] = str(agendamento['data_agendada'])
                except Exception:
                    agendamento['data_formatada'] = 'Data inválida'
            else:
                agendamento['data_formatada'] = 'Data não disponível'

            turno_horarios = {'MANHA': '08:00', 'TARDE': '14:00', 'NOITE': '19:00'}
            agendamento['hora'] = turno_horarios.get(agendamento.get('turno', ''), '--:--')

        flash(f"✅ Encontrados {len(agendamentos)} agendamento(s)!", "success")
        return render_template("consultar.html", agendamentos=agendamentos)

    except Exception as e:
        error_msg = str(e)
        error_type = type(e).__name__
        log.exception("Erro em /consultar")

        if 'CSRF' in error_type or 'csrf' in error_msg.lower():
            flash("Erro de segurança. Por favor, recarregue a página e tente novamente.", "error")
        elif 'connection' in error_msg.lower() or 'sqlite' in error_msg.lower():
            flash("Erro de conexão com o banco de dados. Tente novamente em alguns instantes.", "error")
        else:
            flash("Erro ao consultar agendamentos. Tente novamente.", "error")

        return render_template("consultar.html")


@public_bp.route("/cancelar_agendamento", methods=["POST"])
def cancelar_agendamento():
    try:
        agendamento_id = request.form.get("agendamento_id")
        if not agendamento_id:
            flash("ID do agendamento não informado.", "error")
            return redirect(url_for("public.consultar"))

        result = db.session.execute(
            text("SELECT status FROM agendamentos WHERE id = :aid"),
            {"aid": agendamento_id}
        )
        row = result.mappings().fetchone()

        if not row:
            flash("Agendamento não encontrado.", "error")
            return redirect(url_for("public.consultar"))

        if row['status'] != 'AGENDADO':
            flash("Este agendamento já foi cancelado ou concluído.", "warning")
            return redirect(url_for("public.consultar"))

        db.session.execute(
            text("UPDATE agendamentos SET status = 'CANCELADO' WHERE id = :aid"),
            {"aid": agendamento_id}
        )
        db.session.commit()

        flash("Agendamento cancelado com sucesso!", "success")
        return redirect(url_for("public.consultar"))

    except Exception as e:
        db.session.rollback()
        log.exception("Erro ao cancelar agendamento")
        flash("Erro ao cancelar agendamento. Tente novamente.", "error")
        return redirect(url_for("public.consultar"))
