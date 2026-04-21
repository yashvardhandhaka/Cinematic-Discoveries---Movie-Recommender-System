const PROFILE_KEY = "cinematic-discoveries-profile-v1";

const state = {
  page: document.body.dataset.page || "discover",
  discoverSections: [],
  recommendationPayload: null,
  searchResults: [],
  recommendations: [],
  genreMap: new Map(),
  movieIndex: new Map(),
  profile: loadProfile(),
  lastSearchQuery: "",
  loadingCount: 0,
};

const elements = {
  activityLog: document.getElementById("activity-log"),
  closeDialog: document.getElementById("close-dialog"),
  dialog: document.getElementById("movie-dialog"),
  dialogContent: document.getElementById("dialog-content"),
  discoverSections: document.getElementById("discover-sections"),
  favoritesGrid: document.getElementById("favorites-grid"),
  insightGenres: document.getElementById("insight-genres"),
  insightPreview: document.getElementById("insight-preview"),
  insightScore: document.getElementById("insight-score"),
  insightSeeds: document.getElementById("insight-seeds"),
  insightsStatus: document.getElementById("insights-status"),
  networkPill: document.getElementById("network-pill"),
  recommendationGrid: document.getElementById("recommendations-grid"),
  recommendationSections: document.getElementById("recommendation-sections"),
  recommendationStatus: document.getElementById("recommendation-status"),
  refreshRecommendations: document.getElementById("refresh-recommendations"),
  resetProfile: document.getElementById("reset-profile"),
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  searchResults: document.getElementById("search-results"),
  searchStatus: document.getElementById("search-status"),
  template: document.getElementById("movie-card-template"),
  toast: document.getElementById("toast"),
  watchlistGrid: document.getElementById("watchlist-grid"),
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  setActiveNav();
  bindEvents();
  renderProfileStats();
  renderDiaryPanels();
  setNetworkState("Loading your movie desk...");

  await fetchGenres();
  await hydrateProfileMovies();

  if (elements.discoverSections) {
    await fetchDiscover();
  }

  if (elements.recommendationGrid || isInsightsPage()) {
    await refreshRecommendations();
  }

  if (isInsightsPage()) {
    renderInsights();
  }

  if (!elements.discoverSections && !elements.recommendationGrid && !isInsightsPage()) {
    setNetworkState("Ready");
  }
}

function bindEvents() {
  if (elements.searchForm) {
    elements.searchForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const query = elements.searchInput.value.trim();
      if (!query) {
        if (elements.searchStatus) {
          elements.searchStatus.textContent = "Enter a movie title to search.";
        }
        return;
      }

      await searchMovies(query);
    });
  }

  if (elements.refreshRecommendations) {
    elements.refreshRecommendations.addEventListener("click", refreshRecommendations);
  }

  if (elements.resetProfile) {
    elements.resetProfile.addEventListener("click", resetProfile);
  }

  if (elements.closeDialog && elements.dialog) {
    elements.closeDialog.addEventListener("click", () => elements.dialog.close());
    elements.dialog.addEventListener("click", (event) => {
      if (event.target === elements.dialog) {
        elements.dialog.close();
      }
    });
  }
}

function setActiveNav() {
  document.querySelectorAll("[data-nav]").forEach((link) => {
    if (link.dataset.nav === state.page) {
      link.classList.add("nav-active");
    }
  });
}

async function fetchGenres() {
  try {
    const data = await apiFetch("/api/genres");
    state.genreMap = new Map((data.genres || []).map((genre) => [genre.id, genre.name]));
  } catch (error) {
    console.error("Failed to load genres", error);
    setNetworkState("Could not load genres.");
  }
}

async function hydrateProfileMovies() {
  const ids = Array.from(
    new Set([
      ...state.profile.watchedIds,
      ...state.profile.watchlistIds,
      ...state.profile.favoriteIds,
      ...Object.keys(state.profile.ratings),
    ])
  ).filter((id) => !state.movieIndex.has(String(id)));

  if (!ids.length) {
    return;
  }

  try {
    const details = await Promise.all(ids.slice(0, 20).map((id) => apiFetch(`/api/movies/${id}`)));
    for (const entry of details) {
      if (entry.movie) {
        indexMovies([entry.movie, ...(entry.movie.similar || []), ...(entry.movie.recommendations || [])]);
      }
    }
  } catch (error) {
    console.error("Failed to hydrate saved movie details", error);
  }
}

