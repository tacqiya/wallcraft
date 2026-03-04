const express      = require("express");
const cors         = require("cors");
const path         = require("path");
const fs           = require("fs");
const multer       = require("multer");
const sharp        = require("sharp");
const { v4: uuidv4 } = require("uuid");
const initSqlJs    = require("sql.js");
const bcrypt       = require("bcryptjs");
const jwt          = require("jsonwebtoken");
const cookieParser = require("cookie-parser");

// ── Config ─────────────────────────────────────────────────────────────────
const app         = express();
const PORT        = 3001;
const UPLOADS_DIR = path.join(__dirname, "uploads");
const THUMBS_DIR  = path.join(__dirname, "thumbnails");
const DB_PATH     = path.join(__dirname, "wallcraft.db");

const JWT_SECRET   = process.env.JWT_SECRET || "wallcraft-change-this-secret-in-production";
const JWT_EXPIRES  = "7d";
const COOKIE_NAME  = "wc_session";
const IS_PROD      = process.env.NODE_ENV === "production";

[UPLOADS_DIR, THUMBS_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));

// ── Cookie options ─────────────────────────────────────────────────────────
const cookieOptions = {
  httpOnly: true,          // JS cannot read this cookie — prevents XSS theft
  sameSite: "lax",         // CSRF protection for same-site navigation
  secure: IS_PROD,         // HTTPS only in production (set NODE_ENV=production)
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
  path: "/",
};

// ── Database ───────────────────────────────────────────────────────────────
let db;

async function initDb() {
  const SQL = await initSqlJs();
  db = fs.existsSync(DB_PATH)
    ? new SQL.Database(fs.readFileSync(DB_PATH))
    : new SQL.Database();

  db.run(`
    CREATE TABLE IF NOT EXISTS wallpapers (
      id TEXT PRIMARY KEY, title TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Nature', description TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]', resolution TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL, thumb_name TEXT NOT NULL,
      downloads INTEGER NOT NULL DEFAULT 0, ai_tagged INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed default admin if none exists
  if (!dbGet("SELECT id FROM admins LIMIT 1")) {
    dbRun("INSERT INTO admins (username, password_hash) VALUES (?, ?)",
      ["admin", bcrypt.hashSync("admin123", 10)]);
    console.log("✓ Default admin created  →  username: admin  |  password: admin123");
  }

  saveDb();
  console.log("✓ Database ready:", DB_PATH);
}

function saveDb() { fs.writeFileSync(DB_PATH, Buffer.from(db.export())); }

function dbAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}
function dbGet(sql, params = []) { return dbAll(sql, params)[0] || null; }
function dbRun(sql, params = []) { db.run(sql, params); saveDb(); }

function parseWp(row) {
  if (!row) return null;
  return { ...row, tags: JSON.parse(row.tags || "[]"), aiTagged: row.ai_tagged === 1 };
}
const allWallpapers = () => dbAll("SELECT * FROM wallpapers ORDER BY created_at DESC").map(parseWp);
const getWallpaper  = (id) => parseWp(dbGet("SELECT * FROM wallpapers WHERE id=?", [id]));

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(cors({
  origin: "http://localhost:5173", // Vite dev server
  credentials: true,               // Required for cookies to be sent cross-origin
}));
app.use(express.json());
app.use(cookieParser());
app.use("/uploads",    express.static(UPLOADS_DIR));
app.use("/thumbnails", express.static(THUMBS_DIR));

// ── Auth middleware ────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const token = req.cookies[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch (err) {
    // Clear the bad/expired cookie automatically
    res.clearCookie(COOKIE_NAME, { path: "/" });
    return res.status(401).json({ error: "Session expired — please log in again" });
  }
}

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
  fileFilter: (req, file, cb) =>
    file.mimetype.startsWith("image/") ? cb(null, true) : cb(new Error("Images only")),
});

// ══════════════════════════════════════════════════════════════════════════
// AUTH ROUTES
// ══════════════════════════════════════════════════════════════════════════

// POST /api/auth/login
// Sets an HTTP-only cookie — the client never touches the token directly
app.post("/api/auth/login", (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });

  const admin = dbGet("SELECT * FROM admins WHERE username=?", [username]);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash))
    return res.status(401).json({ error: "Invalid username or password" });

  const token = jwt.sign(
    { id: admin.id, username: admin.username },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

  // Set the JWT inside an HTTP-only cookie — JS on the client cannot read this
  res.cookie(COOKIE_NAME, token, cookieOptions);
  res.json({ username: admin.username }); // only send username, never the token
});

// POST /api/auth/logout
// Clears the cookie server-side
app.post("/api/auth/logout", (req, res) => {
  res.clearCookie(COOKIE_NAME, { path: "/" });
  res.json({ success: true });
});

// GET /api/auth/me
// Frontend calls this on load to check if the cookie session is valid
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ username: req.admin.username });
});

// POST /api/auth/change-password  (protected)
app.post("/api/auth/change-password", requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword || newPassword.length < 6)
    return res.status(400).json({ error: "Provide currentPassword and newPassword (min 6 chars)" });

  const admin = dbGet("SELECT * FROM admins WHERE id=?", [req.admin.id]);
  if (!bcrypt.compareSync(currentPassword, admin.password_hash))
    return res.status(401).json({ error: "Current password is incorrect" });

  dbRun("UPDATE admins SET password_hash=? WHERE id=?",
    [bcrypt.hashSync(newPassword, 10), req.admin.id]);

  // Re-issue cookie so session stays alive after password change
  const token = jwt.sign({ id: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
  res.cookie(COOKIE_NAME, token, cookieOptions);
  res.json({ success: true });
});

// ══════════════════════════════════════════════════════════════════════════
// PUBLIC WALLPAPER ROUTES
// ══════════════════════════════════════════════════════════════════════════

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

app.post("/api/wallpapers/:id/download", (req, res) => {
  dbRun("UPDATE wallpapers SET downloads=downloads+1 WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

// ══════════════════════════════════════════════════════════════════════════
// PROTECTED ADMIN ROUTES
// ══════════════════════════════════════════════════════════════════════════

app.get("/api/stats", requireAuth, (req, res) => {
  const total      = dbGet("SELECT COUNT(*) as n FROM wallpapers").n || 0;
  const aiTagged   = dbGet("SELECT COUNT(*) as n FROM wallpapers WHERE ai_tagged=1").n || 0;
  const downloads  = dbGet("SELECT SUM(downloads) as n FROM wallpapers").n || 0;
  const categories = dbAll("SELECT category, COUNT(*) as count FROM wallpapers GROUP BY category");
  res.json({ total, aiTagged, downloads, categories });
});

app.post("/api/wallpapers/upload", requireAuth, upload.array("images", 20), async (req, res) => {
  if (!req.files || req.files.length === 0)
    return res.status(400).json({ error: "No files uploaded" });

  const results = [];
  for (const file of req.files) {
    try {
      const thumbName = "thumb_" + path.parse(file.filename).name + ".webp";
      await sharp(file.path)
        .resize(600, 400, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 82 })
        .toFile(path.join(THUMBS_DIR, thumbName));

      const meta       = await sharp(file.path).metadata();
      const resolution = meta.width && meta.height ? `${meta.width}x${meta.height}` : "Unknown";
      const id         = uuidv4();
      const title      = path.parse(file.originalname).name.replace(/[-_]/g, " ");

      dbRun(
        `INSERT INTO wallpapers (id,title,category,description,tags,resolution,filename,thumb_name,ai_tagged)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [id, title, "Nature", "", "[]", resolution, file.filename, thumbName, 0]
      );
      results.push(getWallpaper(id));
    } catch (err) {
      console.error("Upload error:", file.originalname, err.message);
    }
  }
  res.json(results);
});

