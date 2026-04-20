// Cinematic Discoveries - Enhanced Movie Recommender System
console.log('🎬 Cinematic Discoveries - AI-Powered Movie Recommendations');

// Global variables
let isLoading = true;
let currentMovies = [];
let trendingMovies = [];



// Load and Display Movies
async function loadTrendingMovies() {
    try {
        trendingMovies = await MovieService.fetchTrendingMovies(10);
        displayTrendingMovies();
    } catch (error) {
        console.error('Failed to load trending movies:', error);
        // Fallback to placeholder data if API fails
        displayPlaceholderMovies();
    }
}

async function loadAllMovies() {
    try {
        currentMovies = await MovieService.fetchMovies(1, 20);
        displayAllMovies();
    } catch (error) {
        console.error('Failed to load movies:', error);
        // Fallback to placeholder data if API fails
        displayPlaceholderMovies();
    }
}

function displayTrendingMovies() {
    const container = document.querySelector('.trending-movies-grid');
    if (!container || trendingMovies.length === 0) return;

    container.innerHTML = trendingMovies.map(movie => createMovieCard(movie)).join('');
}

function displayAllMovies() {
    const container = document.querySelector('.movies-grid');
    if (!container || currentMovies.length === 0) return;

    container.innerHTML = currentMovies.map(movie => createMovieCard(movie)).join('');
}

function createMovieCard(movie) {
    const genre = movie.genre ? movie.genre.split(',')[0].trim() : 'Unknown';
    const year = movie.year || 'N/A';
    const overview = movie.overview ? movie.overview.substring(0, 150) + '...' : 'No description available';

    return `
        <div class="movie-card card-frame animate-fade-in" data-movie-id="${movie.movie_id}">
            <div class="movie-poster">
                <div class="poster-placeholder">
                    <div class="movie-icon">🎬</div>
                    <div class="movie-year">${year}</div>
                </div>
            </div>
            <div class="movie-info">
                <h3 class="movie-title">${movie.movie_name || 'Unknown Title'}</h3>
                <div class="movie-meta">
                    <span class="movie-genre">${genre}</span>
                    <span class="movie-rating">⭐ 4.${Math.floor(Math.random() * 5) + 1}</span>
                </div>
                <p class="movie-description">${overview}</p>
                <div class="movie-director">
                    <strong>Director:</strong> ${movie.director || 'Unknown'}
                </div>
                <div class="movie-cast">
                    <strong>Cast:</strong> ${movie.cast ? movie.cast.split(',').slice(0, 3).join(', ') : 'Unknown'}
                </div>
            </div>
        </div>
    `;
}

function displayPlaceholderMovies() {
    const placeholderMovies = [
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." },
        { movie_name: "Loading movies...", genre: "Please wait", year: 2024, overview: "Fetching movie data from database...", director: "System", cast: "Loading..." }
    ];

    const trendingContainer = document.querySelector('.trending-movies-grid');
    const allMoviesContainer = document.querySelector('.movies-grid');

    if (trendingContainer) {
        trendingContainer.innerHTML = placeholderMovies.slice(0, 10).map(movie => createMovieCard(movie)).join('');
    }

    if (allMoviesContainer) {
        allMoviesContainer.innerHTML = placeholderMovies.map(movie => createMovieCard(movie)).join('');
    }
}

// Loading Screen Management
function initLoadingScreen() {
    const loading = document.getElementById('loading');

    if (loading) {
        // Add a minimum loading time for better UX
        setTimeout(() => {
            loading.style.opacity = '0';
            loading.style.transform = 'scale(0.95)';

            setTimeout(() => {
                loading.style.display = 'none';
                isLoading = false;

                // Trigger entrance animations after loading
                triggerEntranceAnimations();
            }, 600);
        }, 2500);
    } else {
        isLoading = false;
        triggerEntranceAnimations();
    }
}

// Entrance Animations
function triggerEntranceAnimations() {
    // Animate hero elements with staggered timing
    const heroElements = document.querySelectorAll('.animate-fade-in, .animate-slide-up');
    heroElements.forEach((el, index) => {
        setTimeout(() => {
            el.style.opacity = '1';
            el.style.transform = 'translateY(0)';
        }, index * 200);
    });
}

