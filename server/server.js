const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const path = require("path");

const app = express();
app.use(express.json());
app.use(cors());

app.use(express.static(path.join(__dirname, '../client')));

const authRoutes = require("./routes/auth");
const movieRoutes = require("./routes/movies");

app.use("/api/auth", authRoutes);
app.use("/api", movieRoutes);

mongoose.connect("mongodb://127.0.0.1:27017/cinematicDB")
.then(() => console.log("MongoDB Connected"))
.catch(err => console.log(err));

app.listen(5000, () => {
    console.log("Server running on port 5000");
});