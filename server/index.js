const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

loadEnv();

const PORT = Number(process.env.PORT || 5000);
const HOST = process.env.HOST || "127.0.0.1";
const MOVIE_API_KEY = process.env.MOVIE_API_KEY || "";
const MOVIE_API_BASE_URL = (
  process.env.MOVIE_API_BASE_URL || "https://api.themoviedb.org/3"
).replace(/\/+$/, "");
const ROOT_DIR = path.join(__dirname, "..");
const STATIC_DIR = path.join(__dirname, "..", "public");
const CACHE_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 12000;
const FETCH_RETRY_COUNT = 3;
const cache = new Map();

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
};

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const pathname = url.pathname;

    if (pathname.startsWith("/api/")) {
      return await handleApiRequest(req, res, url);
    }

    return serveStatic(req, res, pathname);
  } catch (error) {
    if (error && error.isUpstreamServiceError) {
      console.error("Movie provider error:", error.message);
      return sendJson(res, error.statusCode || 502, {
        error: "Movie provider unavailable",
        message:
          "The movie catalog service is temporarily unavailable. Please retry in a moment.",
      });
    }

    console.error("Unhandled server error:", error);
    return sendJson(res, 500, {
      error: "Internal server error",
      message: "Something went wrong while handling the request.",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Cinematic Discoveries server running on http://${HOST}:${PORT}`);
  if (!MOVIE_API_KEY) {
    console.warn("MOVIE_API_KEY is not configured. API routes will return a setup error.");
  }
});

async function handleApiRequest(req, res, url) {
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/health") {
    return sendJson(res, 200, {
      ok: true,
      service: "cinematic-discoveries",
      date: new Date().toISOString(),
      movieApiConfigured: Boolean(MOVIE_API_KEY),
    });
  }

  if (!MOVIE_API_KEY) {
    return sendJson(res, 503, {
      error: "Movie provider is not configured.",
      message: "Set MOVIE_API_KEY in your environment or .env file.",
    });
  }

  if (req.method === "GET" && pathname === "/api/discover/home") {
    return handleDiscoverHome(res);
  }

  if (req.method === "GET" && pathname === "/api/genres") {
    return handleGenres(res);
  }

  if (req.method === "GET" && pathname === "/api/movies/search") {
    return handleSearch(res, url);
  }

  if (req.method === "POST" && pathname === "/api/recommendations/profile") {
    const body = await readJsonBody(req);
    return handleProfileRecommendations(res, body);
  }

  const similarMatch = pathname.match(/^\/api\/movies\/([^/]+)\/similar$/);
  if (req.method === "GET" && similarMatch) {
    return handleSimilar(res, similarMatch[1], url);
  }

  const movieMatch = pathname.match(/^\/api\/movies\/([^/]+)$/);
  if (req.method === "GET" && movieMatch) {
    return handleMovieDetails(res, movieMatch[1]);
  }

  return sendJson(res, 404, {
    error: "Not found",
    message: "The requested API route does not exist.",
  });
}

async function handleDiscoverHome(res) {
  const [trending, popular, nowPlaying, upcoming, topRated] = await Promise.all([
    fetchMovieApi("/trending/movie/week"),
    fetchMovieApi("/movie/popular"),
    fetchMovieApi("/movie/now_playing"),
    fetchMovieApi("/movie/upcoming"),
    fetchMovieApi("/movie/top_rated"),
  ]);

  return sendJson(res, 200, {
    sections: [
      createSection("Trending This Week", "trending", trending.results),
      createSection("Popular Right Now", "popular", popular.results),
      createSection("Now Playing", "now-playing", nowPlaying.results),
      createSection("Upcoming Releases", "upcoming", upcoming.results),
      createSection("Top Rated Picks", "top-rated", topRated.results),
    ],
  });
}