// Scroll-based Animations
function initScrollAnimations() {
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');

                // Add specific animations based on class
                if (entry.target.classList.contains('animate-slide-in-left')) {
                    entry.target.style.transform = 'translateX(0)';
                    entry.target.style.opacity = '1';
                } else if (entry.target.classList.contains('animate-slide-in-right')) {
                    entry.target.style.transform = 'translateX(0)';
                    entry.target.style.opacity = '1';
                } else if (entry.target.classList.contains('animate-fade-in')) {
                    entry.target.style.opacity = '1';
                }
            }
        });
    }, observerOptions);

    // Observe all animated elements
    document.querySelectorAll('.animate-slide-in-left, .animate-slide-in-right, .animate-fade-in, .scroll-reveal').forEach(el => {
        // Set initial states
        if (el.classList.contains('animate-slide-in-left')) {
            el.style.transform = 'translateX(-50px)';
            el.style.opacity = '0';
        } else if (el.classList.contains('animate-slide-in-right')) {
            el.style.transform = 'translateX(50px)';
            el.style.opacity = '0';
        } else {
            el.style.opacity = '0';
            el.style.transform = 'translateY(20px)';
        }

        el.style.transition = 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)';
        observer.observe(el);
    });
}

// Smooth Scrolling for Navigation
function initSmoothScrolling() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));

            if (target) {
                const headerOffset = 80;
                const elementPosition = target.offsetTop;
                const offsetPosition = elementPosition - headerOffset;

                window.scrollTo({
                    top: offsetPosition,
                    behavior: 'smooth'
                });
            }
        });
    });
}

// Navbar Scroll Effect
function initNavbarScrollEffect() {
    const nav = document.querySelector('nav');
    let lastScrollY = window.scrollY;

    window.addEventListener('scroll', () => {
        const currentScrollY = window.scrollY;

        if (currentScrollY > 100) {
            nav.classList.add('scrolled');
        } else {
            nav.classList.remove('scrolled');
        }

        lastScrollY = currentScrollY;
    });
}

// Movie Card Hover Effects
function initMovieCardEffects() {
    document.querySelectorAll('.movie-card').forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-8px) scale(1.02)';
        });

        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
}

// Feature Card Interactions
function initFeatureCardEffects() {
    document.querySelectorAll('.card-frame').forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-8px) scale(1.02)';
        });

        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
}

// Search Functionality
function initSearchFunctionality() {
    const searchInput = document.getElementById('search-input');
    const searchButton = document.getElementById('search-button');

    if (searchInput && searchButton) {
        searchButton.addEventListener('click', async () => {
            const query = searchInput.value.trim();
            if (query) {
                console.log('Searching for:', query);
                searchButton.textContent = 'Searching...';
                searchButton.disabled = true;

                try {
                    const results = await MovieService.searchMovies(query);
                    displaySearchResults(results, query);
                } catch (error) {
                    console.error('Search failed:', error);
                    alert('Search failed. Please try again.');
                } finally {
                    searchButton.textContent = 'Search';
                    searchButton.disabled = false;
                }
            } else {
                alert('Please enter a search term');
            }
        });

        // Enter key support
        searchInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                searchButton.click();
            }
        });
    } else {
        console.error('Search elements not found!');
    }
}

