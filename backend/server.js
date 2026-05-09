const express = require("express");
const cors = require("cors");
const { Pool } = require("pg");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static("../frontend"));

// PostgreSQL connection (Render provides DATABASE_URL automatically)
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

// Create table on startup
async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sites (
      site_id    TEXT PRIMARY KEY,
      name       TEXT NOT NULL,
      region     TEXT,
      address    TEXT,
      status     TEXT DEFAULT 'Active',
      created_at TIMESTAMP DEFAULT NOW()
    )
  `);
  console.log("✅ Database ready");
}
initDB();

// ─── GET all sites ───────────────────────────────────────────
app.get("/api/sites", async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM sites ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch sites" });
  }
});

// ─── GET single site by ID ───────────────────────────────────
app.get("/api/sites/:id", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT * FROM sites WHERE site_id = $1",
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: `Site ID "${req.params.id}" not found` });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch site" });
  }
});

// ─── POST add new site ───────────────────────────────────────
app.post("/api/sites", async (req, res) => {
  const { site_id, name, region, address, status } = req.body;

  if (!site_id || !name) {
    return res.status(400).json({ error: "Site ID and Name are required" });
  }

  try {
    await pool.query(
      "INSERT INTO sites (site_id, name, region, address, status) VALUES ($1, $2, $3, $4, $5)",
      [site_id.trim().toUpperCase(), name, region, address, status || "Active"]
    );
    res.status(201).json({ message: `Site "${site_id}" added successfully` });
  } catch (err) {
    if (err.code === "23505") {
      // PostgreSQL unique violation
      return res.status(409).json({ error: `Site ID "${site_id}" already exists` });
    }
    res.status(500).json({ error: "Failed to add site" });
  }
});

// ─── PUT update site ─────────────────────────────────────────
app.put("/api/sites/:id", async (req, res) => {
  const { name, region, address, status } = req.body;

  try {
    const result = await pool.query(
      `UPDATE sites SET name=$1, region=$2, address=$3, status=$4 WHERE site_id=$5 RETURNING *`,
      [name, region, address, status, req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: `Site ID "${req.params.id}" not found` });
    }
    res.json({ message: "Site updated successfully", site: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: "Failed to update site" });
  }
});

// ─── DELETE site ─────────────────────────────────────────────
app.delete("/api/sites/:id", async (req, res) => {
  try {
    const result = await pool.query(
      "DELETE FROM sites WHERE site_id=$1 RETURNING *",
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: `Site ID "${req.params.id}" not found` });
    }
    res.json({ message: `Site "${req.params.id}" deleted` });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete site" });
  }
});

app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
