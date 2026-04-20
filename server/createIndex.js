const mongoose = require("mongoose");
const Movie = require("./models/Movie");

// Connect to MongoDB
mongoose.connect("mongodb://127.0.0.1:27017/cinematicDB")
.then(async () => {
    console.log("MongoDB Connected for index creation");

    try {
        // Create text index for search functionality
        await mongoose.connection.db.collection('movies').createIndex({
            movie_name: 'text',
            overview: 'text',
            genre: 'text',
            director: 'text',
            cast: 'text'
        });

        console.log("✅ Text index created successfully for search functionality");

        // Test the search
        const testResults = await Movie.find(
            { $text: { $search: "shah rukh" } },
            { score: { $meta: "textScore" } }
        )
        .sort({ score: { $meta: "textScore" } })
        .limit(5);

        console.log(`Test search found ${testResults.length} movies with "shah rukh"`);

    } catch (error) {
        console.error("Error creating index:", error);
    } finally {
        mongoose.connection.close();
        process.exit(0);
    }
})
.catch(err => {
    console.error("MongoDB connection error:", err);
    process.exit(1);
});