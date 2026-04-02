// ==================== SERVIÇOS - FUNCIONALIDADES COMPLETAS ====================
(function () {
    if (window.performance && window.performance.getEntriesByType) {
        const navList = window.performance.getEntriesByType('navigation');
        if (navList.length > 0 && navList[0].type === 'back_forward') {
            location.reload();
        }
    } else if (window.performance && window.performance.navigation) {
        if (window.performance.navigation.type === 2) {
            location.reload(true);
        }
    }
    window.addEventListener('pageshow', function (event) {
        if (event.persisted) {
            window.location.reload();
        }
    });
})();

let servicoEditandoId = null;
let currentActiveTab = 'services';
let currentServicoTurmas = null;
/** Instâncias Flatpickr (calendário pt-BR, sem input nativo mm/dd). */
let fpTurmaInicio = null;
let fpTurmaFim = null;
let fpAppointmentFilter = null;

/** Locale embutido (não depende de pt.js carregar depois do core). */
const FLATPICKR_PT_BR = {
    weekdays: {
        shorthand: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
        longhand: [
            'Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira',
            'Quinta-feira', 'Sexta-feira', 'Sábado',
        ],
    },
    months: {
        shorthand: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
        longhand: [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
        ],
    },
    firstDayOfWeek: 0,
    rangeSeparator: ' até ',
    time_24hr: true,
};

/** Converte yyyy-mm-dd (ou ISO) para exibição dd/mm/aaaa. */
function formatarDataIsoParaBr(iso) {
    if (!iso) return '';
    const s = String(iso).split('T')[0];
    const partes = s.split('-');
    if (partes.length !== 3) return '';
    const [y, m, d] = partes;
    if (!y || !m || !d) return '';
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
}

/** Converte dd/mm/aaaa digitado para yyyy-mm-dd ou null se inválido. */
function parseDataBrParaIso(texto) {
    const t = String(texto || '').trim();
    const match = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!match) return null;
    const dia = parseInt(match[1], 10);
    const mes = parseInt(match[2], 10);
    const ano = parseInt(match[3], 10);
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
    const dt = new Date(ano, mes - 1, dia);
    if (dt.getFullYear() !== ano || dt.getMonth() !== mes - 1 || dt.getDate() !== dia) return null;
    return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

function formatarDateObjParaBr(d) {
    const dia = String(d.getDate()).padStart(2, '0');
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const ano = d.getFullYear();
    return `${dia}/${mes}/${ano}`;
}

function obterDataIsoParaApi(raw) {
    const t = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    return parseDataBrParaIso(t);
}

/** Turmas: wrap + ISO no input real + exibição d/m/Y (sem locale string "pt" quebrado). */
function setupTurmaDatasCalendario() {
    const wrapIn = document.getElementById('wrap-turma-data-inicio');
    const wrapFim = document.getElementById('wrap-turma-data-fim');
    if (!wrapIn || !wrapFim) return;

    if (typeof flatpickr === 'undefined') {
        console.error('Flatpickr não carregou (ver /static/vendor/flatpickr/ e CSP).');
        return;
    }

    const opts = {
        wrap: true,
        locale: FLATPICKR_PT_BR,
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'd/m/Y',
        allowInput: true,
        disableMobile: true,
    };

    if (fpTurmaInicio) {
        try { fpTurmaInicio.destroy(); } catch (e) { /* ignore */ }
        fpTurmaInicio = null;
    }
    if (fpTurmaFim) {
        try { fpTurmaFim.destroy(); } catch (e) { /* ignore */ }
        fpTurmaFim = null;
    }

    try {
        fpTurmaInicio = flatpickr(wrapIn, opts);
        fpTurmaFim = flatpickr(wrapFim, opts);
    } catch (err) {
        console.error('Flatpickr turmas:', err);
    }
}

/** Filtro Data na aba Agendamentos — substitui input type=date (mm/dd do sistema). */
function setupAppointmentDateFlatpickr() {
    const el = document.getElementById('appointment-date');
    if (!el || typeof flatpickr === 'undefined') return;

    const valInicial = el.value.trim();
    if (fpAppointmentFilter) {
        try { fpAppointmentFilter.destroy(); } catch (e) { /* ignore */ }
        fpAppointmentFilter = null;
    }

    try {
        fpAppointmentFilter = flatpickr(el, {
            locale: FLATPICKR_PT_BR,
            dateFormat: 'Y-m-d',
            altInput: true,
            altFormat: 'd/m/Y',
            allowInput: true,
            disableMobile: true,
            defaultDate: /^\d{4}-\d{2}-\d{2}$/.test(valInicial) ? valInicial : undefined,
        });
    } catch (err) {
        console.error('Flatpickr filtro agendamentos:', err);
    }
}

// Inicializar eventos dos serviços
function initServicos() {
    setupServiceForm();
    setupTabsNavigation();
    setupTurmaDatasCalendario();
    setupAppointmentDateFlatpickr();
    initAdminCalendar();
    setupTurmas();
    setupTurmaModalEvents(); // Adicionado: configurar eventos do modal
    
    const savedTab = sessionStorage.getItem('activeTab');
    if (savedTab) {
        const tabButton = document.querySelector(`[data-tab="${savedTab}"]`);
        if (tabButton) {
            tabButton.click();
        }
    }
}

