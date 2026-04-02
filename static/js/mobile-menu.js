// Controle do Menu Hambúrguer Mobile
document.addEventListener('DOMContentLoaded', function() {
    const menuToggle = document.querySelector('.menu-toggle');
    const navLinks = document.querySelector('.nav-links');
    
    if (menuToggle && navLinks) {
        // Função para alternar o ícone com animação suave
        function toggleIcon(isActive) {
            const icon = menuToggle.querySelector('i');
            if (isActive) {
                icon.style.transition = 'transform 0.3s ease';
                icon.classList.remove('fa-bars');
                icon.classList.add('fa-times');
                setTimeout(() => {
                    icon.style.transform = 'rotate(180deg)';
                }, 10);
            } else {
                icon.style.transition = 'transform 0.3s ease';
                icon.style.transform = 'rotate(0deg)';
                setTimeout(() => {
                    icon.classList.remove('fa-times');
                    icon.classList.add('fa-bars');
                }, 150);
            }
        }
        
        menuToggle.addEventListener('click', function() {
            const isActive = navLinks.classList.contains('active');
            
            if (isActive) {
                // Fechando o menu
                navLinks.classList.remove('active');
                toggleIcon(false);
            } else {
                // Abrindo o menu
                navLinks.classList.add('active');
                toggleIcon(true);
            }
        });
        
        // Fecha o menu quando clicar em um link
        const links = navLinks.querySelectorAll('.nav-link');
        links.forEach(link => {
            link.addEventListener('click', function() {
                navLinks.classList.remove('active');
                toggleIcon(false);
            });
        });
        
        // Fecha o menu quando clicar fora dele
        document.addEventListener('click', function(event) {
            const isClickInsideNav = navLinks.contains(event.target);
            const isClickOnToggle = menuToggle.contains(event.target);
            
            if (!isClickInsideNav && !isClickOnToggle && navLinks.classList.contains('active')) {
                navLinks.classList.remove('active');
                toggleIcon(false);
            }
        });
        
        // Fecha o menu ao redimensionar a janela (se voltar para desktop)
        window.addEventListener('resize', function() {
            if (window.innerWidth > 768 && navLinks.classList.contains('active')) {
                navLinks.classList.remove('active');
                toggleIcon(false);
            }
        });
    }
});