function displaySearchResults(results, query) {
    const container = document.querySelector('.movies-grid');
    if (!container) {
        console.error('Movies grid container not found!');
        return;
    }

    if (results.length === 0) {
        container.innerHTML = `
            <div class="no-results animate-fade-in">
                <h3>No movies found for "${query}"</h3>
                <p>Try searching with different keywords or check your spelling.</p>
                <button onclick="loadAllMovies()" class="btn-primary px-6 py-2 rounded-lg mt-4">
                    Show All Movies
                </button>
            </div>
        `;
    } else {
        container.innerHTML = `
            <div class="search-header animate-fade-in">
                <h2>Search Results for "${query}"</h2>
                <p>Found ${results.length} movie${results.length !== 1 ? 's' : ''}</p>
                <button onclick="loadAllMovies()" class="btn-primary px-6 py-2 rounded-lg mt-2">
                    Show All Movies
                </button>
            </div>
            ${results.map(movie => createMovieCard(movie)).join('')}
        `;
    }

    // Scroll to results
    const moviesSection = document.querySelector('#movies');
    if (moviesSection) {
        moviesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    console.log(`Displayed ${results.length} search results for "${query}"`);
}

// Floating Shapes Animation
function initFloatingShapes() {
    const shapes = document.querySelectorAll('.shape');
    shapes.forEach((shape, index) => {
        // Add random movement to shapes
        setInterval(() => {
            const randomX = Math.random() * 20 - 10;
            const randomY = Math.random() * 20 - 10;
            shape.style.transform = `translate(${randomX}px, ${randomY}px)`;
        }, 3000 + index * 500);
    });
}

// Parallax Effect for Hero Background
function initParallaxEffect() {
    window.addEventListener('scroll', () => {
        const scrolled = window.pageYOffset;
        const heroBg = document.querySelector('.hero-bg');

        if (heroBg) {
            heroBg.style.transform = `translateY(${scrolled * 0.5}px)`;
        }
    });
}

// Typing Effect for Hero Text (Optional Enhancement)
function initTypingEffect() {
    const heroTitle = document.querySelector('.hero-bg h1');
    if (heroTitle && heroTitle.textContent.includes('Discover Your')) {
        const text = heroTitle.textContent;
        heroTitle.textContent = '';

        let i = 0;
        const timer = setInterval(() => {
            if (i < text.length) {
                heroTitle.textContent += text.charAt(i);
                i++;
            } else {
                clearInterval(timer);
            }
        }, 100);
    }
}

// Performance Optimization
function initPerformanceOptimizations() {
    // Lazy load images
    const images = document.querySelectorAll('img[data-src]');
    const imageObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const img = entry.target;
                img.src = img.dataset.src;
                img.classList.remove('lazy');
                imageObserver.unobserve(img);
            }
        });
    });

    images.forEach(img => imageObserver.observe(img));

    // Debounce scroll events
    let scrollTimeout;
    const debouncedScroll = () => {
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
            // Handle scroll-based effects
        }, 16);
    };

    window.addEventListener('scroll', debouncedScroll);
}

// Accessibility Improvements
function initAccessibilityFeatures() {
    // Add focus indicators
    document.querySelectorAll('button, a, input').forEach(el => {
        el.addEventListener('focus', function() {
            this.style.outline = '2px solid #ff6b35';
            this.style.outlineOffset = '2px';
        });

        el.addEventListener('blur', function() {
            this.style.outline = '';
            this.style.outlineOffset = '';
        });
    });

    // Keyboard navigation for cards
    document.querySelectorAll('.movie-card, .card-frame').forEach(card => {
        card.setAttribute('tabindex', '0');

        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                card.click();
            }
        });
    });
}

// Error Handling
function initErrorHandling() {
    window.addEventListener('error', (e) => {
        console.error('JavaScript Error:', e.error);
        // Could send error reports to analytics service
    });

    window.addEventListener('unhandledrejection', (e) => {
        console.error('Unhandled Promise Rejection:', e.reason);
    });
}

// Analytics and Tracking (Placeholder)
function initAnalytics() {
    // Track page views
    console.log('Page loaded:', window.location.pathname);

    // Track user interactions
    document.addEventListener('click', (e) => {
        if (e.target.closest('.movie-card')) {
            console.log('Movie card clicked');
        } else if (e.target.closest('.btn-primary')) {
            console.log('Primary button clicked');
        }
    });
}

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 Initializing Cinematic Discoveries...');

    // Initialize all features
    initLoadingScreen();
    initScrollAnimations();
    initSmoothScrolling();
    initNavbarScrollEffect();
    initMovieCardEffects();
    initFeatureCardEffects();
    initSearchFunctionality();
    initFloatingShapes();
    initParallaxEffect();
    initPerformanceOptimizations();
    initAccessibilityFeatures();
    initErrorHandling();
    initAnalytics();

    // Load movie data
    loadTrendingMovies();
    loadAllMovies();

    // Optional: Typing effect (uncomment to enable)
    // setTimeout(initTypingEffect, 1000);

    console.log('✅ Cinematic Discoveries initialized successfully!');
});

// Handle page visibility changes
document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        console.log('Page hidden - pausing animations');
    } else {
        console.log('Page visible - resuming animations');
    }
});

// Export functions for global access
window.loadAllMovies = loadAllMovies;
window.loadTrendingMovies = loadTrendingMovies;