async function fetchDiscover() {
  if (!elements.discoverSections) {
    return;
  }

  setLoading(elements.discoverSections, "Pulling live discovery shelves...");

  try {
    const data = await apiFetch("/api/discover/home");
    state.discoverSections = data.sections || [];
    for (const section of state.discoverSections) {
      indexMovies(section.movies);
    }
    renderDiscover();
    setNetworkState("Discover page updated.");
  } catch (error) {
    console.error("Failed to load discover feed", error);
    elements.discoverSections.innerHTML = renderEmpty(
      "The live catalog is unavailable. Check your MOVIE_API_KEY and try again."
    );
    setNetworkState("Discover feed failed to load.");
  }
}

async function searchMovies(query) {
  state.lastSearchQuery = query;
  if (elements.searchStatus) {
    elements.searchStatus.textContent = `Searching for "${query}"...`;
  }
  if (elements.searchResults) {
    setLoading(elements.searchResults, "Searching the catalog...");
  }

  try {
    const data = await apiFetch(`/api/movies/search?q=${encodeURIComponent(query)}`);
    state.searchResults = data.movies || [];
    indexMovies(state.searchResults);
    if (elements.searchStatus) {
      elements.searchStatus.textContent =
        data.totalResults > 0
          ? `Found ${data.totalResults} result${data.totalResults === 1 ? "" : "s"} for "${query}".`
          : `No results found for "${query}".`;
    }
    if (elements.searchResults) {
      renderMovieGrid(elements.searchResults, state.searchResults);
    }
    setNetworkState(`Search finished for "${query}".`);
  } catch (error) {
    console.error("Search failed", error);
    if (elements.searchStatus) {
      elements.searchStatus.textContent = "Search failed. Please check your server configuration.";
    }
    if (elements.searchResults) {
      elements.searchResults.innerHTML = "";
    }
    setNetworkState("Search failed.");
  }
}

async function refreshRecommendations() {
  if (elements.recommendationSections) {
    setLoading(elements.recommendationSections, "Building recommendation shelves...");
  }
  if (elements.recommendationGrid) {
    setLoading(elements.recommendationGrid, "Scoring fresh recommendations...");
  }
  if (elements.recommendationStatus) {
    elements.recommendationStatus.textContent = "Updating recommendations...";
  }
  if (elements.insightsStatus) {
    elements.insightsStatus.textContent = "Recomputing your recommendation profile.";
  }

  try {
    const data = await apiFetch("/api/recommendations/profile", {
      method: "POST",
      body: JSON.stringify(state.profile),
    });

    state.recommendationPayload = data;
    state.recommendations = data.movies || [];
    indexMovies(state.recommendations);

    if (elements.recommendationStatus) {
      elements.recommendationStatus.textContent =
        data.reasons && data.reasons.length
          ? data.reasons[0]
          : "Explore the catalog and rate films to keep this feed moving.";
    }

    if (elements.recommendationGrid) {
      renderMovieGrid(elements.recommendationGrid, state.recommendations);
    }
    if (elements.recommendationSections) {
      renderRecommendationSections(data.sections || []);
    }

    if (isInsightsPage()) {
      renderInsights();
    }

    setNetworkState("Recommendations updated.");
  } catch (error) {
    console.error("Recommendations failed", error);
    if (elements.recommendationStatus) {
      elements.recommendationStatus.textContent =
        "Recommendations are unavailable right now. Check your MOVIE_API_KEY and retry.";
    }
    if (elements.recommendationGrid) {
      elements.recommendationGrid.innerHTML = "";
    }
    if (elements.recommendationSections) {
      elements.recommendationSections.innerHTML = "";
    }
    if (elements.insightsStatus) {
      elements.insightsStatus.textContent = "Could not compute your recommendation profile right now.";
    }
    setNetworkState("Recommendations failed to load.");
  }
}

function renderDiscover() {
  if (!elements.discoverSections) {
    return;
  }

  elements.discoverSections.innerHTML = "";

  for (const section of state.discoverSections) {
    elements.discoverSections.appendChild(renderShelfSection(section, "row-strip"));
  }
}