// Configurar navegação entre abas
function setupTabsNavigation() {
    const tabButtons = document.querySelectorAll('.tab-button');
    
    tabButtons.forEach(button => {
        button.addEventListener('click', function() {
            const targetTab = this.getAttribute('data-tab');
            currentActiveTab = targetTab;
            sessionStorage.setItem('activeTab', targetTab);
            
            tabButtons.forEach(btn => btn.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(content => {
                content.classList.remove('active');
            });
            
            this.classList.add('active');
            document.getElementById(targetTab).classList.add('active');
        });
    });

    const hash = window.location.hash;
    if (hash) {
        const tabName = hash.replace('#', '');
        const tabButton = document.querySelector(`[data-tab="${tabName}"]`);
        if (tabButton) {
            setTimeout(() => {
                tabButton.click();
                document.getElementById(tabName).scrollIntoView({ 
                    behavior: 'smooth',
                    block: 'start'
                });
            }, 100);
        }
    }
}

// Configurar formulário de serviço
function setupServiceForm() {
    const form = document.getElementById('service-form');
    const cancelBtn = document.getElementById('service-cancel-btn');
    
    if (form) {
        form.addEventListener('submit', handleServiceSubmit);
    }
    
    if (cancelBtn) {
        cancelBtn.addEventListener('click', cancelarEdicao);
    }
}

// Event delegation global para todos os botões de serviço
document.addEventListener('click', function(e) {
    // Botão Editar Serviço
    if (e.target.closest('.btn-editar')) {
        const btn = e.target.closest('.btn-editar');
        const servicoId = btn.getAttribute('data-id');
        editarServico(servicoId);
    }
    
    // Botão Desativar/Ativar Serviço
    if (e.target.closest('.btn-toggle')) {
        const btn = e.target.closest('.btn-toggle');
        const servicoId = btn.getAttribute('data-id');
        toggleServicoStatus(servicoId, btn);
    }
    
    // Botão Excluir Serviço
    if (e.target.closest('.btn-excluir-servico')) {
        const btn = e.target.closest('.btn-excluir-servico');
        const servicoId = btn.getAttribute('data-id');
        const servicoNome = btn.getAttribute('data-nome');
        excluirServico(servicoId, servicoNome);
    }
    
    // Botão Ver Turmas
    if (e.target.closest('.btn-ver-turmas')) {
        const btn = e.target.closest('.btn-ver-turmas');
        const servicoId = btn.getAttribute('data-id');
        const servicoNome = btn.getAttribute('data-nome');
        currentServicoTurmas = { id: servicoId, nome: servicoNome };
        abrirModalTurmas(servicoId, servicoNome);
    }
    
    // Botão Excluir Turma
    if (e.target.closest('.btn-excluir-turma')) {
        const btn = e.target.closest('.btn-excluir-turma');
        const turmaId = btn.getAttribute('data-turma-id');
        const turmaNome = btn.getAttribute('data-turma-nome');
        excluirTurma(turmaId, turmaNome);
    }
    
    // Botão Editar Turma
    if (e.target.closest('.btn-editar-turma')) {
        const btn = e.target.closest('.btn-editar-turma');
        const turmaId = btn.getAttribute('data-turma-id');
        const turmaNome = btn.getAttribute('data-turma-nome');
        editarTurma(turmaId, turmaNome);
    }
});

// Manipular envio do formulário (criar/editar)
async function handleServiceSubmit(e) {
    e.preventDefault();
    
    const nome = document.getElementById('service-name').value.trim();
    const descricao = document.getElementById('description').value.trim();
    
    if (!nome) {
        showNotification('Nome do serviço é obrigatório', 'error');
        return;
    }
    
    if (servicoEditandoId) {
        await atualizarServico(servicoEditandoId, nome, descricao);
    } else {
        await criarServico(nome, descricao);
    }
}

// Criar novo serviço
async function criarServico(nome, descricao) {
    try {
        const csrfToken = getCSRFToken();
        const response = await fetch('/api/servicos', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken
            },
            body: JSON.stringify({ nome, descricao })
        });

        const result = await response.json();

        if (result.error) throw new Error(result.error);

        showNotification('Serviço cadastrado com sucesso!', 'success');
        
        // LIMPAR FORMULÁRIO APÓS CADASTRAR
        limparFormularioServico();
        
        // Recarregar os dados sem sair da aba atual
        setTimeout(() => {
            recarregarDadosServicos();
        }, 1500);

    } catch (error) {
        console.error('Erro ao cadastrar serviço:', error);
        showNotification('Erro ao cadastrar serviço: ' + error.message, 'error');
    }
}

// Editar serviço - carregar dados no formulário
async function editarServico(servicoId) {
    try {
        const response = await fetch(`/api/servicos/${servicoId}`);
        const servico = await response.json();

        if (servico.error) throw new Error(servico.error);

        document.getElementById('service-name').value = servico.nome;
        document.getElementById('description').value = servico.descricao || '';
        
        servicoEditandoId = servicoId;
        document.getElementById('service-submit-btn').innerHTML = '<i class="fas fa-save"></i> Atualizar Serviço';
        document.getElementById('service-cancel-btn').classList.add('is-visible');
        
        document.querySelector('.form-section').scrollIntoView({ behavior: 'smooth' });
        
        showNotification(`Editando: ${servico.nome}`, 'info');

    } catch (error) {
        console.error('Erro ao carregar serviço:', error);
        showNotification('Erro ao carregar serviço para edição', 'error');
    }
}

