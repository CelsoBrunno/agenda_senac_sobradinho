// static/agendar.js
document.addEventListener('DOMContentLoaded', () => {
    initializeCustomDropdowns();
    setupNameInputAutocomplete();
    renderCalendarInit();
    setupCalendarNavigation();
    setupPhoneMask();
    setupFormValidationAndSubmit();
    setupServiceAndHourListeners();
});

// Variáveis globais para controle de datas
let selectedDate = null;
let today = new Date();
today.setHours(0, 0, 0, 0);
let currentMonth = today.getMonth();
let currentYear = today.getFullYear();
let maxAvailableDate = null;
let minAvailableDate = null;
let currentService = null;
let currentHour = null;
let currentTurmaId = null;
let vagasInfo = null;

/* --------------------------
   Dropdowns customizados
-------------------------- */
function initializeCustomDropdowns() {
    const customSelects = document.querySelectorAll('.custom-select');
    customSelects.forEach(customSelect => {
        const selectElement = customSelect.querySelector('select');
        const selectedDiv = customSelect.querySelector('.select-selected');
        const itemsDiv = customSelect.querySelector('.select-items');
        if (!selectElement || !selectedDiv || !itemsDiv) return;

        if (itemsDiv.children.length === 0) {
            Array.from(selectElement.options).forEach(option => {
                if (option.value === "" && option.disabled) return;
                const div = document.createElement('div');
                div.setAttribute('data-value', option.value);
                div.textContent = option.text;
                itemsDiv.appendChild(div);
            });
        }

        const updateSelectedText = (value, text) => {
            selectedDiv.innerHTML = text;
            selectElement.value = value;
            if (value === "" || selectElement.options[selectElement.selectedIndex]?.disabled) {
                selectedDiv.classList.remove('filled');
            } else {
                selectedDiv.classList.add('filled');
            }
            itemsDiv.querySelectorAll('div').forEach(item => {
                item.classList.toggle('same-as-selected', item.getAttribute('data-value') === value);
            });
        };

        updateSelectedText(selectElement.value, selectedDiv.innerHTML);

        selectedDiv.addEventListener('click', e => {
            e.stopPropagation();
            closeAllSelects(selectedDiv);
            itemsDiv.classList.toggle('select-hide');
            selectedDiv.classList.toggle('select-arrow-active');
        });

        itemsDiv.addEventListener('click', e => {
            if (e.target.tagName === 'DIV') {
                const value = e.target.getAttribute('data-value');
                const text = e.target.textContent;
                updateSelectedText(value, text);
                selectElement.dispatchEvent(new Event('change', { bubbles: true }));
                itemsDiv.classList.add('select-hide');
                selectedDiv.classList.remove('select-arrow-active');
            }
        });
    });

    function closeAllSelects(elmnt) {
        document.querySelectorAll('.select-items').forEach(item => {
            if (item.previousElementSibling !== elmnt) {
                item.classList.add('select-hide');
                if (item.previousElementSibling) item.previousElementSibling.classList.remove('select-arrow-active');
            }
        });
    }
    document.addEventListener('click', () => closeAllSelects(null));
}

/* --------------------------
   Autocomplete simples
-------------------------- */
function setupNameInputAutocomplete() {
    const nameInput = document.getElementById('fullName');
    if (!nameInput) return;
    const suggestions = ["Vinicius Aquino"];

    nameInput.addEventListener('input', () => {
        const typedValue = nameInput.value.toLowerCase();
        const container = nameInput.closest('.form-group') || nameInput.parentElement;
        if (!container) return;

        let autocompleteDiv = container.querySelector('.autocomplete-suggestions');
        if (!autocompleteDiv) {
            autocompleteDiv = document.createElement('div');
            autocompleteDiv.classList.add('autocomplete-suggestions');
            container.appendChild(autocompleteDiv);
            container.style.position = 'relative';
        }

        autocompleteDiv.innerHTML = '';
        autocompleteDiv.style.display = 'none';

        if (typedValue.length > 0) {
            suggestions.forEach(s => {
                if (s.toLowerCase().includes(typedValue)) {
                    const div = document.createElement('div');
                    div.textContent = s;
                    div.addEventListener('click', () => { nameInput.value = s; autocompleteDiv.style.display = 'none'; });
                    autocompleteDiv.appendChild(div);
                    autocompleteDiv.style.display = 'block';
                }
            });
        }
    });

    document.addEventListener('click', e => {
        const auto = document.querySelector('.autocomplete-suggestions');
        if (auto && !auto.contains(e.target) && e.target !== nameInput) auto.style.display = 'none';
    });
}