function renderMovieGrid(container, movies) {
  if (!container) {
    return;
  }

  container.innerHTML = "";
  if (!movies || movies.length === 0) {
    container.innerHTML = renderEmpty("Nothing to show here yet.");
    return;
  }

  for (const movie of movies) {
    const fragment = elements.template.content.cloneNode(true);
    const card = fragment.querySelector(".movie-card");
    const posterButton = fragment.querySelector(".poster-button");
    const posterImage = fragment.querySelector(".poster-image");
    const yearTag = fragment.querySelector(".movie-year-tag");
    const scoreTag = fragment.querySelector(".movie-score-tag");
    const title = fragment.querySelector(".movie-title");
    const meta = fragment.querySelector(".movie-meta");
    const reason = fragment.querySelector(".movie-reason");
    const watchButton = fragment.querySelector(".action-watch");
    const watchlistButton = fragment.querySelector(".action-watchlist");
    const favoriteButton = fragment.querySelector(".action-favorite");
    const ratingRow = fragment.querySelector(".rating-row");

    posterImage.src = movie.posterUrl || placeholderPoster(movie.title);
    posterImage.alt = `${movie.title} poster`;
    posterImage.loading = "lazy";
    yearTag.textContent = movie.year || "TBA";
    scoreTag.textContent = movie.ratingAverage ? `TMDB ${movie.ratingAverage}` : "";
    title.textContent = movie.title;
    meta.textContent = buildMovieMeta(movie);
    reason.textContent = buildCardReason(movie);

    posterButton.addEventListener("click", () => openMovieDialog(movie.id));

    bindToggle(watchButton, hasId(state.profile.watchedIds, movie.id), "active", async () => {
      await toggleWatched(movie.id);
    });
    bindToggle(watchlistButton, hasId(state.profile.watchlistIds, movie.id), "active", async () => {
      await toggleWatchlist(movie.id);
    });
    bindToggle(
      favoriteButton,
      hasId(state.profile.favoriteIds, movie.id),
      "favorite-active",
      async () => {
        await toggleFavorite(movie.id);
      }
    );

    ratingRow.appendChild(createRatingStars(movie.id));
    container.appendChild(card);
  }
}

function bindToggle(element, active, className, onClick) {
  element.classList.toggle(className, active);
  if (element.classList.contains("action-favorite-icon")) {
    element.textContent = active ? "♥" : "♡";
  }
  element.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopPropagation();
    element.classList.add("button-busy");
    try {
      await onClick();
      if (element.classList.contains("action-favorite-icon")) {
        element.textContent = element.classList.contains(className) ? "♥" : "♡";
      }
    } finally {
      element.classList.remove("button-busy");
    }
  });
}

function createRatingStars(movieId) {
  const wrapper = document.createElement("div");
  wrapper.className = "rating-scale";
  const currentRating = Number(state.profile.ratings[movieId] || 0);

  for (let rating = 1; rating <= 5; rating += 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "rating-pill";
    if (rating <= currentRating) {
      button.classList.add("active");
    }
    button.textContent = rating;
    button.title = `Rate ${rating}/5`;
    button.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.classList.add("button-busy");
      try {
        await setRating(movieId, rating);
      } finally {
        button.classList.remove("button-busy");
      }
    });
    wrapper.appendChild(button);
  }

  return wrapper;
}

async function openMovieDialog(movieId) {
  if (!elements.dialog || !elements.dialogContent) {
    return;
  }

  elements.dialogContent.innerHTML = `<div class="dialog-loading">${renderLoadingNote("Loading movie details...")}</div>`;
  elements.dialog.showModal();
  setNetworkState("Loading movie details...");

  try {
    const data = await apiFetch(`/api/movies/${movieId}`);
    const movie = data.movie;
    indexMovies([movie, ...(movie.similar || []), ...(movie.recommendations || [])]);
    elements.dialogContent.innerHTML = buildDialogHtml(movie);
    bindDialogActions(movie);
    setNetworkState(`Opened ${movie.title}.`);
  } catch (error) {
    console.error("Failed to load movie details", error);
    elements.dialogContent.innerHTML = renderEmpty("Could not load movie details.");
    setNetworkState("Movie details failed to load.");
  }
}

