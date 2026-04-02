// Helper para obter e incluir token CSRF em requisições AJAX
let csrfToken = null;

// Função para obter token CSRF do servidor
async function getCSRFToken() {
    if (csrfToken) {
        return csrfToken;
    }
    
    try {
        const response = await fetch('/api/csrf-token');
        const data = await response.json();
        csrfToken = data.csrf_token;
        return csrfToken;
    } catch (error) {
        console.error('Erro ao obter token CSRF:', error);
        return null;
    }
}

// Função helper para fazer fetch com CSRF token
async function fetchWithCSRF(url, options = {}) {
    const token = await getCSRFToken();
    
    // Se for requisição POST, PUT, DELETE, PATCH, adicionar CSRF token
    const method = options.method || 'GET';
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(method.toUpperCase())) {
        if (!options.headers) {
            options.headers = {};
        }
        
        // Se for JSON, adicionar no header X-CSRFToken
        if (options.headers['Content-Type'] && options.headers['Content-Type'].includes('application/json')) {
            options.headers['X-CSRFToken'] = token;
        }
        
        // Se for form data, adicionar ao body
        if (options.body && options.body instanceof FormData) {
            options.body.append('csrf_token', token);
        }
    }
    
    return fetch(url, options);
}

// Expor funções globalmente
window.getCSRFToken = getCSRFToken;
window.fetchWithCSRF = fetchWithCSRF;

