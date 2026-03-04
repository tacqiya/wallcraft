const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const sharp = require("sharp");
const { v4: uuidv4 } = require("uuid");
const initSqlJs = require("sql.js");

// ── Dirs ───────────────────────────────────────────────────────────────────
const app = express();
const PORT = 3001;
const UPLOADS_DIR = path.join(__dirname, "uploads");
const THUMBS_DIR  = path.join(__dirname, "thumbnails");
const DB_PATH     = path.join(__dirname, "wallcraft.db");

[UPLOADS_DIR, THUMBS_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

// ── Database (sql.js — pure JS, no build tools needed) ────────────────────
let db;

async function initDb() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }
  db.run(`
    CREATE TABLE IF NOT EXISTS wallpapers (
      id          TEXT PRIMARY KEY,
      title       TEXT NOT NULL DEFAULT '',
      category    TEXT NOT NULL DEFAULT 'Nature',
      description TEXT NOT NULL DEFAULT '',
      tags        TEXT NOT NULL DEFAULT '[]',
      resolution  TEXT NOT NULL DEFAULT '',
      filename    TEXT NOT NULL,
      thumb_name  TEXT NOT NULL,
      downloads   INTEGER NOT NULL DEFAULT 0,
      ai_tagged   INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  saveDb();
  console.log("Database ready:", DB_PATH);
}

function saveDb() {
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function dbAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function dbGet(sql, params = []) {
  return dbAll(sql, params)[0] || null;
}

function dbRun(sql, params = []) {
  db.run(sql, params);
  saveDb();
}

function parseWp(row) {
  if (!row) return null;
  return { ...row, tags: JSON.parse(row.tags || "[]"), aiTagged: row.ai_tagged === 1 || row.ai_tagged === true };
}

const allWallpapers = () => dbAll("SELECT * FROM wallpapers ORDER BY created_at DESC").map(parseWp);
const getWallpaper  = (id) => parseWp(dbGet("SELECT * FROM wallpapers WHERE id = ?", [id]));

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use("/uploads",    express.static(UPLOADS_DIR));
app.use("/thumbnails", express.static(THUMBS_DIR));

// ── Multer ─────────────────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || ".jpg";
    cb(null, uuidv4() + ext);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});

// ── Routes ─────────────────────────────────────────────────────────────────
app.get("/api/wallpapers", (req, res) => {
  const { category, search } = req.query;
  let rows = allWallpapers();
  if (category && category !== "All") rows = rows.filter(w => w.category === category);
  if (search) {
    const q = search.toLowerCase();
    rows = rows.filter(w =>
      w.title.toLowerCase().includes(q) ||
      w.description.toLowerCase().includes(q) ||
      w.category.toLowerCase().includes(q) ||
      w.tags.some(t => t.toLowerCase().includes(q))
    );
  }
  res.json(rows);
});

app.get("/api/wallpapers/:id", (req, res) => {
  const wp = getWallpaper(req.params.id);
  if (!wp) return res.status(404).json({ error: "Not found" });
  res.json(wp);
});

app.post("/api/wallpapers/upload", upload.array("images", 20), async (req, res) => {
  if (!req.files || req.files.length === 0)
    return res.status(400).json({ error: "No files uploaded" });
  const results = [];
  for (const file of req.files) {
    try {
      const thumbName = "thumb_" + path.parse(file.filename).name + ".webp";
      const thumbPath = path.join(THUMBS_DIR, thumbName);
      await sharp(file.path)
        .resize(600, 400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(thumbPath);
      const origMeta = await sharp(file.path).metadata();
      const resolution = origMeta.width && origMeta.height ? `${origMeta.width}x${origMeta.height}` : "Unknown";
      const id = uuidv4();
      const title = path.parse(file.originalname).name.replace(/[-_]/g, " ");
      dbRun(
        `INSERT INTO wallpapers (id, title, category, description, tags, resolution, filename, thumb_name, ai_tagged) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, title, "Nature", "", "[]", resolution, file.filename, thumbName, 0]
      );
      results.push(getWallpaper(id));
    } catch (err) {
      console.error("Error processing:", file.originalname, err.message);
    }
  }
  res.json(results);
});

app.put("/api/wallpapers/:id", (req, res) => {
  const wp = getWallpaper(req.params.id);
  if (!wp) return res.status(404).json({ error: "Not found" });
  const { title, category, description, tags, resolution, ai_tagged } = req.body;
  dbRun(
    `UPDATE wallpapers SET title=?, category=?, description=?, tags=?, resolution=?, ai_tagged=? WHERE id=?`,
    [
      title ?? wp.title,
      category ?? wp.category,
      description ?? wp.description,
      JSON.stringify(tags ?? wp.tags),
      resolution ?? wp.resolution,
      ai_tagged !== undefined ? (ai_tagged ? 1 : 0) : (wp.aiTagged ? 1 : 0),
      req.params.id,
    ]
  );
  res.json(getWallpaper(req.params.id));
});

app.delete("/api/wallpapers/:id", (req, res) => {
  const wp = getWallpaper(req.params.id);
  if (!wp) return res.status(404).json({ error: "Not found" });
  [path.join(UPLOADS_DIR, wp.filename), path.join(THUMBS_DIR, wp.thumb_name)]
    .forEach(p => { try { fs.unlinkSync(p); } catch {} });
  dbRun("DELETE FROM wallpapers WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

app.post("/api/wallpapers/:id/download", (req, res) => {
  dbRun("UPDATE wallpapers SET downloads = downloads + 1 WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

app.get("/api/stats", (req, res) => {
  const total     = dbGet("SELECT COUNT(*) as n FROM wallpapers").n || 0;
  const aiTagged  = dbGet("SELECT COUNT(*) as n FROM wallpapers WHERE ai_tagged=1").n || 0;
  const downloads = dbGet("SELECT SUM(downloads) as n FROM wallpapers").n || 0;
  const categories = dbAll("SELECT category, COUNT(*) as count FROM wallpapers GROUP BY category");
  res.json({ total, aiTagged, downloads, categories });
});

// ── Start ──────────────────────────────────────────────────────────────────
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`\n Wallcraft server -> http://localhost:${PORT}`);
    console.log(`  Images    : ${UPLOADS_DIR}`);
    console.log(`  Thumbnails: ${THUMBS_DIR}`);
    console.log(`  Database  : ${DB_PATH}\n`);
  });
}).catch(err => {
  console.error("Failed to init database:", err);
  process.exit(1);
});