function bindDialogActions(movie) {
  const watchButton = document.getElementById("dialog-watch");
  const watchlistButton = document.getElementById("dialog-watchlist");
  const favoriteButton = document.getElementById("dialog-favorite");
  const ratingContainer = document.getElementById("dialog-rating");

  if (!watchButton || !watchlistButton || !favoriteButton || !ratingContainer) {
    return;
  }

  watchButton.classList.toggle("active", hasId(state.profile.watchedIds, movie.id));
  watchlistButton.classList.toggle("active", hasId(state.profile.watchlistIds, movie.id));
  favoriteButton.classList.toggle("favorite-active", hasId(state.profile.favoriteIds, movie.id));
  favoriteButton.textContent = hasId(state.profile.favoriteIds, movie.id) ? "♥" : "♡";

  watchButton.addEventListener("click", async () => {
    await toggleWatched(movie.id);
    await openMovieDialog(movie.id);
  });

  watchlistButton.addEventListener("click", async () => {
    await toggleWatchlist(movie.id);
    await openMovieDialog(movie.id);
  });

  favoriteButton.addEventListener("click", async () => {
    await toggleFavorite(movie.id);
    await openMovieDialog(movie.id);
  });

  ratingContainer.appendChild(createRatingStars(movie.id));

  elements.dialogContent.querySelectorAll("[data-similar-id]").forEach((button) => {
    button.addEventListener("click", async () => {
      await openMovieDialog(button.dataset.similarId);
    });
  });
}

function buildDialogHtml(movie) {
  const genres = (movie.genres || [])
    .map((genre) => `<span class="badge">${escapeHtml(genre)}</span>`)
    .join("");
  const cast = (movie.cast || [])
    .map(
      (person) => `
        <div class="cast-card">
          <strong>${escapeHtml(person.name)}</strong>
          <div class="dialog-subline">${escapeHtml(person.character || person.job || "")}</div>
        </div>
      `
    )
    .join("");
  const similar = (movie.recommendations || movie.similar || [])
    .slice(0, 8)
    .map(
      (item) => `
        <button class="poster-button" type="button" data-similar-id="${item.id}">
          <img class="poster-image" src="${item.posterUrl || placeholderPoster(item.title)}" alt="${escapeHtml(item.title)} poster">
        </button>
      `
    )
    .join("");

  return `
    <section class="dialog-hero">
      <img class="dialog-poster" src="${movie.posterUrl || placeholderPoster(movie.title)}" alt="${escapeHtml(movie.title)} poster">
      <div class="dialog-content">
        <div>
          <h3 class="dialog-title">${escapeHtml(movie.title)}</h3>
          <p class="dialog-subline">${escapeHtml(buildMovieMeta(movie))}</p>
        </div>
        <div class="detail-row">${genres}</div>
        <p>${escapeHtml(movie.tagline || movie.overview)}</p>
        ${
          movie.seedTitles && movie.seedTitles.length
            ? `<div class="detail-row">${movie.seedTitles
                .slice(0, 3)
                .map((title) => `<span class="badge">Seed: ${escapeHtml(title)}</span>`)
                .join("")}</div>`
            : ""
        }
        <div class="detail-row">
          <button id="dialog-watch" class="chip" type="button">Watched</button>
          <button id="dialog-watchlist" class="chip" type="button">Watchlist</button>
          <button id="dialog-favorite" class="chip action-favorite-icon" type="button" aria-label="Favorite" title="Favorite">♡</button>
          <div id="dialog-rating"></div>
        </div>
        <div>
          <p class="eyebrow">Cast & Crew</p>
          <div class="cast-list">${cast || renderEmpty("No cast details available.")}</div>
        </div>
        <div>
          <p class="eyebrow">You May Also Like</p>
          <div class="similar-grid">${similar || renderEmpty("No similar titles available.")}</div>
        </div>
      </div>
    </section>
  `;
}

async function toggleWatched(movieId) {
  const watched = new Set(state.profile.watchedIds);
  let action;

  if (watched.has(movieId)) {
    watched.delete(movieId);
    action = "Removed from watched";
  } else {
    watched.add(movieId);
    action = "Marked as watched";
  }

  state.profile.watchedIds = Array.from(watched);
  addActivity(movieId, action);
  await persistAndRender(action);
}

async function toggleWatchlist(movieId) {
  const watchlist = new Set(state.profile.watchlistIds);
  let action;

  if (watchlist.has(movieId)) {
    watchlist.delete(movieId);
    action = "Removed from watchlist";
  } else {
    watchlist.add(movieId);
    action = "Added to watchlist";
  }

  state.profile.watchlistIds = Array.from(watchlist);
  addActivity(movieId, action);
  await persistAndRender(action);
}