async function handleGenres(res) {
  const data = await fetchMovieApi("/genre/movie/list");
  return sendJson(res, 200, {
    genres: (data.genres || []).map((genre) => ({
      id: genre.id,
      name: genre.name,
    })),
  });
}

async function handleSearch(res, url) {
  const search = (url.searchParams.get("q") || "").trim();
  const page = clampNumber(url.searchParams.get("page"), 1, 1, 20);

  if (!search) {
    return sendJson(res, 400, {
      error: "Missing query",
      message: "The search parameter q is required.",
    });
  }

  const data = await fetchMovieApi("/search/movie", {
    query: search,
    page,
    include_adult: "false",
  });

  return sendJson(res, 200, {
    page: data.page || page,
    totalPages: data.total_pages || 0,
    totalResults: data.total_results || 0,
    movies: normalizeMovies(data.results || []),
  });
}

async function handleMovieDetails(res, movieId) {
  const data = await fetchMovieApi(`/movie/${encodeURIComponent(movieId)}`, {
    append_to_response: "credits,images,similar,recommendations",
    include_image_language: "en,null",
  });

  return sendJson(res, 200, {
    movie: normalizeMovieDetails(data),
  });
}

async function handleSimilar(res, movieId, url) {
  const page = clampNumber(url.searchParams.get("page"), 1, 1, 10);
  const data = await fetchMovieApi(`/movie/${encodeURIComponent(movieId)}/similar`, {
    page,
  });

  return sendJson(res, 200, {
    movieId,
    movies: normalizeMovies(data.results || []),
  });
}

