// static/confirmacao.js
// comportamento melhorado para os botões de confirmação e cancelamento
document.addEventListener('DOMContentLoaded', () => {
    const btnConfirmar = document.getElementById('btn-confirmar');
    const btnCancelar = document.getElementById('btn-cancelar');

    // Confirmar agendamento: desativa o botão ao clicar e mostra "Salvando..."
    if (btnConfirmar) {
        btnConfirmar.addEventListener('click', (e) => {
            btnConfirmar.disabled = true;
            btnConfirmar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
            btnConfirmar.closest('form').submit(); // envia o form normalmente
        });
    }

    // Cancelar agendamento: efeito visual ao passar o mouse
    if (btnCancelar) {
        btnCancelar.addEventListener('mouseenter', () => {
            btnCancelar.style.backgroundColor = '#e0e0e0';
            btnCancelar.style.color = '#333';
        });
        btnCancelar.addEventListener('mouseleave', () => {
            btnCancelar.style.backgroundColor = '';
            btnCancelar.style.color = '';
        });
        // clique já está coberto pelo href, não precisa de extra
    }
});