async function toggleFavorite(movieId) {
  if (!hasId(state.profile.watchedIds, movieId) && !(state.profile.ratings[movieId] >= 1)) {
    const message = "Favorite requires a watched or rated movie.";
    addActivity(movieId, message);
    renderDiaryPanels();
    showToast(message, "warning");
    return;
  }

  const favorites = new Set(state.profile.favoriteIds);
  let action;

  if (favorites.has(movieId)) {
    favorites.delete(movieId);
    action = "Removed from favorites";
  } else {
    favorites.add(movieId);
    action = "Added to favorites";
  }

  state.profile.favoriteIds = Array.from(favorites);
  addActivity(movieId, action);
  await persistAndRender(action);
}

async function setRating(movieId, rating) {
  state.profile.ratings[movieId] = rating;
  if (!hasId(state.profile.watchedIds, movieId)) {
    state.profile.watchedIds.push(String(movieId));
  }
  const action = `Rated ${rating}/5`;
  addActivity(movieId, action);
  await persistAndRender(action);
}

function addActivity(movieId, action) {
  const movie = state.movieIndex.get(String(movieId));
  const title = movie ? movie.title : "Unknown movie";

  state.profile.activityLog.unshift({
    action,
    movieId: String(movieId),
    title,
    timestamp: new Date().toISOString(),
  });

  state.profile.activityLog = state.profile.activityLog.slice(0, 30);
}

async function persistAndRender(actionMessage) {
  saveProfile();
  renderProfileStats();
  renderDiaryPanels();

  if (elements.discoverSections) {
    renderDiscover();
  }
  if (elements.searchResults) {
    renderMovieGrid(elements.searchResults, state.searchResults);
  }
  if (elements.recommendationGrid) {
    renderMovieGrid(elements.recommendationGrid, state.recommendations);
  }
  if (elements.recommendationSections && state.recommendationPayload) {
    renderRecommendationSections(state.recommendationPayload.sections || []);
  }
  if (isInsightsPage()) {
    renderInsights();
  }

  showToast(actionMessage, "success");

  if (elements.recommendationGrid || isInsightsPage()) {
    await refreshRecommendations();
  }
}

function renderProfileStats() {
  setText("stat-watched", state.profile.watchedIds.length);
  setText("stat-watchlist", state.profile.watchlistIds.length);
  setText("stat-favorites", state.profile.favoriteIds.length);
  setText("stat-rated", Object.keys(state.profile.ratings).length);
}

function renderDiaryPanels() {
  renderActivity();
  renderMiniGrid(elements.watchlistGrid, state.profile.watchlistIds);
  renderMiniGrid(elements.favoritesGrid, state.profile.favoriteIds);
}

function renderActivity() {
  if (!elements.activityLog) {
    return;
  }

  if (!state.profile.activityLog.length) {
    elements.activityLog.innerHTML = renderEmpty("Your movie diary is empty. Start rating films.");
    return;
  }

  elements.activityLog.innerHTML = state.profile.activityLog
    .map(
      (item) => `
        <div class="activity-item">
          <strong>${escapeHtml(item.title)}</strong>
          <div class="activity-meta">${escapeHtml(item.action)}</div>
          <div class="activity-meta">${new Date(item.timestamp).toLocaleString()}</div>
        </div>
      `
    )
    .join("");
}

function renderMiniGrid(container, ids) {
  if (!container) {
    return;
  }

  container.innerHTML = "";

  if (!ids.length) {
    container.innerHTML = renderEmpty("Nothing here yet.");
    return;
  }

  const movies = ids
    .map((id) => state.movieIndex.get(String(id)))
    .filter(Boolean)
    .slice(0, 12);

  if (!movies.length) {
    container.innerHTML = renderEmpty("Browse a few titles and this section will fill in.");
    return;
  }

  renderMovieGrid(container, movies);
}