async function handleProfileRecommendations(res, body) {
  const profile = normalizeProfile(body || {});
  const seedIds = buildSeedIds(profile);

  if (seedIds.length === 0) {
    const [trending, popular, topRated] = await Promise.all([
      fetchMovieApi("/trending/movie/week"),
      fetchMovieApi("/movie/popular"),
      fetchMovieApi("/movie/top_rated"),
    ]);
    return sendJson(res, 200, {
      reasons: ["Rate a few movies to sharpen recommendations."],
      profileSummary: {
        counts: profileCounts(profile),
        topGenres: [],
        topSeeds: [],
      },
      sections: [
        createSection("Trending For Everyone", "trending-fallback", trending.results),
        createSection("Popular Crowd Picks", "popular-fallback", popular.results),
        createSection("Top Rated To Start From", "top-rated-fallback", topRated.results),
      ],
      movies: normalizeMovies((trending.results || []).slice(0, 18)),
    });
  }

  const scored = new Map();
  const watched = new Set(profile.watchedIds.map(String));
  const sectionBuckets = new Map();
  const resolvedSeeds = [];
  const genreAffinity = new Map();
  const recencyYears = [];

  for (const seed of seedIds.slice(0, 8)) {
    const details = await fetchMovieApi(`/movie/${encodeURIComponent(seed.id)}`, {
      append_to_response: "similar,recommendations",
    });

    const seedDetail = {
      ...seed,
      title: details.title || "Saved movie",
      genreIds: Array.isArray(details.genres) ? details.genres.map((genre) => genre.id) : [],
      releaseYear: getYearNumber(details.release_date),
    };
    resolvedSeeds.push(seedDetail);

    seedDetail.genreIds.forEach((genreId) => {
      const genre = details.genres.find((entry) => entry.id === genreId);
      if (!genre) {
        return;
      }
      const existing = genreAffinity.get(genreId) || {
        id: genreId,
        name: genre.name,
        score: 0,
      };
      existing.score += seed.weight;
      genreAffinity.set(genreId, existing);
    });

    if (seedDetail.releaseYear) {
      recencyYears.push(seedDetail.releaseYear);
    }

    const recommendationSources = [
      {
        slug: "rated-highly",
        title: "Because You Rated Similar Movies Highly",
        weightMultiplier: 1.35,
        reason: `${seed.reason} and shares a similar audience.`,
        results: details.recommendations?.results || [],
      },
      {
        slug: "similar-taste",
        title: "More Like Your Best Movies",
        weightMultiplier: 1.0,
        reason: `${seed.reason} and matches genre or tone.`,
        results: details.similar?.results || [],
      },
    ];

    for (const source of recommendationSources) {
      addCandidatesFromSource({
        bucketTitle: source.title,
        bucketSlug: source.slug,
        bucketReason: source.reason,
        candidates: source.results,
        scored,
        watched,
        genreAffinity,
        seed: seedDetail,
        sourceWeight: source.weightMultiplier * seed.weight,
        sectionBuckets,
      });
    }
  }

  const topGenres = Array.from(genreAffinity.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  for (const genre of topGenres) {
    const discoverByGenre = await fetchMovieApi("/discover/movie", {
      with_genres: genre.id,
      include_adult: "false",
      sort_by: "popularity.desc",
      "vote_count.gte": 80,
      page: 1,
    });

    addCandidatesFromSource({
      bucketTitle: `Because You Keep Leaning Toward ${genre.name}`,
      bucketSlug: `genre-${genre.id}`,
      bucketReason: `You keep interacting with ${genre.name} films.`,
      candidates: discoverByGenre.results || [],
      scored,
      watched,
      genreAffinity,
      seed: {
        id: `genre-${genre.id}`,
        title: genre.name,
        weight: Math.max(1.5, genre.score / 2.2),
        genreIds: [genre.id],
      },
      sourceWeight: Math.max(1.4, genre.score / 2.6),
      sectionBuckets,
    });
  }

  const averageYear = recencyYears.length
    ? recencyYears.reduce((sum, year) => sum + year, 0) / recencyYears.length
    : null;

  if (averageYear && averageYear >= 2018) {
    const freshPicks = await fetchMovieApi("/discover/movie", {
      include_adult: "false",
      sort_by: "popularity.desc",
      "primary_release_date.gte": `${Math.max(2018, Math.floor(averageYear) - 1)}-01-01`,
      "vote_count.gte": 60,
      page: 1,
    });

    addCandidatesFromSource({
      bucketTitle: "Fresh Picks Matching Your Recent Era",
      bucketSlug: "recent-era",
      bucketReason: "Your activity leans toward newer releases.",
      candidates: freshPicks.results || [],
      scored,
      watched,
      genreAffinity,
      seed: {
        id: "recent-era",
        title: "Recent releases",
        weight: 1.6,
        genreIds: [],
      },
      sourceWeight: 1.8,
      sectionBuckets,
    });
  }

  const movies = Array.from(scored.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, 24)
    .map((entry) =>
      normalizeMovie(entry.movie, {
        matchedGenres: Array.from(entry.matchedGenres),
        reason: Array.from(entry.reasons)[0] || "",
        score: Number(entry.score.toFixed(2)),
        seedTitles: Array.from(entry.seedTitles),
        sourceBuckets: Array.from(entry.sourceBuckets),
      })
    );

  const sections = buildRecommendationSections(sectionBuckets, scored);

  return sendJson(res, 200, {
    reasons: resolvedSeeds.map((seed) => seed.reason),
    profileSummary: {
      counts: profileCounts(profile),
      topGenres: topGenres.map((genre) => ({
        id: genre.id,
        name: genre.name,
        score: Number(genre.score.toFixed(2)),
      })),
      topSeeds: resolvedSeeds.slice(0, 8).map((seed) => ({
        id: seed.id,
        title: seed.title,
        weight: Number(seed.weight.toFixed(2)),
        reason: seed.reason,
      })),
    },
    sections,
    movies,
  });
}

function normalizeProfile(body) {
  const ratings = body.ratings && typeof body.ratings === "object" ? body.ratings : {};

  return {
    watchedIds: sanitizeIdArray(body.watchedIds),
    watchlistIds: sanitizeIdArray(body.watchlistIds),
    favoriteIds: sanitizeIdArray(body.favoriteIds),
    ratings: Object.fromEntries(
      Object.entries(ratings)
        .map(([id, value]) => [String(id), Number(value)])
        .filter(([, value]) => Number.isFinite(value) && value >= 0)
    ),
  };
}

function buildSeedIds(profile) {
  const seeds = [];

  for (const [id, rating] of Object.entries(profile.ratings)) {
    if (rating >= 4) {
      seeds.push({
        id,
        weight: 2 + rating / 2,
        reason: `Because you rated this kind of movie ${rating}/5.`,
      });
    } else if (rating >= 2.5) {
      seeds.push({
        id,
        weight: 1 + rating / 3,
        reason: `Because you showed interest with a ${rating}/5 rating.`,
      });
    }
  }

  for (const id of profile.favoriteIds) {
    if (!seeds.find((seed) => seed.id === id)) {
      seeds.push({
        id,
        weight: 3.5,
        reason: "Because it matches films you marked as favorites.",
      });
    }
  }

  for (const id of profile.watchlistIds.slice(0, 5)) {
    if (!seeds.find((seed) => seed.id === id)) {
      seeds.push({
        id,
        weight: 1.5,
        reason: "Because it fits what you have been saving to your watchlist.",
      });
    }
  }

  for (const id of profile.watchedIds.slice(-5).reverse()) {
    if (!seeds.find((seed) => seed.id === id)) {
      seeds.push({
        id,
        weight: 1,
        reason: "Because it relates to your recent watches.",
      });
    }
  }

  return seeds;
}

function addCandidatesFromSource({
  bucketTitle,
  bucketSlug,
  bucketReason,
  candidates,
  scored,
  watched,
  genreAffinity,
  seed,
  sourceWeight,
  sectionBuckets,
}) {
  if (!sectionBuckets.has(bucketSlug)) {
    sectionBuckets.set(bucketSlug, {
      slug: bucketSlug,
      title: bucketTitle,
      reason: bucketReason,
      movieIds: new Set(),
    });
  }

  const bucket = sectionBuckets.get(bucketSlug);
  const profileGenreIds = new Set(Array.from(genreAffinity.keys()));

  for (const candidate of candidates) {
    const id = String(candidate.id);
    if (watched.has(id) || id === String(seed.id)) {
      continue;
    }

    const candidateGenreIds = Array.isArray(candidate.genre_ids) ? candidate.genre_ids : [];
    const overlapCount = candidateGenreIds.filter((genreId) => profileGenreIds.has(genreId)).length;
    const seedOverlap = candidateGenreIds.filter((genreId) => seed.genreIds.includes(genreId)).length;
    const recencyBoost = getYearNumber(candidate.release_date) >= 2020 ? 0.18 : 0;
    const qualityBoost = Math.min(Number(candidate.vote_average || 0) / 12, 0.85);
    const genreBoost = overlapCount * 0.9 + seedOverlap * 0.7;
    const totalScore =
      sourceWeight +
      popularityBoost(candidate) +
      qualityBoost +
      genreBoost +
      recencyBoost;

    const existing = scored.get(id) || {
      movie: candidate,
      matchedGenres: new Set(),
      reasons: new Set(),
      score: 0,
      seedTitles: new Set(),
      sourceBuckets: new Set(),
    };

    existing.score += totalScore;
    existing.reasons.add(bucketReason);
    existing.seedTitles.add(seed.title);
    existing.sourceBuckets.add(bucketSlug);
    candidateGenreIds.forEach((genreId) => {
      const genre = genreAffinity.get(genreId);
      if (genre) {
        existing.matchedGenres.add(genre.name);
      }
    });

    scored.set(id, existing);
    bucket.movieIds.add(id);
  }
}

function buildRecommendationSections(sectionBuckets, scored) {
  return Array.from(sectionBuckets.values())
    .map((bucket) => {
      const movies = Array.from(bucket.movieIds)
        .map((id) => scored.get(id))
        .filter(Boolean)
        .sort((a, b) => b.score - a.score)
        .slice(0, 12)
        .map((entry) =>
          normalizeMovie(entry.movie, {
            matchedGenres: Array.from(entry.matchedGenres),
            reason: bucket.reason,
            score: Number(entry.score.toFixed(2)),
            seedTitles: Array.from(entry.seedTitles),
            sourceBuckets: Array.from(entry.sourceBuckets),
          })
        );

      return {
        slug: bucket.slug,
        title: bucket.title,
        reason: bucket.reason,
        movies,
      };
    })
    .filter((section) => section.movies.length > 0)
    .slice(0, 5);
}

function profileCounts(profile) {
  return {
    favorites: profile.favoriteIds.length,
    rated: Object.keys(profile.ratings).length,
    watched: profile.watchedIds.length,
    watchlist: profile.watchlistIds.length,
  };
}

function sanitizeIdArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map(String).filter(Boolean);
}

