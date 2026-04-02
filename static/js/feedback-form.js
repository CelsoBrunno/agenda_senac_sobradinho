/**
 * Feedback — validação de nota + integração com rating.js
 */
document.addEventListener('DOMContentLoaded', function () {
    if (typeof window.initializeStarRating === 'function') {
        window.initializeStarRating();
    }

    const form = document.getElementById('feedbackForm');
    if (!form) return;

    form.addEventListener('submit', function (e) {
        const rating = document.getElementById('serviceRating').value;
        const ratingError = document.getElementById('ratingError');

        if (rating === '0' || rating === '') {
            e.preventDefault();
            if (ratingError) {
                ratingError.style.display = 'block';
                ratingError.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        } else if (ratingError) {
            ratingError.style.display = 'none';
        }
    });
});