function renderInsights() {
  if (!isInsightsPage()) {
    return;
  }

  const profileStats = state.recommendationPayload?.profileSummary
    ? buildBackendInsightView(state.recommendationPayload.profileSummary)
    : buildProfileInsights();

  if (elements.insightsStatus) {
    elements.insightsStatus.textContent = profileStats.summary;
  }

  if (elements.insightGenres) {
    elements.insightGenres.innerHTML = profileStats.topGenres.length
      ? profileStats.topGenres
          .map(
            (item) => `
              <div class="genre-bar">
                <div class="genre-bar-head">
                  <strong>${escapeHtml(item.name)}</strong>
                  <span>${item.score.toFixed(1)}</span>
                </div>
                <div class="genre-bar-track">
                  <span class="genre-bar-fill" style="width: ${item.width}%"></span>
                </div>
              </div>
            `
          )
          .join("")
      : renderEmpty("Rate and save a few movies to reveal your top genres.");
  }

  if (elements.insightSeeds) {
    elements.insightSeeds.innerHTML = profileStats.seeds.length
      ? profileStats.seeds
          .map(
            (seed) => `
              <div class="seed-item">
                <strong>${escapeHtml(seed.title)}</strong>
                <div class="activity-meta">${escapeHtml(seed.reason)}</div>
                <div class="seed-weight">Seed weight ${seed.weight.toFixed(1)}</div>
              </div>
            `
          )
          .join("")
      : renderEmpty("No seed movies yet. Ratings of 4 or 5 create the strongest seeds.");
  }

  if (elements.insightScore) {
    elements.insightScore.innerHTML = `
      <div class="score-chip">High rating seeds: ${profileStats.highRatingCount}</div>
      <div class="score-chip">Favorites: ${profileStats.counts.favorites}</div>
      <div class="score-chip">Watched: ${profileStats.counts.watched}</div>
      <div class="score-chip">Watchlist taste cues: ${profileStats.counts.watchlist}</div>
      <div class="score-chip">Rated titles: ${profileStats.counts.rated}</div>
      <p class="status-message">
        Recommendations now blend high ratings, mid-strength ratings, favorites, recent watches, watchlist intent,
        dominant genres, popularity quality, and recency. Watched titles are filtered out from the final list.
      </p>
    `;
  }

  if (elements.insightPreview) {
    renderMovieGrid(elements.insightPreview, state.recommendations.slice(0, 6));
  }
}

function buildProfileInsights() {
  const genreScores = new Map();
  const weightsByMovie = new Map();
  let highRatingCount = 0;

  for (const id of state.profile.watchedIds) {
    weightsByMovie.set(String(id), Math.max(weightsByMovie.get(String(id)) || 0, 1.5));
  }

  for (const id of state.profile.watchlistIds) {
    weightsByMovie.set(String(id), Math.max(weightsByMovie.get(String(id)) || 0, 1.0));
  }

  for (const id of state.profile.favoriteIds) {
    weightsByMovie.set(String(id), Math.max(weightsByMovie.get(String(id)) || 0, 3.5));
  }

  Object.entries(state.profile.ratings).forEach(([id, rating]) => {
    const weight = rating >= 4 ? 2 + rating / 2 : 1 + rating / 2;
    weightsByMovie.set(String(id), Math.max(weightsByMovie.get(String(id)) || 0, weight));
    if (rating >= 4) {
      highRatingCount += 1;
    }
  });

  for (const [movieId, weight] of weightsByMovie.entries()) {
    const movie = state.movieIndex.get(movieId);
    if (!movie) {
      continue;
    }

    const genres = Array.isArray(movie.genreIds)
      ? movie.genreIds.map((id) => state.genreMap.get(id)).filter(Boolean)
      : Array.isArray(movie.genres)
        ? movie.genres
        : [];

    genres.forEach((genre) => {
      genreScores.set(genre, (genreScores.get(genre) || 0) + weight);
    });
  }

  const topGenres = Array.from(genreScores.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, score], index, list) => ({
      name,
      score,
      width: Math.max(22, Math.round((score / (list[0][1] || 1)) * 100)),
    }));

  const seeds = buildSeedDetails();

  return {
    counts: profileCountsFromClient(),
    highRatingCount,
    seeds,
    topGenres,
    summary:
      seeds.length > 0
        ? `Your strongest signals come from ${seeds.length} seed movie${seeds.length === 1 ? "" : "s"} and ${topGenres.length} dominant genre trend${topGenres.length === 1 ? "" : "s"}.`
        : "You do not have enough ratings or saved activity yet. Search and rate a few movies to build the profile.",
  };
}

function buildBackendInsightView(summary) {
  const topGenres = Array.isArray(summary.topGenres)
    ? summary.topGenres.map((genre, index, list) => ({
        name: genre.name,
        score: genre.score,
        width: Math.max(22, Math.round((genre.score / (list[0]?.score || 1)) * 100)),
      }))
    : [];

  const seeds = Array.isArray(summary.topSeeds)
    ? summary.topSeeds.map((seed) => ({
        title: seed.title,
        reason: seed.reason,
        weight: seed.weight,
      }))
    : [];

  return {
    counts: summary.counts || profileCountsFromClient(),
    highRatingCount: seeds.filter((seed) => seed.weight >= 4).length,
    seeds,
    summary:
      seeds.length > 0
        ? `Your strongest signals come from ${seeds.length} backend-ranked seed movie${seeds.length === 1 ? "" : "s"} and ${topGenres.length} dominant genre trend${topGenres.length === 1 ? "" : "s"}.`
        : "You do not have enough ratings or saved activity yet. Search and rate a few movies to build the profile.",
    topGenres,
  };
}

