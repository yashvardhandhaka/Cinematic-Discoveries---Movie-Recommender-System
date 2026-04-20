const express = require("express");
const Movie = require("../models/Movie");

const router = express.Router();

// Get all movies with pagination
router.get("/movies", async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const movies = await Movie.find()
            .sort({ year: -1 }) // Sort by year descending (newest first)
            .skip(skip)
            .limit(limit)
            .select('movie_id movie_name year genre overview director cast overview_length');

        const total = await Movie.countDocuments();
        const totalPages = Math.ceil(total / limit);

        res.json({
            success: true,
            data: movies,
            pagination: {
                currentPage: page,
                totalPages,
                totalMovies: total,
                hasNext: page < totalPages,
                hasPrev: page > 1
            }
        });
    } catch (error) {
        console.error("Error fetching movies:", error);
        res.status(500).json({
            success: false,
            error: "Failed to fetch movies"
        });
    }
});

// Get trending movies (random selection for demo)
router.get("/movies/trending", async (req, res) => {
    try {
        const limit = parseInt(req.query.limit) || 10;

        // Get random movies using skip with random skip value
        const total = await Movie.countDocuments();
        const randomSkip = Math.floor(Math.random() * Math.max(0, total - limit));

        const movies = await Movie.find()
            .skip(randomSkip)
            .limit(limit)
            .select('movie_id movie_name year genre overview director cast overview_length');

        res.json({
            success: true,
            data: movies
        });
    } catch (error) {
        console.error("Error fetching trending movies:", error);
        res.status(500).json({
            success: false,
            error: "Failed to fetch trending movies"
        });
    }
});

// Search movies
router.get("/movies/search", async (req, res) => {
    try {
        const query = req.query.q;
        const limit = parseInt(req.query.limit) || 20;

        if (!query) {
            return res.status(400).json({
                success: false,
                error: "Search query is required"
            });
        }

        // Use regex search instead of text search for better compatibility
        const searchRegex = new RegExp(query, 'i');
        const movies = await Movie.find({
            $or: [
                { movie_name: searchRegex },
                { overview: searchRegex },
                { genre: searchRegex },
                { director: searchRegex },
                { cast: searchRegex }
            ]
        })
        .limit(limit)
        .select('movie_id movie_name year genre overview director cast overview_length');

        res.json({
            success: true,
            data: movies,
            query: query
        });
    } catch (error) {
        console.error("Error searching movies:", error);
        res.status(500).json({
            success: false,
            error: "Failed to search movies"
        });
    }
});

// Get movie by ID
router.get("/movies/:id", async (req, res) => {
    try {
        const movie = await Movie.findOne({ movie_id: req.params.id });

        if (!movie) {
            return res.status(404).json({
                success: false,
                error: "Movie not found"
            });
        }

        res.json({
            success: true,
            data: movie
        });
    } catch (error) {
        console.error("Error fetching movie:", error);
        res.status(500).json({
            success: false,
            error: "Failed to fetch movie"
        });
    }
});

// Get movies by genre
router.get("/movies/genre/:genre", async (req, res) => {
    try {
        const genre = req.params.genre;
        const limit = parseInt(req.query.limit) || 20;

        const movies = await Movie.find({
            genre: { $regex: genre, $options: 'i' }
        })
        .sort({ year: -1 })
        .limit(limit)
        .select('movie_id movie_name year genre overview director cast overview_length');

        res.json({
            success: true,
            data: movies,
            genre: genre
        });
    } catch (error) {
        console.error("Error fetching movies by genre:", error);
        res.status(500).json({
            success: false,
            error: "Failed to fetch movies by genre"
        });
    }
});

module.exports = router;