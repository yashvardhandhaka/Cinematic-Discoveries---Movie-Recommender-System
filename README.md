# Cinematic Discoveries

Cinematic Discoveries is a Letterboxd-style movie discovery web app built with a lightweight Node server and a static frontend.

It lets you:

- browse a live movie catalog
- search current and recent titles
- mark movies as watched
- add titles to your watchlist
- rate movies
- favorite movies
- get recommendation rows based on your local activity

The movie catalog is fetched from an online movie provider using a server-side API key. Your personal movie activity stays local in the browser.

## Stack

- Node.js
- built-in `http` server
- vanilla HTML, CSS, and JavaScript
- browser `localStorage` for watched/rating/watchlist/favorites state

No login is required in the current build.

## Requirements

Before running the project, make sure you have:

- Node.js 18+ installed
- a movie API key

This project is currently configured for TMDB-style endpoints via:

- `https://api.themoviedb.org/3`

## Free API Option

The recommended free option for this project is the TMDB developer API.

Why this fits the app:

- broad movie catalog
- trending and popular movie feeds
- current releases and upcoming titles
- movie posters and metadata
- search and detail endpoints that match the current app structure

Important:

- TMDB is free to use for development, but it still requires an API key
- keep the key in your local `.env` file only
- do not commit your private key into tracked project files

## Get a Movie API Key

For the current build, use a TMDB API key.

1. Create a free account on TMDB.
2. Open your TMDB account settings and go to the API section.
3. Request or generate your developer API key.
4. Copy the key.
5. Paste it into your local `.env` file as `MOVIE_API_KEY`.
6. Restart the server after saving the file.

## Environment Setup

This project reads environment variables from a local `.env` file.

Start by copying `.env.example` to `.env`.

Example:

```bash
cp .env.example .env
```

Then open `.env` and update the API key:

```env
PORT=5000
MOVIE_API_KEY=your_real_movie_api_key_here
MOVIE_API_BASE_URL=https://api.themoviedb.org/3
```

The `.env` file is intentionally local-only. It is ignored by git and should stay that way.

### Environment Variables

- `PORT`
  Port used by the local Node server.
- `MOVIE_API_KEY`
  Your movie provider API key. This is required for live catalog requests.
- `MOVIE_API_BASE_URL`
  Base URL for the movie provider API. Leave this as-is unless you switch providers or use a compatible proxy.

## Install and Run

This build does not require any external npm dependencies beyond Node itself, but keeping `package.json` lets you use standard commands.

Run the app with:

```bash
npm start
```

By default, the app starts on:

```text
http://127.0.0.1:5000
```

If you set a different `PORT`, use that instead.

## Development Notes

### Local-only secret setup

The API key must stay in your local `.env` file.

Do not:

- paste it into `README.md`
- hardcode it in frontend JavaScript
- commit it inside server source files

The server reads the key from the environment and keeps it off the client.

### Check server syntax

```bash
npm run check
```

### Frontend behavior

The frontend is served from the `public/` directory and does not require a separate build step.

### Personal user data

The following data is stored locally in the browser:

- watched movies
- watchlist
- favorites
- ratings
- recent activity log

This means:

- your movie diary stays in your browser
- clearing browser storage resets your local profile
- there is no cross-device sync in the current version

## Project Structure

```text
.
├── .env.example
├── .gitignore
├── package.json
├── public
│   ├── app.js
│   ├── index.html
│   └── styles.css
└── server
    └── index.js
```

## How the App Works

### Server

The server:

- serves the static frontend
- proxies movie catalog requests through the server
- keeps the API key off the client
- exposes normalized API responses to the frontend
- adds a small in-memory cache for catalog requests

### Client

The client:

- loads discovery rows from the server
- searches for movies
- opens movie details in a modal
- stores watch/rating/favorite/watchlist state in `localStorage`
- requests personalized recommendation rows based on local profile state

## API Routes

The current backend exposes these routes:

- `GET /api/health`
  Health check and API-key status.
- `GET /api/discover/home`
  Discovery shelves like trending, popular, now playing, upcoming, and top rated.
- `GET /api/genres`
  Genre list for movie filters and metadata.
- `GET /api/movies/search?q=movie-name`
  Search for movies by title.
- `GET /api/movies/:id`
  Fetch a full movie detail payload.
- `GET /api/movies/:id/similar`
  Fetch similar titles for a movie.
- `POST /api/recommendations/profile`
  Return recommendation results using the local profile payload.

## If the App Does Not Load Movies

Check the following:

1. Confirm `.env` exists in the project root.
2. Confirm `MOVIE_API_KEY` is set correctly.
3. Confirm `MOVIE_API_BASE_URL` matches the provider you are using.
4. Restart the server after editing `.env`.
5. Open the browser devtools and check the network/API responses.
6. Visit `/api/health` in the browser and confirm `movieApiConfigured` is `true`.

Example:

```text
http://127.0.0.1:5000/api/health
```

## Common Issues

### 1. `Movie provider is not configured`

Cause:

- `MOVIE_API_KEY` is missing or empty

Fix:

- add the key to `.env`
- restart the server

### 2. Search or discovery requests fail

Cause:

- invalid API key
- provider rate limit
- provider downtime
- wrong `MOVIE_API_BASE_URL`

Fix:

- verify the key
- verify the base URL
- retry after a short wait

### 3. My ratings/watchlist are gone

Cause:

- browser storage was cleared
- different browser/profile was used

Fix:

- the current version stores user state only in local browser storage

## Current Limitations

- no authentication
- no cloud sync
- no database persistence
- recommendations are based on local browser activity and live catalog metadata
- the app depends on the movie provider being reachable at runtime

## Next Improvements

Good next steps for the project:

- add genre and year filters in the search UI
- add pagination controls for search results
- add a dedicated movie detail page route
- add export/import for the local diary
- add user accounts and database persistence later
- add richer review logging and diary entries

## Quick Start

If you want the shortest possible setup:

```bash
cp .env.example .env
```

Put your real key in `.env`, then run:

```bash
npm start
```

Open:

```text
http://127.0.0.1:5000
```