function profileCountsFromClient() {
  return {
    favorites: state.profile.favoriteIds.length,
    rated: Object.keys(state.profile.ratings).length,
    watched: state.profile.watchedIds.length,
    watchlist: state.profile.watchlistIds.length,
  };
}

function buildSeedDetails() {
  const seeds = [];

  for (const [id, rating] of Object.entries(state.profile.ratings)) {
    if (rating >= 4) {
      seeds.push({
        id,
        title: getMovieTitle(id),
        weight: 2 + rating / 2,
        reason: `High rating (${rating}/5) makes this a strong seed.`,
      });
    }
  }

  for (const id of state.profile.favoriteIds) {
    if (!seeds.find((seed) => seed.id === String(id))) {
      seeds.push({
        id: String(id),
        title: getMovieTitle(id),
        weight: 3.5,
        reason: "Favorites push similar titles higher.",
      });
    }
  }

  for (const id of state.profile.watchlistIds.slice(0, 5)) {
    if (!seeds.find((seed) => seed.id === String(id))) {
      seeds.push({
        id: String(id),
        title: getMovieTitle(id),
        weight: 1.5,
        reason: "Watchlist choices inform your taste direction.",
      });
    }
  }

  for (const id of state.profile.watchedIds.slice(-5).reverse()) {
    if (!seeds.find((seed) => seed.id === String(id))) {
      seeds.push({
        id: String(id),
        title: getMovieTitle(id),
        weight: 1.0,
        reason: "Recent watches add short-term momentum.",
      });
    }
  }

  return seeds.slice(0, 8);
}

function getMovieTitle(id) {
  return state.movieIndex.get(String(id))?.title || "Saved movie";
}

function resetProfile() {
  state.profile = createEmptyProfile();
  saveProfile();
  state.recommendationPayload = null;
  state.recommendations = [];
  renderProfileStats();
  renderDiaryPanels();

  if (elements.searchResults) {
    state.searchResults = [];
    elements.searchResults.innerHTML = renderEmpty("Search for a title to start adding it to your profile.");
  }
  if (elements.recommendationGrid) {
    elements.recommendationGrid.innerHTML = renderEmpty("Rate a few movies to start seeing recommendations.");
  }
  if (elements.recommendationSections) {
    elements.recommendationSections.innerHTML = "";
  }
  if (isInsightsPage()) {
    renderInsights();
  }
  showToast("Profile reset.", "warning");
  setNetworkState("Profile reset.");
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) {
      return createEmptyProfile();
    }

    const parsed = JSON.parse(raw);
    return {
      watchedIds: Array.isArray(parsed.watchedIds) ? parsed.watchedIds.map(String) : [],
      watchlistIds: Array.isArray(parsed.watchlistIds) ? parsed.watchlistIds.map(String) : [],
      favoriteIds: Array.isArray(parsed.favoriteIds) ? parsed.favoriteIds.map(String) : [],
      ratings: parsed.ratings && typeof parsed.ratings === "object" ? parsed.ratings : {},
      activityLog: Array.isArray(parsed.activityLog) ? parsed.activityLog : [],
    };
  } catch (error) {
    console.error("Failed to read profile", error);
    return createEmptyProfile();
  }
}

function createEmptyProfile() {
  return {
    watchedIds: [],
    watchlistIds: [],
    favoriteIds: [],
    ratings: {},
    activityLog: [],
  };
}

function saveProfile() {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile));
}

function indexMovies(movies) {
  for (const movie of movies || []) {
    if (movie && movie.id) {
      state.movieIndex.set(String(movie.id), movie);
    }
  }
}

function hasId(collection, movieId) {
  return collection.includes(String(movieId));
}

function buildMovieMeta(movie) {
  const parts = [movie.year || "TBA"];

  if (movie.ratingAverage) {
    parts.push(`TMDB ${movie.ratingAverage}`);
  }

  const genres = Array.isArray(movie.genreIds)
    ? movie.genreIds.slice(0, 2).map((id) => state.genreMap.get(id)).filter(Boolean)
    : Array.isArray(movie.genres)
      ? movie.genres.slice(0, 2)
      : [];

  if (genres.length) {
    parts.push(genres.join(" • "));
  }

  if (movie.runtime) {
    parts.push(`${movie.runtime} min`);
  }

  return parts.join(" • ");
}

