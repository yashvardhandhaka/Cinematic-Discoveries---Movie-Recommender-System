const mongoose = require("mongoose");
const csv = require("csv-parser");
const fs = require("fs");
const path = require("path");
const Movie = require("./models/Movie");

// Connect to MongoDB with longer timeout
mongoose.connect("mongodb://127.0.0.1:27017/cinematicDB", {
    serverSelectionTimeoutMS: 30000, // 30 seconds
    socketTimeoutMS: 45000, // 45 seconds
})
.then(() => console.log("MongoDB Connected for data import"))
.catch(err => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
});

async function importMovies() {
    const results = [];
    const csvFilePath = "C:\\Users\\yashvardhan dhaka\\Downloads\\cleaned_movies.csv";

    console.log("Starting movie data import...");
    console.log(`Reading CSV file: ${csvFilePath}`);

    // Check if file exists
    if (!fs.existsSync(csvFilePath)) {
        console.error(`Error: CSV file not found at ${csvFilePath}`);
        console.log("Please make sure the file path is correct.");
        process.exit(1);
    }

    // Read CSV file with proper headers mapping
    fs.createReadStream(csvFilePath)
        .pipe(csv({
            separator: ',', // Comma-separated
            skipEmptyLines: true,
            mapHeaders: ({ header, index }) => {
                // Skip the first unnamed column and map the rest
                const headers = ['unnamed', 'movie_id', 'movie_name', 'year', 'genre', 'overview', 'director', 'cast', 'overview_length'];
                return headers[index] || header.trim();
            }
        }))
        .on('data', (data) => {
            // Clean and validate data
            const movie = {
                movie_id: data.movie_id?.trim(),
                movie_name: data.movie_name?.trim(),
                year: data.year ? parseInt(data.year.trim()) : null,
                genre: data.genre?.trim(),
                overview: data.overview?.trim(),
                director: data.director?.trim(),
                cast: data.cast?.trim(),
                overview_length: data.overview_length ? parseInt(data.overview_length.trim()) : 0
            };

            // Only add if required fields are present
            if (movie.movie_id && movie.movie_name && movie.year && movie.genre) {
                results.push(movie);
            } else {
                console.warn('Skipping invalid row:', data);
            }
        })
        .on('end', async () => {
            console.log(`Parsed ${results.length} movies from CSV`);

            if (results.length === 0) {
                console.error("No valid movies found in CSV. Please check the file format.");
                mongoose.connection.close();
                process.exit(1);
            }

            try {
                // Clear existing data (optional - comment out if you want to keep existing data)
                console.log("Clearing existing movie data...");
                await Movie.deleteMany({});
                console.log("Existing data cleared.");

                // Insert new data in batches to avoid memory issues
                const batchSize = 100;
                let inserted = 0;

                for (let i = 0; i < results.length; i += batchSize) {
                    const batch = results.slice(i, i + batchSize);
                    await Movie.insertMany(batch);
                    inserted += batch.length;
                    console.log(`Inserted ${inserted}/${results.length} movies...`);
                }

                console.log(`✅ Successfully imported ${results.length} movies!`);
                console.log("Data import completed successfully!");

            } catch (error) {
                console.error("Error importing data:", error);
            } finally {
                mongoose.connection.close();
                process.exit(0);
            }
        })
        .on('error', (error) => {
            console.error("Error reading CSV file:", error);
            mongoose.connection.close();
            process.exit(1);
        });
}

// Run the import
importMovies();