// Atualizar serviço
async function atualizarServico(servicoId, nome, descricao) {
    try {
        const csrfToken = getCSRFToken();
        const response = await fetch(`/api/servicos/${servicoId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken
            },
            body: JSON.stringify({ nome, descricao })
        });

        const result = await response.json();

        if (result.error) throw new Error(result.error);

        showNotification('Serviço atualizado com sucesso!', 'success');
        
        // LIMPAR FORMULÁRIO APÓS ATUALIZAR
        limparFormularioServico();
        
        // Recarregar os dados sem sair da aba atual
        setTimeout(() => {
            recarregarDadosServicos();
        }, 1500);

    } catch (error) {
        console.error('Erro ao atualizar serviço:', error);
        showNotification('Erro ao atualizar serviço: ' + error.message, 'error');
    }
}

// Cancelar edição
function cancelarEdicao() {
    servicoEditandoId = null;
    limparFormularioServico();
    document.getElementById('service-submit-btn').innerHTML = '<i class="fas fa-save"></i> Cadastrar Serviço';
    document.getElementById('service-cancel-btn').classList.remove('is-visible');
    showNotification('Edição cancelada', 'info');
}

// Limpar formulário
function limparFormularioServico() {
    document.getElementById('service-name').value = '';
    document.getElementById('description').value = '';
}

// Ativar/Desativar serviço
async function toggleServicoStatus(servicoId, botao) {
    const servicoNome = botao.closest('tr').querySelector('td:first-child').textContent;
    const estaAtivo = botao.innerHTML.includes('Desativar');
    const acao = estaAtivo ? 'desativar' : 'ativar';
    
    if (!confirm(`Tem certeza que deseja ${acao} o serviço "${servicoNome}"?`)) {
        return;
    }

    try {
        const csrfToken = getCSRFToken();
        const response = await fetch(`/api/servicos/${servicoId}/status`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken
            },
            body: JSON.stringify({ status: estaAtivo ? 'inativo' : 'ativo' })
        });

        const result = await response.json();

        if (result.error) throw new Error(result.error);

        showNotification(`Serviço ${acao}do com sucesso!`, 'success');
        setTimeout(() => {
            recarregarDadosServicos();
        }, 1500);

    } catch (error) {
        console.error(`Erro ao ${acao} serviço:`, error);
        showNotification(`Erro ao ${acao} serviço: ` + error.message, 'error');
    }
}

// Excluir serviço e todas as turmas e agendamentos vinculados
async function excluirServico(servicoId, servicoNome) {
    if (!confirm(`🚨 ATENÇÃO: TEM CERTEZA QUE DESEJA EXCLUIR O SERVIÇO "${servicoNome}"?\n\n⚠️  ESTA AÇÃO EXCLUIRÁ PERMANENTEMENTE:\n• Todas as turmas vinculadas a este serviço\n• Todos os agendamentos dessas turmas\n• Todas as informações relacionadas\n\n❌ ESTA AÇÃO NÃO PODE SER DESFEITA!`)) {
        return;
    }

    try {
        const csrfToken = getCSRFToken();
        const response = await fetch(`/api/servicos/${servicoId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken
            }
        });

        const result = await response.json();

        if (result.error) {
            throw new Error(result.error);
        }

        showNotification(result.mensagem, 'success');
        
        setTimeout(() => {
            recarregarDadosServicos();
        }, 1500);

    } catch (error) {
        console.error('Erro ao excluir serviço:', error);
        showNotification('Erro ao excluir serviço: ' + error.message, 'error');
    }
}

// ==================== FUNÇÃO PARA RECARREGAR DADOS ====================