async function apiFetch(url, options = {}) {
  startBusy();

  try {
    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
      },
      ...options,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || data.error || "Request failed");
    }
    return data;
  } finally {
    finishBusy();
  }
}

function startBusy() {
  state.loadingCount += 1;
  setNetworkState("Working...");
}

function finishBusy() {
  state.loadingCount = Math.max(0, state.loadingCount - 1);
  if (state.loadingCount === 0 && elements.networkPill?.textContent === "Working...") {
    setNetworkState("Ready");
  }
}

function setNetworkState(message) {
  if (elements.networkPill) {
    elements.networkPill.textContent = message;
    elements.networkPill.classList.toggle("network-pill-busy", message === "Working...");
  }
}

function setLoading(container, message) {
  container.innerHTML = `
    <div class="loading-note">${renderLoadingNote(message)}</div>
    <div class="loading-grid">
      ${Array.from({ length: 6 }, () => `
        <div class="skeleton-card">
          <div class="skeleton-poster"></div>
          <div class="skeleton-line skeleton-line-lg"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-line skeleton-line-sm"></div>
        </div>
      `).join("")}
    </div>
  `;
}

function renderRecommendationSections(sections) {
  if (!elements.recommendationSections) {
    return;
  }

  elements.recommendationSections.innerHTML = "";

  if (!sections.length) {
    return;
  }

  for (const section of sections) {
    elements.recommendationSections.appendChild(
      renderShelfSection(section, "row-strip row-strip-large")
    );
  }
}

function renderShelfSection(section, rowClassName) {
  const wrapper = document.createElement("section");
  wrapper.className = "discover-row recommendation-row";

  const totalMovies = Array.isArray(section.movies) ? section.movies.length : 0;
  const initialLimit = 4;
  let expanded = false;

  wrapper.innerHTML = `
    <div class="row-header">
      <div>
        <h4>${escapeHtml(section.title)}</h4>
        ${section.reason ? `<p class="status-message">${escapeHtml(section.reason)}</p>` : ""}
      </div>
      <span class="status-message">${totalMovies} movies</span>
    </div>
    <div class="${rowClassName}"></div>
    ${totalMovies > initialLimit ? '<div class="row-actions"><button type="button" class="button button-secondary shelf-toggle">Show More</button></div>' : ""}
  `;

  const row = wrapper.querySelector(`.${rowClassName.split(" ")[0]}`);
  const toggleButton = wrapper.querySelector(".shelf-toggle");

  const renderCurrentShelf = () => {
    const visibleMovies = expanded ? section.movies : section.movies.slice(0, initialLimit);
    renderMovieGrid(row, visibleMovies);

    if (toggleButton) {
      toggleButton.textContent = expanded ? "Show Less" : "Show More";
    }
  };

  renderCurrentShelf();

  if (toggleButton) {
    toggleButton.addEventListener("click", () => {
      expanded = !expanded;
      renderCurrentShelf();
    });
  }

  return wrapper;
}

function renderLoadingNote(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function showToast(message, tone) {
  if (!elements.toast) {
    return;
  }

  elements.toast.textContent = message;
  elements.toast.className = `toast toast-visible toast-${tone || "info"}`;

  clearTimeout(showToast.timeoutId);
  showToast.timeoutId = setTimeout(() => {
    elements.toast.className = "toast";
  }, 2200);
}

function renderEmpty(message) {
  return `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function placeholderPoster(title) {
  return `https://placehold.co/600x900/f7e9bc/22312a?text=${encodeURIComponent(title)}`;
}

function buildCardReason(movie) {
  const parts = [];
  if (movie.reason) {
    parts.push(movie.reason);
  }
  if (Array.isArray(movie.matchedGenres) && movie.matchedGenres.length) {
    parts.push(`Matched: ${movie.matchedGenres.slice(0, 2).join(", ")}`);
  }
  if (Array.isArray(movie.seedTitles) && movie.seedTitles.length) {
    parts.push(`From: ${movie.seedTitles.slice(0, 2).join(", ")}`);
  }
  return parts.join(" ");
}


function setText(id, value) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = value;
  }
}

function isInsightsPage() {
  return state.page === "insights";
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
