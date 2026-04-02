// rating.js - Sistema de estrelas CORRIGIDO

function initializeStarRating() {
  const stars = document.querySelectorAll(".star");
  const ratingInput = document.getElementById("serviceRating");
  const ratingError = document.getElementById("ratingError");

  if (!stars.length || !ratingInput) {
      console.error("Elementos do rating não encontrados");
      return;
  }

  // Função para atualizar visualmente as estrelas
  function updateStars(rating) {
      stars.forEach(star => {
          const starRating = parseInt(star.getAttribute("data-rating"));
          
          if (starRating <= rating) {
              // Estrela preenchida (ativa)
              star.classList.remove("far");
              star.classList.add("fas", "active");
              star.style.color = "#f7941e"; // Laranja Senac
              star.style.textShadow = "0 0 8px rgba(247, 148, 30, 0.5)";
          } else {
              // Estrela vazia (inativa)
              star.classList.remove("fas", "active");
              star.classList.add("far");
              star.style.color = "#ccc";
              star.style.textShadow = "none";
          }
      });
      
      // Esconder mensagem de erro quando uma avaliação for selecionada
      if (rating > 0 && ratingError) {
          ratingError.style.display = 'none';
      }
  }

  // Clique nas estrelas
  stars.forEach(star => {
      star.addEventListener("click", function() {
          const rating = parseInt(this.getAttribute("data-rating"));
          ratingInput.value = rating;
          
          console.log("⭐ Rating selecionado:", rating);
          updateStars(rating);
      });

      // Efeito hover - destaque temporário
      star.addEventListener("mouseover", function() {
          const hoverRating = parseInt(this.getAttribute("data-rating"));
          const currentRating = parseInt(ratingInput.value);
          
          // Só aplica hover se não houver rating selecionado ainda
          if (currentRating === 0) {
              stars.forEach(s => {
                  const sRating = parseInt(s.getAttribute("data-rating"));
                  if (sRating <= hoverRating) {
                      s.style.color = "#ffb347"; // Laranja mais claro no hover
                      s.style.textShadow = "0 0 10px rgba(255, 179, 71, 0.7)";
                  }
              });
          }
      });

      // Remove efeito hover
      star.addEventListener("mouseout", function() {
          const currentRating = parseInt(ratingInput.value);
          updateStars(currentRating);
      });
  });

  // Inicializar com valor padrão (0 estrelas)
  updateStars(0);
}

// Chamado por feedback-form.js na página de feedback
window.initializeStarRating = initializeStarRating;