async function recarregarDadosServicos() {
    try {
        const response = await fetch('/api/servicos');
        const servicos = await response.json();
        
        if (servicos.erro) throw new Error(servicos.erro);
        
        const tbody = document.getElementById('services-table-body');
        tbody.innerHTML = servicos.map(servico => `
            <tr data-servico-id="${servico.id}">
                <td>${servico.nome}</td>
                <td>${servico.descricao || 'Sem descrição'}</td>
                <td>
                    <button class="btn btn-info btn-sm btn-ver-turmas" data-id="${servico.id}" data-nome="${servico.nome}">
                        <i class="fas fa-eye"></i> Ver Turmas
                    </button>
                </td>
                <td>
                    <span class="status ${servico.ativo ? 'status-active' : 'status-inactive'}" id="status-${servico.id}">
                        ${servico.ativo ? 'Ativo' : 'Inativo'}
                    </span>
                </td>
                <td>
                    <div class="admin-actions">
                        <button class="btn btn-outline btn-editar" data-id="${servico.id}">
                            <i class="fas fa-edit"></i> Editar
                        </button>
                        <button class="btn ${servico.ativo ? 'btn-warning' : 'btn-success'} btn-toggle" data-id="${servico.id}">
                            <i class="fas fa-${servico.ativo ? 'pause' : 'play'}"></i> 
                            ${servico.ativo ? 'Desativar' : 'Ativar'}
                        </button>
                        <button class="btn btn-danger btn-excluir-servico" data-id="${servico.id}" data-nome="${servico.nome}">
                            <i class="fas fa-trash"></i> Excluir
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
        
        if (servicoEditandoId) {
            cancelarEdicao();
        }
        
        if (currentServicoTurmas) {
            abrirModalTurmas(currentServicoTurmas.id, currentServicoTurmas.nome);
        }
        
    } catch (error) {
        console.error('Erro ao recarregar dados:', error);
        showNotification('Erro ao atualizar dados: ' + error.message, 'error');
    }
}

// ==================== TURMAS - FUNCIONALIDADES ====================

function setupTurmas() {
    setupTurmaForm();
}

function setupTurmaForm() {
    const turmaForm = document.getElementById('turma-form');
    const voltarServicos = document.getElementById('voltar-servicos');

    if (turmaForm) {
        turmaForm.addEventListener('submit', handleTurmaSubmit);
    }
    
    if (voltarServicos) {
        voltarServicos.addEventListener('click', function() {
            document.getElementById('turma-form-section').style.display = 'none';
            document.querySelector('.form-section').style.display = 'block';
            currentServicoTurmas = null;
            resetarFormularioTurma();
        });
    }
}

// Configurar eventos do modal de turmas
function setupTurmaModalEvents() {
    const modal = document.getElementById('turmas-modal');
    if (!modal) return;
    
    // Botão Nova Turma
    const btnNovaTurma = document.getElementById('btn-nova-turma');
    if (btnNovaTurma) {
        btnNovaTurma.addEventListener('click', function() {
            console.log('Botão Nova Turma clicado');
            const servicoId = document.getElementById('modal-servico-nome').getAttribute('data-servico-id');
            const servicoNome = document.getElementById('modal-servico-nome').textContent;
            
            if (!servicoId || !servicoNome) {
                showNotification('Erro: Não foi possível identificar o serviço', 'error');
                return;
            }
            
            currentServicoTurmas = { id: servicoId, nome: servicoNome };
            abrirFormularioTurma(servicoId, servicoNome);
        });
    }
    
    // Botões de fechar modal
    const closeBtns = modal.querySelectorAll('.modal-close, .modal-close-btn');
    closeBtns.forEach(btn => {
        btn.addEventListener('click', function() {
            modal.style.display = 'none';
        });
    });
    
    // Fechar modal ao clicar fora
    window.addEventListener('click', function(e) {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });
}

async function abrirModalTurmas(servicoId, servicoNome) {
    console.log(`📋 Abrindo modal de turmas para: ${servicoNome} (ID: ${servicoId})`);
    
    const modal = document.getElementById('turmas-modal');
    const servicoNomeElement = document.getElementById('modal-servico-nome');
    const turmasList = document.getElementById('turmas-list');
    
    // Validar dados de entrada
    if (!servicoId || !servicoNome) {
        showNotification('Erro: Serviço não especificado', 'error');
        return;
    }
    
    servicoNomeElement.textContent = servicoNome;
    servicoNomeElement.setAttribute('data-servico-id', servicoId);
    
    // Atualizar estado global
    currentServicoTurmas = { 
        id: servicoId, 
        nome: servicoNome 
    };
    
    // Mostrar loading
    turmasList.innerHTML = `
        <div class="loading-turmas">
            <i class="fas fa-spinner fa-spin"></i> Carregando turmas...
        </div>
    `;
    
    modal.style.display = 'block';
    
    try {
        // Adicionar timestamp para evitar cache
        const timestamp = new Date().getTime();
        const url = `/api/servicos/${servicoId}/turmas?_=${timestamp}`;
        
        console.log(`🔗 Buscando turmas em: ${url}`);
        
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Cache-Control': 'no-cache, no-store, must-revalidate',
                'Pragma': 'no-cache'
            },
            credentials: 'same-origin'
        });
        
        console.log('📥 Status da resposta:', response.status);
        
        if (!response.ok) {
            throw new Error(`Erro HTTP: ${response.status} - ${response.statusText}`);
        }
        
        const turmas = await response.json();
        console.log(`✅ ${turmas.length} turma(s) recebida(s)`);
        
        if (turmas.erro) {
            throw new Error(turmas.erro);
        }
        
        if (!turmas || turmas.length === 0) {
            turmasList.innerHTML = `
                <div class="no-turmas">
                    <i class="fas fa-users-slash"></i>
                    <p>Nenhuma turma cadastrada para este serviço</p>
                    <p><small>Clique em "Nova Turma" para adicionar</small></p>
                </div>
            `;
        } else {
            // Ordenar turmas por status (ativas primeiro) e data
            turmas.sort((a, b) => {
                if (a.ativa !== b.ativa) return b.ativa - a.ativa;
                return new Date(b.data_inicio) - new Date(a.data_inicio);
            });
            
            turmasList.innerHTML = turmas.map(turma => `
                <div class="turma-item ${turma.ativa ? '' : 'turma-inactive'}" data-turma-id="${turma.id}">
                    <div class="turma-info">
                        <h4>${turma.nome}</h4>
                        <p><strong>Turno:</strong> ${formatTurno(turma)}</p>
                        <p><strong>Período:</strong> ${turma.data_inicio_formatada} à ${turma.data_fim_formatada}</p>
                        <p><strong>Vagas por dia:</strong> ${turma.vagas_dia}</p>
                        <p><strong>Serviço:</strong> ${turma.servico_nome || 'N/A'}</p>
                    </div>
                    <div class="turma-actions">
                        <span class="status ${turma.ativa ? 'status-active' : 'status-inactive'}">
                            ${turma.ativa ? 'Ativa' : 'Inativa'}
                        </span>
                        <div class="action-buttons">
                            <button class="btn btn-info btn-sm btn-editar-turma" 
                                    data-turma-id="${turma.id}" 
                                    data-turma-nome="${turma.nome}"
                                    title="Editar turma">
                                <i class="fas fa-edit"></i> Editar
                            </button>
                            <button class="btn btn-danger btn-sm btn-excluir-turma" 
                                    data-turma-id="${turma.id}" 
                                    data-turma-nome="${turma.nome}"
                                    title="Excluir turma">
                                <i class="fas fa-trash"></i> Excluir
                            </button>
                        </div>
                    </div>
                </div>
            `).join('');
        }
        
    } catch (error) {
        console.error('❌ Erro ao carregar turmas:', error);
        turmasList.innerHTML = `
            <div class="error-turmas">
                <i class="fas fa-exclamation-triangle"></i>
                <p>Erro ao carregar turmas</p>
                <p><small>${error.message}</small></p>
                <button class="btn btn-sm btn-outline" onclick="abrirModalTurmas(${servicoId}, '${servicoNome}')">
                    <i class="fas fa-redo"></i> Tentar novamente
                </button>
            </div>
        `;
    }
}

async function handleTurmaSubmit(e) {
    e.preventDefault();
    console.log('📝 Submetendo formulário de turma...');
    
    const turmaId = document.getElementById('turma-id').value;
    const servicoId = document.getElementById('servico-selecionado-id').value;
    const nome = document.getElementById('turma-nome').value.trim();
    const turno = document.getElementById('turma-turno').value;
    const rawIn = document.getElementById('turma-data-inicio').value;
    const rawFim = document.getElementById('turma-data-fim').value;
    const vagasDia = document.getElementById('turma-vagas').value;
    const dataInicio = obterDataIsoParaApi(rawIn);
    const dataFim = obterDataIsoParaApi(rawFim);
    
    // Validações
    if (!nome || !turno || !String(rawIn).trim() || !String(rawFim).trim() || !vagasDia) {
        showNotification('Preencha todos os campos obrigatórios', 'error');
        return;
    }
    if (!dataInicio || !dataFim) {
        showNotification('Datas inválidas. Use dd/mm/aaaa ou o calendário.', 'error');
        return;
    }
    
    if (new Date(dataFim + 'T12:00:00') <= new Date(dataInicio + 'T12:00:00')) {
        showNotification('A data de término deve ser posterior à data de início', 'error');
        return;
    }
    
    if (vagasDia < 1 || vagasDia > 50) {
        showNotification('O número de vagas deve ser entre 1 e 50', 'error');
        return;
    }
    
    // Desabilitar botão
    const submitBtn = document.getElementById('turma-submit-btn');
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    submitBtn.disabled = true;
    
    try {
        const csrfToken = getCSRFToken();
        const dadosTurma = {
            nome: nome,
            servico_id: parseInt(servicoId),
            turno: turno.toUpperCase(),
            data_inicio: dataInicio,
            data_fim: dataFim,
            vagas_dia: parseInt(vagasDia)
        };
        
        console.log('📤 Enviando dados da turma:', dadosTurma);
        
        let response;
        let endpoint;
        let mensagemSucesso;
        
        if (turmaId) {
            // Modo edição
            endpoint = `/api/turmas/${turmaId}`;
            response = await fetch(endpoint, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrfToken
                },
                body: JSON.stringify(dadosTurma)
            });
            mensagemSucesso = 'Turma atualizada com sucesso!';
        } else {
            // Modo criação
            endpoint = '/api/turmas';
            response = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrfToken
                },
                body: JSON.stringify(dadosTurma)
            });
            mensagemSucesso = 'Turma cadastrada com sucesso!';
        }
        
        console.log('📥 Resposta do servidor:', response.status);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.erro || `Erro HTTP: ${response.status}`);
        }
        
        const result = await response.json();
        console.log('✅ Resultado:', result);
        
        if (result.error) {
            throw new Error(result.error);
        }
        
        // Mensagem de sucesso
        showNotification(mensagemSucesso, 'success');
        
        // Fechar formulário e voltar para lista
        document.getElementById('turma-form-section').style.display = 'none';
        document.querySelector('.form-section').style.display = 'block';
        resetarFormularioTurma();
        
        // OBTER DADOS DO SERVIÇO ATUAL DE FORMA SEGURA
        const servicoIdParaRecarregar = servicoId || 
            (currentServicoTurmas ? currentServicoTurmas.id : null);
        
        const servicoNomeParaRecarregar = document.getElementById('servico-selecionado-nome')?.textContent ||
            (currentServicoTurmas ? currentServicoTurmas.nome : 'Serviço');
        
        console.log(`🔄 Recarregando turmas para serviço: ${servicoNomeParaRecarregar} (ID: ${servicoIdParaRecarregar})`);
        
        if (servicoIdParaRecarregar && servicoNomeParaRecarregar) {
            // Atualizar estado
            currentServicoTurmas = { 
                id: servicoIdParaRecarregar, 
                nome: servicoNomeParaRecarregar 
            };
            
            // Esperar 500ms para garantir persistência no banco
            setTimeout(() => {
                // Se o modal estiver aberto, recarregar suas turmas
                const modal = document.getElementById('turmas-modal');
                if (modal && modal.style.display === 'block') {
                    abrirModalTurmas(currentServicoTurmas.id, currentServicoTurmas.nome);
                }
                
                // Também recarregar a tabela de serviços (para atualizar contador)
                recarregarDadosServicos();
            }, 500);
        }
        
    } catch (error) {
        console.error('❌ Erro ao salvar turma:', error);
        showNotification('Erro ao salvar turma: ' + error.message, 'error');
        
        // Restaurar botão
        submitBtn.innerHTML = originalText;
        submitBtn.disabled = false;
    }
}

function resetarFormularioTurma() {
    document.getElementById('turma-id').value = '';
    document.getElementById('turma-nome').value = '';
    document.getElementById('turma-turno').value = '';
    if (fpTurmaInicio) {
        try { fpTurmaInicio.clear(); } catch (e) { /* ignore */ }
    }
    if (fpTurmaFim) {
        try { fpTurmaFim.clear(); } catch (e) { /* ignore */ }
    }
    document.getElementById('turma-data-inicio').value = '';
    document.getElementById('turma-data-fim').value = '';
    document.getElementById('turma-vagas').value = '1';
    
    const turmaFormSection = document.getElementById('turma-form-section');
    const titulo = turmaFormSection.querySelector('h3');
    titulo.innerHTML = `<i class="fas fa-users"></i> Cadastrar Turmas para <span id="servico-selecionado-nome"></span>`;
    
    const submitBtn = document.getElementById('turma-submit-btn');
    submitBtn.innerHTML = '<i class="fas fa-save"></i> Cadastrar Turma';
    submitBtn.disabled = false;
}

function abrirFormularioTurma(servicoId, servicoNome) {
    console.log(`📝 Abrindo formulário para nova turma (Serviço: ${servicoNome})`);
    
    // Fechar modal se estiver aberto
    const modal = document.getElementById('turmas-modal');
    if (modal) {
        modal.style.display = 'none';
    }
    
    const turmaFormSection = document.getElementById('turma-form-section');
    const servicoSelecionadoNome = document.getElementById('servico-selecionado-nome');
    const servicoSelecionadoId = document.getElementById('servico-selecionado-id');
    
    // Validar dados
    if (!servicoId || !servicoNome) {
        showNotification('Erro: Serviço não especificado', 'error');
        return;
    }
    
    servicoSelecionadoNome.textContent = servicoNome;
    servicoSelecionadoId.value = servicoId;
    
    // Atualizar estado global
    currentServicoTurmas = { 
        id: servicoId, 
        nome: servicoNome 
    };
    console.log(`📌 Estado atualizado: Serviço ${servicoNome} (ID: ${servicoId})`);
    
    // Resetar formulário para modo criação
    resetarFormularioTurma();
    
    // Definir datas padrão (hoje e 30 dias à frente)
    const hoje = new Date();
    const trintaDias = new Date(hoje);
    trintaDias.setDate(hoje.getDate() + 30);
    
    if (fpTurmaInicio) fpTurmaInicio.setDate(hoje, false);
    if (fpTurmaFim) fpTurmaFim.setDate(trintaDias, false);
    if (!fpTurmaInicio) document.getElementById('turma-data-inicio').value = formatarDateObjParaBr(hoje);
    if (!fpTurmaFim) document.getElementById('turma-data-fim').value = formatarDateObjParaBr(trintaDias);
    document.getElementById('turma-vagas').value = 1;
    
    // Mostrar formulário
    document.querySelector('.form-section').style.display = 'none';
    turmaFormSection.style.display = 'block';
    
    // Rolar para o formulário
    setTimeout(() => {
        turmaFormSection.scrollIntoView({ 
            behavior: 'smooth',
            block: 'start' 
        });
    }, 100);
}

async function editarTurma(turmaId, turmaNome) {
    try {
        console.log(`✏️ Editando turma: ${turmaNome} (ID: ${turmaId})`);
        
        // Buscar dados da turma
        const response = await fetch(`/api/turmas/${turmaId}`);
        const turma = await response.json();
        
        if (turma.erro) {
            throw new Error(turma.erro);
        }
        
        // Fechar modal de turmas
        document.getElementById('turmas-modal').style.display = 'none';
        
        // Abrir formulário de turma em modo edição
        await abrirFormularioTurmaEdicao(turma);
        
    } catch (error) {
        console.error('❌ Erro ao carregar turma para edição:', error);
        showNotification('Erro ao carregar turma para edição: ' + error.message, 'error');
    }
}

async function abrirFormularioTurmaEdicao(turma) {
    console.log(`📝 Abrindo formulário em modo edição para turma: ${turma.nome}`);
    
    const turmaFormSection = document.getElementById('turma-form-section');
    const servicoSelecionadoNome = document.getElementById('servico-selecionado-nome');
    const servicoSelecionadoId = document.getElementById('servico-selecionado-id');
    
    try {
        // Buscar nome do serviço
        const response = await fetch(`/api/servicos/${turma.servico_id}`);
        const servico = await response.json();
        
        if (servico.erro) {
            throw new Error(servico.erro);
        }
        
        servicoSelecionadoNome.textContent = servico.nome;
        servicoSelecionadoId.value = turma.servico_id;
        
        // Preencher formulário com dados da turma
        document.getElementById('turma-id').value = turma.id;
        document.getElementById('turma-nome').value = turma.nome;
        document.getElementById('turma-turno').value = turma.turno;
        const isoIni = String(turma.data_inicio || '').split('T')[0];
        const isoFim = String(turma.data_fim || '').split('T')[0];
        if (fpTurmaInicio && /^\d{4}-\d{2}-\d{2}$/.test(isoIni)) {
            fpTurmaInicio.setDate(isoIni, false);
        } else {
            document.getElementById('turma-data-inicio').value = formatarDataIsoParaBr(isoIni);
        }
        if (fpTurmaFim && /^\d{4}-\d{2}-\d{2}$/.test(isoFim)) {
            fpTurmaFim.setDate(isoFim, false);
        } else {
            document.getElementById('turma-data-fim').value = formatarDataIsoParaBr(isoFim);
        }
        document.getElementById('turma-vagas').value = turma.vagas_dia;
        
        // Alterar título e botão para modo edição
        const titulo = turmaFormSection.querySelector('h3');
        titulo.innerHTML = `<i class="fas fa-edit"></i> Editando Turma: ${turma.nome}`;
        
        const submitBtn = document.getElementById('turma-submit-btn');
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Atualizar Turma';
        
        // Atualiza o estado global para lembrar qual serviço estamos editando
        currentServicoTurmas = { 
            id: turma.servico_id, 
            nome: servico.nome 
        };
        console.log(`📌 Estado atualizado: Serviço ${currentServicoTurmas.nome} (ID: ${currentServicoTurmas.id})`);
        
        // Mostrar formulário
        document.querySelector('.form-section').style.display = 'none';
        turmaFormSection.style.display = 'block';
        
        // Rolar para o formulário
        turmaFormSection.scrollIntoView({ behavior: 'smooth' });
        
        showNotification(`Editando turma: ${turma.nome}`, 'info');
        
    } catch (error) {
        console.error('❌ Erro ao carregar serviço:', error);
        showNotification('Erro ao carregar dados do serviço: ' + error.message, 'error');
        
        // Em caso de erro, voltar para o modal de turmas (se houver serviço atual)
        setTimeout(() => {
            if (currentServicoTurmas) {
                abrirModalTurmas(currentServicoTurmas.id, currentServicoTurmas.nome);
            }
        }, 2000);
    }
}

async function excluirTurma(turmaId, turmaNome) {
    if (!confirm(`Tem certeza que deseja excluir a turma "${turmaNome}"?\n\n⚠️ ATENÇÃO: Todos os agendamentos vinculados a esta turma também serão excluídos permanentemente!\n\nEsta ação não pode ser desfeita!`)) {
        return;
    }

    try {
        const csrfToken = getCSRFToken();
        const response = await fetch(`/api/turmas/${turmaId}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrfToken
            }
        });

        const result = await response.json();

        if (result.error) {
            throw new Error(result.error);
        }

        showNotification(result.mensagem, 'success');
        
        // Recarregar o modal para atualizar a lista
        const servicoId = document.getElementById('modal-servico-nome').getAttribute('data-servico-id');
        const servicoNome = document.getElementById('modal-servico-nome').textContent;
        
        setTimeout(() => {
            abrirModalTurmas(servicoId, servicoNome);
        }, 800);

    } catch (error) {
        console.error('❌ Erro ao excluir turma:', error);
        showNotification('Erro ao excluir turma: ' + error.message, 'error');
    }
}

