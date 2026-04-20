const mongoose = require("mongoose");

const movieSchema = new mongoose.Schema({
    movie_id: {
        type: String,
        required: true,
        unique: true
    },
    movie_name: {
        type: String,
        required: true
    },
    year: {
        type: Number,
        required: true
    },
    genre: {
        type: String,
        required: true
    },
    overview: {
        type: String,
        required: true
    },
    director: {
        type: String,
        required: true
    },
    cast: {
        type: String,
        required: true
    },
    overview_length: {
        type: Number,
        required: true
    }
}, {
    timestamps: true
});

// Add text index for search functionality
movieSchema.index({ movie_name: 'text', overview: 'text', genre: 'text', director: 'text', cast: 'text' });

module.exports = mongoose.model("Movie", movieSchema);