/* --------------------------
   Monitorar mudanças no serviço e horário
-------------------------- */
function setupServiceAndHourListeners() {
    const serviceSelect = document.getElementById('desiredService');
    const hourSelect = document.getElementById('hour');
    
    if (serviceSelect && hourSelect) {
        serviceSelect.addEventListener('change', updateAvailableDates);
        hourSelect.addEventListener('change', updateAvailableDates);
    }
}

/* --------------------------
   Buscar informações da turma
-------------------------- */
/* --------------------------
   Buscar informações da turma
-------------------------- */
async function updateTurmaInfo() {
    const serviceSelect = document.getElementById('desiredService');
    const hourSelect = document.getElementById('hour');
    
    if (!serviceSelect || !hourSelect) return;
    
    const servicoId = serviceSelect.value;
    const horario = hourSelect.value;
    
    if (!servicoId || !horario) {
        currentTurmaId = null;
        hideVagasContainer();
        return;
    }
    
    // Mapear horário para turno
    const turnoMap = {
        '08:00': 'MANHA',
        '14:00': 'TARDE', 
        '19:00': 'NOITE'
    };
    const turno = turnoMap[horario];
    
    try {
        // Buscar turma específica
        const response = await fetch(`/api/turmas/buscar?servico_id=${servicoId}&turno=${turno}`);
        if (!response.ok) throw new Error('Erro ao buscar turma');
        
        const data = await response.json();
        
        if (data.erro) {
            currentTurmaId = null;
            return;
        }
        
        currentTurmaId = data.turma_id;
        console.log(`✅ Turma encontrada: ID ${currentTurmaId}, Vagas: ${data.vagas_dia}`);
        
    } catch (error) {
        console.error('❌ Erro ao buscar turma:', error);
        currentTurmaId = null;
    }
}


/* --------------------------
   Buscar vagas disponíveis
-------------------------- */
/* --------------------------
   Buscar vagas disponíveis para data específica
-------------------------- */
async function updateVagasDisponiveis(dataSelecionada) {
    if (!currentTurmaId || !dataSelecionada) {
        console.log('❌ Não há turma ou data selecionada para buscar vagas');
        hideVagasContainer();
        return;
    }
    
    // CORREÇÃO: Formatar data para log
    const dataObj = new Date(dataSelecionada + 'T12:00:00');
    const dataFormatada = formatarDataBrasileira(dataObj);
    
    console.log(`🔍 Buscando vagas para turma ${currentTurmaId} na data ${dataFormatada} (${dataSelecionada})`);
    
    try {
        const response = await fetch(`/api/turmas/vagas_disponiveis?turma_id=${currentTurmaId}&data=${dataSelecionada}`);
        
        if (!response.ok) throw new Error('Erro ao buscar vagas');
        
        const data = await response.json();
        
        if (data.erro) {
            console.error('❌ Erro na API de vagas:', data.erro);
            hideVagasContainer();
            return;
        }
        
        vagasInfo = data;
        showVagasInfo(data, dataSelecionada);
        
    } catch (error) {
        console.error('❌ Erro ao buscar vagas disponíveis:', error);
        hideVagasContainer();
    }
}


/* --------------------------
   Atualizar disponibilidade no calendário
-------------------------- */
function updateCalendarAvailability(dataSelecionada, vagasDisponiveis) {
    const calendarDay = document.querySelector(`.calendar-day[data-date="${dataSelecionada}"]`);
    if (!calendarDay) return;
    
    // Se não há vagas disponíveis, bloquear a data
    if (vagasDisponiveis === 0) {
        calendarDay.classList.add('disabled-day');
        calendarDay.classList.remove('available-date');
        calendarDay.style.opacity = "0.4";
        calendarDay.style.cursor = "not-allowed";
        calendarDay.style.pointerEvents = "none";
        calendarDay.title = "Indisponível: Não há vagas disponíveis";
        
        // Se esta data estava selecionada, remover a seleção
        if (calendarDay.classList.contains('selected-date')) {
            calendarDay.classList.remove('selected-date');
            calendarDay.style.backgroundColor = '';
            calendarDay.style.color = '';
            selectedDate = null;
        }
    } else {
        // Se há vagas, garantir que está disponível
        calendarDay.classList.add('available-date');
        calendarDay.classList.remove('disabled-day');
        calendarDay.style.opacity = "1";
        calendarDay.style.cursor = "pointer";
        calendarDay.style.pointerEvents = "auto";
        calendarDay.title = "Disponível";
    }
}