function formatTurno(turma) {
    const turnos = {
        'MANHA': 'Manhã (08:00)',
        'TARDE': 'Tarde (14:00)', 
        'NOITE': 'Noite (19:00)'
    };
    return turnos[turma.turno] || turma.turno;
}

// ==================== CALENDÁRIO ADMIN COM DADOS REAIS ====================

function initAdminCalendar() {
    const adminCalendarGrid = document.getElementById('adminCalendarGrid');
    if (!adminCalendarGrid) return;

    const adminPrevBtn = document.getElementById('adminPrevMonth');
    const adminNextBtn = document.getElementById('adminNextMonth');
    const adminMonthYear = document.getElementById('adminMonthYear');

    let currentYear = new Date().getFullYear();
    let currentMonth = new Date().getMonth();
    let agendamentosData = {};

    // Função para buscar agendamentos do mês
    async function fetchAgendamentosMes(year, month) {
        try {
            const response = await fetch(`/api/agendamentos/calendario/${year}/${month + 1}`);
            const data = await response.json();
            
            if (data.erro) {
                console.error('Erro ao buscar agendamentos:', data.erro);
                return {};
            }
            
            return data.agendamentos || {};
        } catch (error) {
            console.error('Erro ao buscar agendamentos:', error);
            return {};
        }
    }

    async function renderAdminCalendar() {
        adminCalendarGrid.innerHTML = '';
        
        // Buscar agendamentos do mês atual
        agendamentosData = await fetchAgendamentosMes(currentYear, currentMonth);
        
        // Adicionar cabeçalho dos dias da semana
        const daysOfWeek = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];
        daysOfWeek.forEach(day => {
            const dayHeader = document.createElement('div');
            dayHeader.className = 'calendar-day-header';
            dayHeader.textContent = day;
            adminCalendarGrid.appendChild(dayHeader);
        });
        
        // Atualizar título do mês/ano
        const monthNames = [
            'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
            'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
        ];
        adminMonthYear.textContent = `${monthNames[currentMonth]} ${currentYear}`.toUpperCase();
        
        // Primeiro dia do mês
        const firstDay = new Date(currentYear, currentMonth, 1);
        // Último dia do mês
        const lastDay = new Date(currentYear, currentMonth + 1, 0);
        
        // Dia da semana do primeiro dia (0 = Domingo, 1 = Segunda, etc.)
        const firstDayOfWeek = firstDay.getDay();
        
        // Número de dias no mês
        const daysInMonth = lastDay.getDate();
        
        // Data atual para comparação
        const today = new Date();
        const currentDay = today.getDate();
        const currentMonthToday = today.getMonth();
        const currentYearToday = today.getFullYear();
        
        // Renderizar dias vazios antes do primeiro dia do mês
        for (let i = 0; i < firstDayOfWeek; i++) {
            const emptyDay = document.createElement('div');
            emptyDay.className = 'calendar-day-admin other-month';
            emptyDay.innerHTML = `<div class="day-number"></div>`;
            adminCalendarGrid.appendChild(emptyDay);
        }
        
        // Renderizar dias do mês
        for (let day = 1; day <= daysInMonth; day++) {
            const dayElement = document.createElement('div');
            dayElement.className = 'calendar-day-admin';
            
            // Verificar se é hoje
            if (day === currentDay && currentMonth === currentMonthToday && currentYear === currentYearToday) {
                dayElement.classList.add('today');
            }
            
            // Verificar se há agendamentos neste dia
            const agendamentosNoDia = agendamentosData[day] || 0;
            
            if (agendamentosNoDia > 0) {
                dayElement.classList.add('has-appointments');
                dayElement.innerHTML = `
                    <div class="day-number">${day}</div>
                    <div class="appointment-count">${agendamentosNoDia}</div>
                `;
            } else {
                dayElement.innerHTML = `
                    <div class="day-number">${day}</div>
                `;
            }
            
            // Adicionar tooltip com informação de agendamentos
            if (agendamentosNoDia > 0) {
                dayElement.title = `${agendamentosNoDia} agendamento(s) neste dia`;
            }
            
            // Adicionar evento de clique
            dayElement.addEventListener('click', function() {
                // Remover seleção de outros dias
                document.querySelectorAll('.calendar-day-admin.selected').forEach(dayEl => {
                    dayEl.classList.remove('selected');
                });
                
                // Selecionar este dia
                this.classList.add('selected');
                
                // Criar a data corretamente (mês começa em 0 no JavaScript)
                const selectedDate = new Date(currentYear, currentMonth, day);
                
                // Formatar data selecionada para exibição
                const selectedDateFormatted = selectedDate.toLocaleDateString('pt-BR');
                
                // Formatar para ISO (YYYY-MM-DD) para o filtro
                const year = selectedDate.getFullYear();
                const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
                const dayFormatted = String(selectedDate.getDate()).padStart(2, '0');
                const selectedDateISO = `${year}-${month}-${dayFormatted}`;
                
                let message = `Data selecionada: ${selectedDateFormatted}`;
                if (agendamentosNoDia > 0) {
                    message += ` - ${agendamentosNoDia} agendamento(s)`;
                } else {
                    message += ` - Nenhum agendamento`;
                }
                message += ` - Filtrando...`;
                
                showNotification(message, 'info');
                
                // Redirecionar para a aba de agendamentos com filtro de data
                setTimeout(() => {
                    // Ativar aba de agendamentos
                    const appointmentsTab = document.querySelector('[data-tab="appointments"]');
                    if (appointmentsTab) {
                        appointmentsTab.click();
                    }
                    
                    // Preencher o filtro de data
                    if (fpAppointmentFilter) {
                        fpAppointmentFilter.setDate(selectedDateISO, false);
                    } else {
                        const dateInput = document.getElementById('appointment-date');
                        if (dateInput) {
                            dateInput.value = selectedDateISO;
                        }
                    }
                    
                    // Submeter o formulário
                    const filterForm = document.getElementById('filter-form');
                    if (filterForm) {
                        filterForm.submit();
                    }
                }, 1000);
            });
            
            adminCalendarGrid.appendChild(dayElement);
        }
        
        // Calcular quantos dias faltam para completar a grade (6 semanas = 42 células)
        const totalCells = 42; // 6 semanas * 7 dias
        const filledCells = firstDayOfWeek + daysInMonth;
        const remainingCells = totalCells - filledCells;
        
        // Renderizar dias vazios após o último dia do mês
        for (let i = 0; i < remainingCells; i++) {
            const emptyDay = document.createElement('div');
            emptyDay.className = 'calendar-day-admin other-month';
            emptyDay.innerHTML = `<div class="day-number"></div>`;
            adminCalendarGrid.appendChild(emptyDay);
        }
    }

    if (adminPrevBtn) {
        adminPrevBtn.addEventListener('click', () => {
            currentMonth--;
            if (currentMonth < 0) {
                currentMonth = 11;
                currentYear--;
            }
            renderAdminCalendar();
        });
    }

    if (adminNextBtn) {
        adminNextBtn.addEventListener('click', () => {
            currentMonth++;
            if (currentMonth > 11) {
                currentMonth = 0;
                currentYear++;
            }
            renderAdminCalendar();
        });
    }

    renderAdminCalendar();
}