app.put("/api/wallpapers/:id", requireAuth, (req, res) => {
  const wp = getWallpaper(req.params.id);
  if (!wp) return res.status(404).json({ error: "Not found" });

  const { title, category, description, tags, resolution, ai_tagged } = req.body;
  dbRun(
    `UPDATE wallpapers SET title=?,category=?,description=?,tags=?,resolution=?,ai_tagged=? WHERE id=?`,
    [
      title       ?? wp.title,
      category    ?? wp.category,
      description ?? wp.description,
      JSON.stringify(tags ?? wp.tags),
      resolution  ?? wp.resolution,
      ai_tagged !== undefined ? (ai_tagged ? 1 : 0) : (wp.aiTagged ? 1 : 0),
      req.params.id,
    ]
  );
  res.json(getWallpaper(req.params.id));
});

app.delete("/api/wallpapers/:id", requireAuth, (req, res) => {
  const wp = getWallpaper(req.params.id);
  if (!wp) return res.status(404).json({ error: "Not found" });

  [path.join(UPLOADS_DIR, wp.filename), path.join(THUMBS_DIR, wp.thumb_name)]
    .forEach(p => { try { fs.unlinkSync(p); } catch {} });

  dbRun("DELETE FROM wallpapers WHERE id=?", [req.params.id]);
  res.json({ success: true });
});

// ── Start ──────────────────────────────────────────────────────────────────
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`\n✦ Wallcraft server → http://localhost:${PORT}`);
    console.log(`  Cookie auth: HTTP-only, sameSite=lax, secure=${IS_PROD}`);
    console.log(`  Images    : ${UPLOADS_DIR}`);
    console.log(`  Thumbnails: ${THUMBS_DIR}`);
    console.log(`  Database  : ${DB_PATH}\n`);
  });
}).catch(err => { console.error("DB init failed:", err); process.exit(1); });