/* --------------------------
Mostrar informações de vagas
-------------------------- */
function showVagasInfo(data, dataSelecionada) {
    const vagasContainer = document.getElementById('vagasContainer');
    const dataSelecionadaEl = document.getElementById('dataSelecionada');
    const vagasTotaisEl = document.getElementById('vagasTotais');
    const vagasOcupadasEl = document.getElementById('vagasOcupadas');
    const vagasDisponiveisEl = document.getElementById('vagasDisponiveis');
    
    if (!vagasContainer || !dataSelecionadaEl) return;
    
    // CORREÇÃO: Formatar data corretamente sem problemas de fuso horário
    const dataObj = new Date(dataSelecionada + 'T12:00:00'); // Adiciona meio-dia para evitar problemas de fuso
    const dataFormatada = formatarDataBrasileira(dataObj);
    
    // Atualizar os valores
    dataSelecionadaEl.textContent = dataFormatada;
    vagasTotaisEl.textContent = data.vagas_total;
    vagasOcupadasEl.textContent = data.vagas_ocupadas;
    vagasDisponiveisEl.textContent = data.vagas_disponiveis;
    
    // Atualizar cores baseado na disponibilidade
    if (data.vagas_disponiveis === 0) {
        vagasDisponiveisEl.style.color = '#dc3545';
        vagasDisponiveisEl.style.fontWeight = 'bold';
        vagasContainer.classList.add('sem-vagas');
    } else if (data.vagas_disponiveis <= 3) {
        vagasDisponiveisEl.style.color = '#ffc107';
        vagasDisponiveisEl.style.fontWeight = 'bold';
        vagasContainer.classList.remove('sem-vagas');
    } else {
        vagasDisponiveisEl.style.color = '#28a745';
        vagasDisponiveisEl.style.fontWeight = 'bold';
        vagasContainer.classList.remove('sem-vagas');
    }
    
    vagasContainer.classList.remove('is-hidden');
    console.log(`✅ Vagas exibidas: ${data.vagas_disponiveis} disponíveis de ${data.vagas_total} (${data.vagas_ocupadas} ocupadas) para ${dataFormatada}`);
}

/* --------------------------
   Função auxiliar para formatar data no formato brasileiro
-------------------------- */
function formatarDataBrasileira(data) {
    const dia = String(data.getDate()).padStart(2, '0');
    const mes = String(data.getMonth() + 1).padStart(2, '0');
    const ano = data.getFullYear();
    return `${dia}/${mes}/${ano}`;
}

function hideVagasContainer() {
    const vagasContainer = document.getElementById('vagasContainer');
    if (vagasContainer) {
        vagasContainer.classList.add('is-hidden');
    }
}