// ==================== NOTIFICAÇÕES ====================

function showNotification(message, type = 'info') {
    // Criar notificação
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <i class="fas fa-${getNotificationIcon(type)}"></i>
        ${message}
    `;
    
    // Adicionar estilos se não existirem
    if (!document.querySelector('.notifications-container')) {
        criarContainerNotificacoes();
    }
    
    const container = document.querySelector('.notifications-container');
    container.appendChild(notification);
    
    // Remover após 5 segundos
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease-in';
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }, 5000);
}

function getNotificationIcon(type) {
    const icons = {
        success: 'check-circle',
        error: 'exclamation-circle',
        warning: 'exclamation-triangle',
        info: 'info-circle'
    };
    return icons[type] || 'info-circle';
}

function criarContainerNotificacoes() {
    const container = document.createElement('div');
    container.className = 'notifications-container';
    document.body.appendChild(container);
}

// Função para obter token CSRF dos cookies
function getCSRFToken() {
    const name = 'csrf_token=';
    const decodedCookie = decodeURIComponent(document.cookie);
    const ca = decodedCookie.split(';');
    for (let i = 0; i < ca.length; i++) {
        let c = ca[i];
        while (c.charAt(0) === ' ') {
            c = c.substring(1);
        }
        if (c.indexOf(name) === 0) {
            return c.substring(name.length, c.length);
        }
    }
    return '';
}

// ==================== INICIALIZAÇÃO ====================

document.addEventListener('DOMContentLoaded', function() {
    console.log('🚀 Painel Administrativo inicializado');
    initServicos();
});