function popularityBoost(movie) {
  const voteAverage = Number(movie.vote_average || 0);
  const popularity = Number(movie.popularity || 0);
  return Math.min(voteAverage / 10, 0.9) + Math.min(popularity / 500, 0.4);
}

async function fetchMovieApi(endpoint, params = {}) {
  const key = `${endpoint}?${JSON.stringify(params)}`;
  const cached = cache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const url = new URL(`${MOVIE_API_BASE_URL}${endpoint}`);
  url.searchParams.set("api_key", MOVIE_API_KEY);
  url.searchParams.set("language", "en-US");

  for (const [param, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(param, String(value));
    }
  }

  const data = await fetchMovieApiWithRetry(url);
  cache.set(key, {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return data;
}

async function fetchMovieApiWithRetry(url) {
  let lastError = null;

  for (let attempt = 1; attempt <= FETCH_RETRY_COUNT; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(url, {
        headers: {
          accept: "application/json",
        },
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        const message = await safeReadText(response);
        const error = new Error(`Movie API request failed with ${response.status}`);
        error.statusCode = response.status;
        error.details = message;
        error.isUpstreamServiceError = true;

        if (!shouldRetryStatus(response.status) || attempt === FETCH_RETRY_COUNT) {
          throw error;
        }

        lastError = error;
        await waitBeforeRetry(attempt);
        continue;
      }

      return await response.json();
    } catch (error) {
      clearTimeout(timeout);

      if (!isTransientFetchError(error) || attempt === FETCH_RETRY_COUNT) {
        error.isUpstreamServiceError = true;
        error.statusCode = error.statusCode || 502;
        throw error;
      }

      lastError = error;
      await waitBeforeRetry(attempt);
    }
  }

  if (lastError) {
    lastError.isUpstreamServiceError = true;
    lastError.statusCode = lastError.statusCode || 502;
    throw lastError;
  }

  const fallbackError = new Error("Movie provider request failed unexpectedly.");
  fallbackError.isUpstreamServiceError = true;
  fallbackError.statusCode = 502;
  throw fallbackError;
}

function shouldRetryStatus(statusCode) {
  return statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

function isTransientFetchError(error) {
  const code = error?.cause?.code || error?.code;
  return (
    error?.name === "AbortError" ||
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "UND_ERR_CONNECT_TIMEOUT" ||
    code === "UND_ERR_HEADERS_TIMEOUT" ||
    code === "UND_ERR_BODY_TIMEOUT" ||
    error?.message === "fetch failed"
  );
}

function waitBeforeRetry(attempt) {
  return new Promise((resolve) => {
    setTimeout(resolve, attempt * 350);
  });
}

function normalizeMovies(movies) {
  return movies.map((movie) => normalizeMovie(movie));
}

function normalizeMovie(movie, extra = {}) {
  const normalizedExtra =
    typeof extra === "string"
      ? { reason: extra }
      : extra && typeof extra === "object"
        ? extra
        : {};

  return {
    id: String(movie.id),
    title: movie.title || movie.name || "Untitled",
    year: getYear(movie.release_date || movie.first_air_date),
    releaseDate: movie.release_date || movie.first_air_date || "",
    overview: movie.overview || "No description available yet.",
    posterUrl: imageUrl(movie.poster_path, "w500"),
    backdropUrl: imageUrl(movie.backdrop_path, "w780"),
    ratingAverage: Number((movie.vote_average || 0).toFixed(1)),
    voteCount: movie.vote_count || 0,
    popularity: Number((movie.popularity || 0).toFixed(1)),
    genreIds: Array.isArray(movie.genre_ids) ? movie.genre_ids : [],
    matchedGenres: Array.isArray(normalizedExtra.matchedGenres) ? normalizedExtra.matchedGenres : [],
    reason: normalizedExtra.reason || "",
    score: normalizedExtra.score || 0,
    seedTitles: Array.isArray(normalizedExtra.seedTitles) ? normalizedExtra.seedTitles : [],
    sourceBuckets: Array.isArray(normalizedExtra.sourceBuckets) ? normalizedExtra.sourceBuckets : [],
  };
}

function normalizeMovieDetails(movie) {
  return {
    ...normalizeMovie(movie),
    runtime: movie.runtime || null,
    status: movie.status || "",
    genres: Array.isArray(movie.genres) ? movie.genres.map((genre) => genre.name) : [],
    language: movie.original_language || "",
    releaseDate: movie.release_date || "",
    tagline: movie.tagline || "",
    cast: Array.isArray(movie.credits?.cast)
      ? movie.credits.cast.slice(0, 10).map((person) => ({
          id: String(person.id),
          name: person.name,
          character: person.character || "",
          profileUrl: imageUrl(person.profile_path, "w185"),
        }))
      : [],
    crew: Array.isArray(movie.credits?.crew)
      ? movie.credits.crew
          .filter((person) => person.job === "Director" || person.job === "Writer")
          .slice(0, 6)
          .map((person) => ({
            id: String(person.id),
            name: person.name,
            job: person.job,
          }))
      : [],
    similar: normalizeMovies((movie.similar?.results || []).slice(0, 12)),
    recommendations: normalizeMovies((movie.recommendations?.results || []).slice(0, 12)),
  };
}

function createSection(title, slug, movies) {
  return {
    title,
    slug,
    movies: normalizeMovies((movies || []).slice(0, 18)),
  };
}

function getYear(value) {
  return value ? String(value).slice(0, 4) : "TBA";
}

function getYearNumber(value) {
  const year = Number(getYear(value));
  return Number.isFinite(year) ? year : null;
}

function imageUrl(pathValue, size) {
  return pathValue ? `https://image.tmdb.org/t/p/${size}${pathValue}` : "";
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(payload));
}

function serveStatic(req, res, pathname) {
  if (pathname === "/blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg") {
    return serveFile(
      res,
      path.join(
        ROOT_DIR,
        "blue_square_2-d537fb228cf3ded904ef09b136fe3fec72548ebc1fea3fbbd1ad9e36364db38b.svg"
      )
    );
  }

  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(STATIC_DIR, safePath));

  if (!filePath.startsWith(STATIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      if (pathname !== "/index.html" && pathname !== "/") {
        return serveStatic(req, res, "/index.html");
      }

      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(content);
  });
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(content);
  });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body.trim()) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function safeReadText(response) {
  return response.text().catch(() => "");
}

function clampNumber(value, defaultValue, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return defaultValue;
  }
  return Math.min(max, Math.max(min, parsed));
}

function loadEnv() {
  const envPath = path.join(__dirname, "..", ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    if (!line || line.trim().startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    const rawValue = line.slice(separatorIndex + 1).trim();
    if (!key || process.env[key] !== undefined) {
      continue;
    }

    process.env[key] = rawValue.replace(/^['"]|['"]$/g, "");
  }
}