/* --------------------------
   Atualizar datas disponíveis baseado no serviço e horário
-------------------------- */
async function updateAvailableDates() {
    const serviceSelect = document.getElementById('desiredService');
    const hourSelect = document.getElementById('hour');
    
    if (!serviceSelect || !hourSelect) return;
    
    const servicoId = serviceSelect.value;
    const horario = hourSelect.value;
    
    // Atualizar variáveis globais
    currentService = servicoId;
    currentHour = horario;
    
    console.log('📅 Atualizando datas disponíveis:', { servicoId, horario });
    
    // Buscar informações da turma
    await updateTurmaInfo();
    
    // Se não tiver ambos selecionados, reseta as datas
    if (!servicoId || !horario) {
        maxAvailableDate = null;
        minAvailableDate = null;
        hideDateRangeInfo();
        hideNoTurmaMessage();
        showInitialMessage();
        hideVagasContainer();
        if (window._renderCalendar) {
            window._renderCalendar(currentMonth, currentYear);
        }
        return;
    }
    
    // Mapear horário para turno
    const turnoMap = {
        '08:00': 'MANHA',
        '14:00': 'TARDE', 
        '19:00': 'NOITE'
    };
    const turno = turnoMap[horario];
    
    if (!turno) {
        console.log('❌ Turno não encontrado para horário:', horario);
        return;
    }
    
    try {
        console.log(`🔍 Buscando turma para serviço ${servicoId}, turno ${turno}`);
        
        // Buscar datas disponíveis da API
        const response = await fetch(`/api/turmas/datas_disponiveis?servico_id=${servicoId}&turno=${turno}`);
        
        if (!response.ok) {
            throw new Error(`Erro HTTP: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('📊 Resposta da API:', data);
        
        if (data.data_fim && !data.erro) {
            minAvailableDate = null;
            if (data.data_inicio) {
                minAvailableDate = new Date(data.data_inicio + 'T12:00:00');
                minAvailableDate.setHours(0, 0, 0, 0);
            }
            maxAvailableDate = new Date(data.data_fim + 'T12:00:00');
            maxAvailableDate.setHours(23, 59, 59, 999);
            console.log('✅ Período da turma:', {
                de: minAvailableDate ? minAvailableDate.toLocaleDateString('pt-BR') : '?',
                ate: maxAvailableDate.toLocaleDateString('pt-BR'),
            });
            showDateRangeInfo(data.data_fim);
            hideNoTurmaMessage();
            hideInitialMessage();
        } else {
            maxAvailableDate = null;
            minAvailableDate = null;
            console.warn('⚠️ Nenhuma turma disponível encontrada');
            hideDateRangeInfo();
            showNoTurmaMessage();
            hideInitialMessage();
        }
        
        // Re-renderizar calendário com novas restrições
        if (window._renderCalendar) {
            window._renderCalendar(currentMonth, currentYear);
        }
        
        // Atualizar vagas se já tiver data selecionada
        const selectedDateEl = document.querySelector('.calendar-day.selected-date');
        if (selectedDateEl) {
            const dateStr = selectedDateEl.getAttribute('data-date');
            setTimeout(() => {
                updateVagasDisponiveis(dateStr);
            }, 100);
        }
        
    } catch (error) {
        console.error('❌ Erro ao buscar datas disponíveis:', error);
        maxAvailableDate = null;
        minAvailableDate = null;
        hideDateRangeInfo();
        showNoTurmaMessage();
        hideInitialMessage();
        hideVagasContainer();
        
        // Re-renderizar mesmo com erro
        if (window._renderCalendar) {
            window._renderCalendar(currentMonth, currentYear);
        }
    }
}

/* --------------------------
   Mostrar informação do período disponível
-------------------------- */
function showDateRangeInfo(dataFim) {
    hideDateRangeInfo();
    
    const calendarContainer = document.querySelector('.calendar-container');
    if (!calendarContainer) return;
    
    const infoDiv = document.createElement('div');
    infoDiv.className = 'date-range-info';
    
    const endDateStr = new Date(dataFim).toLocaleDateString('pt-BR');
    infoDiv.innerHTML = `<i class="fas fa-calendar-alt"></i> Agendamentos permitidos até ${endDateStr}`;
    
    calendarContainer.appendChild(infoDiv);
}

function hideDateRangeInfo() {
    const oldInfo = document.querySelector('.date-range-info');
    if (oldInfo) oldInfo.remove();
}

/* --------------------------
   Mostrar mensagem quando não há turma
-------------------------- */
function showNoTurmaMessage() {
    hideNoTurmaMessage();
    
    const calendarContainer = document.querySelector('.calendar-container');
    if (!calendarContainer) return;
    
    const errorDiv = document.createElement('div');
    errorDiv.className = 'no-turma-message';
    errorDiv.innerHTML = `
        <i class="fas fa-exclamation-triangle"></i> 
        Nenhuma turma disponível para o serviço e horário selecionados.
        <br><small>Por favor, selecione outra combinação de serviço e horário.</small>
    `;
    
    calendarContainer.appendChild(errorDiv);
}

function hideNoTurmaMessage() {
    const oldError = document.querySelector('.no-turma-message');
    if (oldError) oldError.remove();
}

/* --------------------------
   Mostrar mensagem inicial
-------------------------- */
function showInitialMessage() {
    hideInitialMessage();
    
    const calendarContainer = document.querySelector('.calendar-container');
    if (!calendarContainer) return;
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'initial-message';
    messageDiv.innerHTML = `
        <i class="fas fa-mouse-pointer"></i> 
        Selecione o serviço e horário desejado
        <br><small>Escolha primeiro o serviço e o horário para visualizar as datas disponíveis</small>
    `;
    
    calendarContainer.appendChild(messageDiv);
}

function hideInitialMessage() {
    const oldMessage = document.querySelector('.initial-message');
    if (oldMessage) oldMessage.remove();
}

/* --------------------------
   Calendário - VERSÃO COMPLETA (SÁBADO E DOMINGO BLOQUEADOS)
-------------------------- */
/* --------------------------
   Calendário - VERSÃO CORRIGIDA (BLOQUEIA DIA ATUAL)
-------------------------- */
function renderCalendarInit() {
    const calendarGrid = document.getElementById('calendarGrid');
    const monthYear = document.getElementById('monthYear');
    if (!calendarGrid || !monthYear) return;

    showInitialMessage();

    function renderCalendar(month, year) {
        console.log(`📅 Renderizando calendário: ${month}/${year}`);
        console.log(`🔍 Turma: ${currentTurmaId}, período:`, minAvailableDate, '—', maxAvailableDate);
        
        calendarGrid.innerHTML = '';
        const weekDays = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

        // Adicionar labels dos dias da semana
        weekDays.forEach(d => {
            const span = document.createElement('span');
            span.className = 'day-label';
            span.textContent = d;
            calendarGrid.appendChild(span);
        });

        const firstDay = new Date(year, month, 1).getDay();
        const lastDate = new Date(year, month + 1, 0).getDate();

        // Dias vazios no início
        for (let i = 0; i < firstDay; i++) {
            const empty = document.createElement('span');
            empty.className = 'empty-day';
            calendarGrid.appendChild(empty);
        }

        // Dias do mês
        for (let day = 1; day <= lastDate; day++) {
            const date = new Date(year, month, day);
            date.setHours(0, 0, 0, 0);
            
            const span = document.createElement('span');
            span.className = 'calendar-day';
            span.textContent = day;
            span.setAttribute('data-date', date.toISOString().split('T')[0]);

            // Destacar o dia atual (mas não permitir seleção)
            if (date.getTime() === today.getTime()) {
                span.classList.add('today');
            }

            let isAvailable = true;
            let reason = '';

            // 1. Bloquear sábados e domingos
            if (date.getDay() === 0 || date.getDay() === 6) {
                isAvailable = false;
                reason = date.getDay() === 0 ? 'Domingo' : 'Sábado';
            } 
            // 2. Bloquear só dias já passados (hoje pode ser agendado se a turma estiver vigente)
            else if (date < today) {
                isAvailable = false;
                reason = 'Data já passou';
            }
            // 3. Dentro do período cadastrado da turma (data_inicio … data_fim)
            else if (minAvailableDate && date < minAvailableDate) {
                isAvailable = false;
                reason = 'Antes do início da turma';
            }
            // 4. Bloquear datas após o fim da turma
            else if (maxAvailableDate && date > maxAvailableDate) {
                isAvailable = false;
                reason = 'Fora do período da turma';
            }
            // 5. Sem turma para serviço+horário (API retornou vazio)
            else if (maxAvailableDate === null && currentService && currentHour) {
                isAvailable = false;
                reason = 'Nenhuma turma disponível';
            }
            // 6. Escolher serviço e horário primeiro
            else if (!currentService || !currentHour) {
                isAvailable = false;
                reason = 'Selecione serviço e horário';
            }

            if (!isAvailable) {
                span.classList.add('disabled-day');
                span.style.opacity = "0.4";
                span.style.cursor = "not-allowed";
                span.style.pointerEvents = "none";
                span.title = `Indisponível: ${reason}`;
                
                span.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    console.log(`🚫 Data bloqueada: ${date.toLocaleDateString('pt-BR')} - ${reason}`);
                });
            } else {
                span.classList.add('available-date');
                span.style.cursor = "pointer";
                span.style.pointerEvents = "auto";
                
                span.addEventListener('click', () => {
                    // Remover seleção anterior
                    document.querySelectorAll('.calendar-day.selected-date').forEach(el => {
                        el.classList.remove('selected-date');
                        el.style.backgroundColor = '';
                        el.style.color = '';
                    });
                    
                    // Adicionar seleção atual
                    span.classList.add('selected-date');
                    span.style.backgroundColor = 'var(--primary-color)';
                    span.style.color = 'white';
                    selectedDate = date;
                    
                    console.log('📌 Data selecionada:', date.toLocaleDateString('pt-BR'));
                    
                    // Atualizar vagas disponíveis
                    const dateStr = span.getAttribute('data-date');
                    updateVagasDisponiveis(dateStr);
                });
            }

            calendarGrid.appendChild(span);
        }

        const monthNames = [
            'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
            'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
        ];
        monthYear.textContent = `${monthNames[month]} ${year}`;
        
        updateWeekendNote();
    }

    window._renderCalendar = renderCalendar;
    renderCalendar(currentMonth, currentYear);
}

/* --------------------------
   Atualizar mensagem de fim de semana (NOVO)
-------------------------- */
function updateWeekendNote() {
    // Remove mensagem anterior se existir
    const oldNote = document.querySelector('.weekend-note');
    if (oldNote) oldNote.remove();
    
    const calendarContainer = document.querySelector('.calendar-container');
    if (!calendarContainer) return;
    
    const note = document.createElement('p');
    note.className = 'weekend-note';
    note.innerHTML = `<i class="fas fa-info-circle"></i> Não atendemos aos sábados e domingos`;
    
    calendarContainer.appendChild(note);
}

/* --------------------------
   Navegação calendário
-------------------------- */
function setupCalendarNavigation() {
    const prevBtn = document.getElementById('prevMonth');
    const nextBtn = document.getElementById('nextMonth');

    if (!prevBtn || !nextBtn || !window._renderCalendar) return;

    prevBtn.addEventListener('click', () => {
        currentMonth--;
        if (currentMonth < 0) { 
            currentMonth = 11; 
            currentYear--; 
        }
        window._renderCalendar(currentMonth, currentYear);
    });

    nextBtn.addEventListener('click', () => {
        currentMonth++;
        if (currentMonth > 11) { 
            currentMonth = 0; 
            currentYear++; 
        }
        window._renderCalendar(currentMonth, currentYear);
    });
}

/* --------------------------
   Máscara telefone
-------------------------- */
function setupPhoneMask() {
    const phoneInput = document.getElementById('phone');
    if (!phoneInput) return;
    
    phoneInput.addEventListener('input', function() {
        let numbers = this.value.replace(/\D/g, '');
        numbers = numbers.substring(0, 11);
        
        if (numbers.length <= 10) {
            this.value = numbers.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3');
        } else {
            this.value = numbers.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3');
        }
    });
}

/* --------------------------
   Validação formulário + submit
-------------------------- */
function setupFormValidationAndSubmit() {
    const form = document.getElementById('appointmentForm');
    if (!form) return;

    function getGroup(el) { 
        return el.closest('.form-group') || el.parentElement; 
    }
    
    function showError(el, msg = 'Preenchimento obrigatório') {
        if (!el) return;
        if (getGroup(el).querySelector('.field-error')) return;
        
        const div = document.createElement('div');
        div.className = 'field-error';
        div.textContent = msg;
        getGroup(el).appendChild(div);
    }

    window.removeFieldErrorFor = function(el) {
        if (!el) return;
        const group = getGroup(el);
        const error = group.querySelector('.field-error');
        if (error) error.remove();
    };

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        // Limpar erros anteriores
        document.querySelectorAll('.field-error').forEach(el => el.remove());

        const nome = document.getElementById('fullName');
        const servico = document.getElementById('desiredService');
        const telefone = document.getElementById('phone');
        const horario = document.getElementById('hour');
        const dataSelecionadaEl = document.querySelector('.calendar-day.selected-date');

        let firstInvalid = null;
        let hasErrors = false;

        if (!nome.value.trim()) {
            showError(nome, 'Nome completo é obrigatório');
            firstInvalid = firstInvalid || nome;
            hasErrors = true;
        }

        if (!servico.value) {
            showError(servico, 'Selecione um serviço');
            firstInvalid = firstInvalid || servico;
            hasErrors = true;
        }

        if (!telefone.value.trim()) {
            showError(telefone, 'Telefone é obrigatório');
            firstInvalid = firstInvalid || telefone;
            hasErrors = true;
        } else if (telefone.value.replace(/\D/g, '').length < 10) {
            showError(telefone, 'Telefone inválido');
            firstInvalid = firstInvalid || telefone;
            hasErrors = true;
        }

        if (!horario.value) {
            showError(horario, 'Selecione um horário');
            firstInvalid = firstInvalid || horario;
            hasErrors = true;
        }

        if (!dataSelecionadaEl) {
            const calendarContainer = document.querySelector('.calendar-container');
            showError(calendarContainer, 'Selecione uma data');
            firstInvalid = firstInvalid || calendarContainer;
            hasErrors = true;
        }

        // Verificar se há turma disponível
        if (maxAvailableDate === null && servico.value && horario.value) {
            showError(servico, 'Não há turma disponível para esta combinação de serviço e horário');
            firstInvalid = firstInvalid || servico;
            hasErrors = true;
        }

        // Verificação FINAL das vagas - buscar dados mais recentes
        if (dataSelecionadaEl && currentTurmaId) {
            const dateStr = dataSelecionadaEl.getAttribute('data-date');
            try {
                const response = await fetch(`/api/turmas/vagas_disponiveis?turma_id=${currentTurmaId}&data=${dateStr}`);
                if (response.ok) {
                    const vagasData = await response.json();
                    if (vagasData.vagas_disponiveis === 0) {
                        showError(dataSelecionadaEl, 'Não há vagas disponíveis para esta data. Por favor, selecione outra data.');
                        firstInvalid = firstInvalid || dataSelecionadaEl;
                        hasErrors = true;
                        
                        // Atualizar a exibição das vagas
                        showVagasInfo(vagasData, dateStr);
                    }
                }
            } catch (error) {
                console.error('❌ Erro ao verificar vagas finais:', error);
            }
        }

        if (hasErrors) {
            firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
            firstInvalid.focus && firstInvalid.focus();
            return;
        }

        // Formatar data para ISO
        const dateStr = dataSelecionadaEl.getAttribute('data-date');
        document.getElementById('dataISO').value = dateStr;

        console.log('✅ Formulário válido, enviando...');
        form.submit();
    });

    // Remover erros ao interagir com os campos
    ['input', 'change'].forEach(evt => {
        document.addEventListener(evt, e => {
            removeFieldErrorFor(e.target);
        }, true);
    });
}

// Adicionar CSS dinâmico
const style = document.createElement('style');
style.textContent = `
    .date-range-info {
        margin-top: 10px;
        padding: 8px 12px;
        background-color: #e8f4fd;
        border: 1px solid #b6d7e8;
        border-radius: 4px;
        font-size: 0.85rem;
        color: #2c5e8e;
        text-align: center;
        font-weight: 500;
    }
    
    .date-range-info i {
        margin-right: 5px;
        color: #007BFF;
    }
    
    .no-turma-message {
        margin-top: 10px;
        padding: 12px;
        background-color: #fff3cd;
        border: 1px solid #ffeaa7;
        border-radius: 4px;
        font-size: 0.9rem;
        color: #856404;
        text-align: center;
        font-weight: 500;
    }
    
    .no-turma-message i {
        margin-right: 5px;
        color: #ffc107;
    }
    
    .no-turma-message small {
        display: block;
        margin-top: 5px;
        font-size: 0.8rem;
        opacity: 0.8;
    }
    
    .initial-message {
        margin-top: 10px;
        padding: 20px;
        background-color: #f8f9fa;
        border: 2px dashed #dee2e6;
        border-radius: 8px;
        font-size: 1rem;
        color: #6c757d;
        text-align: center;
        font-weight: 500;
    }
    
    .initial-message i {
        margin-right: 8px;
        color: #6c757d;
        font-size: 1.2rem;
    }
    
    .initial-message small {
        display: block;
        margin-top: 8px;
        font-size: 0.85rem;
        opacity: 0.8;
    }
    
    .weekend-note {
        margin-top: 15px;
        padding: 8px 12px;
        background-color: #fff3cd;
        border: 1px solid #ffeaa7;
        border-radius: 4px;
        font-size: 0.85rem;
        color: #856404;
        text-align: center;
        font-weight: 500;
    }
    
    .weekend-note i {
        margin-right: 5px;
        color: #ffc107;
    }
    
    .calendar-day.disabled-day {
        position: relative;
        opacity: 0.4 !important;
        cursor: not-allowed !important;
        pointer-events: none !important;
        background-color: #f5f5f5 !important;
        color: #999 !important;
    }
    
    .calendar-day.disabled-day:hover::after {
        content: attr(title);
        position: absolute;
        bottom: 100%;
        left: 50%;
        transform: translateX(-50%);
        background: #333;
        color: white;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 0.75rem;
        white-space: nowrap;
        z-index: 1000;
    }
    
    .calendar-day.selected-date {
        background-color: var(--primary-color) !important;
        color: white !important;
        font-weight: bold;
    }
    
    .calendar-day.available-date:hover {
        background-color: #e6f7ff !important;
        cursor: pointer;
    }
    
    .field-error {
        color: #d32f2f;
        font-size: 0.85rem;
        margin-top: 5px;
        padding: 4px 8px;
        background: #ffebee;
        border-radius: 4px;
        border-left: 3px solid #d32f2f;
    }
    
    .calendar-day[style*="pointer-events: none"] {
        pointer-events: none !important;
    }

    /* Estilo para o dia de hoje (destacado mas bloqueado) */
    .calendar-day.today {
        color: var(--primary-color);
        font-weight: bold;
        background: transparent;
        box-shadow: 0 0 0 2px var(--primary-color);
    }

    .calendar-day.today.disabled-day {
        color: #999;
        box-shadow: 0 0 0 2px #999;
    }

    /* Estilos para o container de vagas */
    .vagas-container {
        margin-top: 20px;
        grid-column: 1 / 3;
    }
    
    .vagas-info-card {
        background: white;
        border-radius: 8px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        border: 1px solid #e0e0e0;
        overflow: hidden;
        transition: all 0.3s ease;
    }
    
    .vagas-container.sem-vagas .vagas-info-card {
        border-left: 4px solid #dc3545;
        background: #fff5f5;
    }
    
    .vagas-header {
        background: linear-gradient(135deg, #007BFF, #0056b3);
        color: white;
        padding: 12px 15px;
        display: flex;
        align-items: center;
        font-weight: 600;
    }
    
    .vagas-container.sem-vagas .vagas-header {
        background: linear-gradient(135deg, #dc3545, #c82333);
    }
    
    .vagas-header i {
        margin-right: 8px;
        font-size: 1.1rem;
    }
    
    .vagas-content {
        padding: 15px;
    }
    
    .vaga-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 0;
        border-bottom: 1px solid #f0f0f0;
    }
    
    .vaga-item:last-child {
        border-bottom: none;
    }
    
    .vaga-item.destaque {
        background-color: #f8f9fa;
        margin: 10px -15px -15px -15px;
        padding: 12px 15px;
        border-top: 2px solid #007BFF;
        font-weight: 600;
    }
    
    .vagas-container.sem-vagas .vaga-item.destaque {
        border-top: 2px solid #dc3545;
        background: #ffe6e6;
    }
    
    .vaga-label {
        color: #555;
        font-weight: 500;
    }
    
    .vaga-value {
        color: #333;
        font-weight: 600;
    }
    
    .vaga-item.destaque .vaga-value {
        font-size: 1.1rem;
    }
`;
document.head.appendChild(style);

// Event listeners para atualizar vagas quando serviço/horário mudar
document.addEventListener('DOMContentLoaded', function() {
    const serviceSelect = document.getElementById('desiredService');
    const hourSelect = document.getElementById('hour');
    
    if (serviceSelect && hourSelect) {
        serviceSelect.addEventListener('change', function() {
            const selectedDateEl = document.querySelector('.calendar-day.selected-date');
            if (selectedDateEl) {
                const dateStr = selectedDateEl.getAttribute('data-date');
                setTimeout(() => {
                    updateVagasDisponiveis(dateStr);
                }, 100);
            } else {
                hideVagasContainer();
            }
        });
        
        hourSelect.addEventListener('change', function() {
            const selectedDateEl = document.querySelector('.calendar-day.selected-date');
            if (selectedDateEl) {
                const dateStr = selectedDateEl.getAttribute('data-date');
                setTimeout(() => {
                    updateVagasDisponiveis(dateStr);
                }, 100);
            } else {
                hideVagasContainer();
            }
        });
    }
});