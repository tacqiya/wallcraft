import { useState, useEffect, useRef, useCallback } from "react";

// ── Config ─────────────────────────────────────────────────────────────────
const API = "http://localhost:3001/api";
const STATIC = "http://localhost:3001";

// ── API helpers ────────────────────────────────────────────────────────────
const api = {
  get: async (path) => {
    const r = await fetch(API + path);
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  put: async (path, body) => {
    const r = await fetch(API + path, { method: "PUT", headers: {
     "Content-Type": "application/json",
     "x-api-key": "sk-ant-YOUR_KEY_HERE",
     "anthropic-version": "2023-06-01",
     "anthropic-dangerous-direct-browser-access": "true",
   }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  delete: async (path) => {
    const r = await fetch(API + path, { method: "DELETE" });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  post: async (path, body) => {
    const r = await fetch(API + path, { method: "POST", headers: {
     "Content-Type": "application/json",
     "x-api-key": "sk-ant-YOUR_KEY_HERE",
     "anthropic-version": "2023-06-01",
     "anthropic-dangerous-direct-browser-access": "true",
   }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
};

function imgUrl(wp, type = "thumb") {
  if (!wp) return null;
  return type === "thumb"
    ? `${STATIC}/thumbnails/${wp.thumb_name}`
    : `${STATIC}/uploads/${wp.filename}`;
}

// ── AI Auto-Tag via Anthropic API ──────────────────────────────────────────
async function autoTagImage(thumbUrl) {
  try {
    // Fetch thumb as base64
    const resp = await fetch(thumbUrl);
    const blob = await resp.blob();
    const base64 = await new Promise((res) => {
      const r = new FileReader();
      r.onload = () => res(r.result.split(",")[1]);
      r.readAsDataURL(blob);
    });

    const aiResp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
     "Content-Type": "application/json",
     "x-api-key": "sk-ant-YOUR_KEY_HERE",
     "anthropic-version": "2023-06-01",
     "anthropic-dangerous-direct-browser-access": "true",
   },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 300,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/webp", data: base64 } },
            {
              type: "text",
              text: `Analyze this wallpaper and return ONLY valid JSON (no markdown):
{
  "tags": ["tag1","tag2",...],
  "category": "one of: Nature,Architecture,Abstract,Space,Animals,Cities,Minimal,Ocean,Mountains,Forest,Anime,Cars,Technology,People,Food,Travel",
  "title": "short descriptive title",
  "description": "one sentence description"
}
Generate 5-10 relevant search tags. Be specific.`
            }
          ]
        }]
      })
    });
    const data = await aiResp.json();
    const text = data.content?.map(c => c.text || "").join("") || "{}";
    return JSON.parse(text.replace(/```json|```/g, "").trim());
  } catch (e) {
    console.warn("AI tag failed:", e.message);
    return { tags: [], category: "Nature", title: "", description: "" };
  }
}

// ── Constants ──────────────────────────────────────────────────────────────
const CATEGORIES = ["Nature","Architecture","Abstract","Space","Animals","Cities","Minimal","Ocean","Mountains","Forest", "Anime","Cars","Technology","People","Food","Travel"];

// ── Icons ──────────────────────────────────────────────────────────────────
const Icon = ({ d, size=20, stroke="#fff", fill="none", sw=1.5 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d={d}/>
  </svg>
);
const DownloadIcon = (p) => <Icon {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/>;
const SearchIcon = (p) => <Icon {...p} d="M21 21l-4.35-4.35M17 11A6 6 0 115 11a6 6 0 0112 0z"/>;
const UploadIcon = (p) => <Icon {...p} d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M17 8l-5-5-5 5M12 3v12"/>;
const TagIcon = (p) => <Icon {...p} d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82zM7 7h.01"/>;
const ChevronRight = (p) => <Icon {...p} d="M9 18l6-6-6-6"/>;
const XIcon = (p) => <Icon {...p} d="M18 6L6 18M6 6l12 12"/>;
const EditIcon = (p) => <Icon {...p} d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/>;
const EyeIcon = (p) => <Icon {...p} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 100 6 3 3 0 000-6z"/>;
const HomeIcon = (p) => <Icon {...p} d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2zM9 22V12h6v10"/>;
const SparkleIcon = (p) => <Icon {...p} d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14 2 9.27l6.91-1.01z"/>;
const RefreshIcon = (p) => <Icon {...p} d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>;

// ── Wallpaper Card ─────────────────────────────────────────────────────────
function WallpaperCard({ wp, onClick, onEdit }) {
  const [hovered, setHovered] = useState(false);
  const [imgErr, setImgErr] = useState(false);

  return (
    <div
      onClick={() => onClick(wp)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        borderRadius: 12, overflow: "hidden", cursor: "pointer",
        position: "relative", aspectRatio: "16/9", background: "#111",
        boxShadow: hovered ? "0 20px 60px rgba(0,0,0,0.6)" : "0 4px 20px rgba(0,0,0,0.4)",
        transform: hovered ? "translateY(-4px) scale(1.01)" : "none",
        transition: "all 0.3s cubic-bezier(.34,1.56,.64,1)",
      }}
    >
      {!imgErr ? (
        <img
          src={imgUrl(wp, "thumb")}
          alt={wp.title}
          onError={() => setImgErr(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : (
        <div style={{ width:"100%", height:"100%", background:"linear-gradient(135deg,#1a1a2e,#16213e)", display:"flex", alignItems:"center", justifyContent:"center" }}>
          <span style={{ color:"rgba(255,255,255,0.2)", fontSize:12 }}>{wp.category}</span>
        </div>
      )}
      <div style={{
        position: "absolute", inset: 0,
        background: hovered
          ? "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 60%)"
          : "linear-gradient(to top, rgba(0,0,0,0.5) 0%, transparent 70%)",
        transition: "all 0.3s",
        display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: 14,
      }}>
        <div style={{ color:"#fff", fontSize:13, fontWeight:600, fontFamily:"'Playfair Display',serif" }}>{wp.title}</div>
        <div style={{ display:"flex", gap:6, marginTop:4, flexWrap:"wrap" }}>
          <span style={{ background:"rgba(255,255,255,0.18)", backdropFilter:"blur(4px)", borderRadius:20, padding:"2px 9px", fontSize:11, color:"#fff" }}>{wp.category}</span>
          {wp.resolution && <span style={{ background:"rgba(255,255,255,0.1)", backdropFilter:"blur(4px)", borderRadius:20, padding:"2px 9px", fontSize:11, color:"rgba(255,255,255,0.7)" }}>{wp.resolution}</span>}
          {wp.aiTagged && <span style={{ background:"rgba(120,80,255,0.5)", backdropFilter:"blur(4px)", borderRadius:20, padding:"2px 9px", fontSize:11, color:"#e0d0ff" }}>✦ AI</span>}
        </div>
      </div>
      {onEdit && hovered && (
        <button onClick={e => { e.stopPropagation(); onEdit(wp); }} style={{
          position:"absolute", top:10, right:10, background:"rgba(0,0,0,0.7)",
          border:"none", borderRadius:8, padding:"6px 10px", cursor:"pointer",
          color:"#fff", display:"flex", alignItems:"center", gap:4, fontSize:12
        }}>
          <EditIcon size={14}/> Edit
        </button>
      )}
    </div>
  );
}

// ── Shared nav ─────────────────────────────────────────────────────────────
function TopNav({ onNavigate, showSearch = true }) {
  return (
    <div style={{ padding:"20px 40px", display:"flex", alignItems:"center", justifyContent:"space-between", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
      <div
        onClick={() => onNavigate("home")}
        style={{ fontFamily:"'Playfair Display',serif", fontSize:22, fontWeight:700, color:"#fff", cursor:"pointer", letterSpacing:1 }}
      >
        ✦ Wallcraft
      </div>
      <div style={{ display:"flex", gap:10 }}>
        {showSearch && (
          <button onClick={() => onNavigate("search")} style={navBtn}>
            <SearchIcon size={15}/> Search
          </button>
        )}
        <button onClick={() => onNavigate("categories")} style={navBtn}>Categories</button>
        <button onClick={() => onNavigate("admin")} style={{ ...navBtn, background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none" }}>
          Admin ↗
        </button>
      </div>
    </div>
  );
}
const navBtn = { background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:30, padding:"8px 18px", color:"#fff", cursor:"pointer", fontSize:13, display:"flex", alignItems:"center", gap:6 };

// ── Loading spinner ────────────────────────────────────────────────────────
function Spinner() {
  return (
    <div style={{ display:"flex", justifyContent:"center", alignItems:"center", padding:80 }}>
      <div style={{ width:36, height:36, border:"3px solid rgba(124,58,237,0.2)", borderTop:"3px solid #7c3aed", borderRadius:"50%", animation:"spin 0.8s linear infinite" }}/>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// HOME PAGE
// ═══════════════════════════════════════════════════════════════════════════
function HomePage({ onNavigate }) {
  const [wallpapers, setWallpapers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [featIdx, setFeatIdx] = useState(0);
  const [searchInput, setSearchInput] = useState("");

  useEffect(() => {
    api.get("/wallpapers").then(setWallpapers).catch(console.error).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (wallpapers.length < 2) return;
    const t = setInterval(() => setFeatIdx(i => (i + 1) % Math.min(5, wallpapers.length)), 4500);
    return () => clearInterval(t);
  }, [wallpapers.length]);

  const featured = wallpapers.slice(0, 5);
  const cur = featured[featIdx];

  const byCategory = {};
  CATEGORIES.forEach(cat => { byCategory[cat] = wallpapers.filter(w => w.category === cat).slice(0, 3); });

  const handleSearch = (e) => { e.preventDefault(); onNavigate("search/" + encodeURIComponent(searchInput)); };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif" }}>
      {/* Hero */}
      <div style={{ position:"relative", height:"88vh", overflow:"hidden" }}>
        {cur && (
          <img
            src={imgUrl(cur, "thumb")}
            alt={cur.title}
            style={{ position:"absolute", inset:0, width:"100%", height:"100%", objectFit:"cover", transition:"opacity 0.8s" }}
            onError={e => { e.target.style.display = "none"; }}
          />
        )}
        <div style={{ position:"absolute", inset:0, background:"linear-gradient(to bottom, rgba(10,10,15,0.4) 0%, rgba(10,10,15,0.65) 60%, rgba(10,10,15,1) 100%)" }}/>

        {/* Nav */}
        <div style={{ position:"relative", zIndex:2, display:"flex", alignItems:"center", justifyContent:"space-between", padding:"24px 40px" }}>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, fontWeight:700, letterSpacing:1 }}>✦ Wallcraft</div>
          <div style={{ display:"flex", gap:10 }}>
            {["Search","Categories"].map(p => (
              <button key={p} onClick={() => onNavigate(p.toLowerCase())} style={{ background:"rgba(255,255,255,0.1)", backdropFilter:"blur(10px)", border:"1px solid rgba(255,255,255,0.15)", borderRadius:30, padding:"8px 20px", color:"#fff", cursor:"pointer", fontSize:13 }}>{p}</button>
            ))}
            <button onClick={() => onNavigate("admin")} style={{ background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:30, padding:"8px 20px", color:"#fff", cursor:"pointer", fontSize:13, fontWeight:500 }}>Admin ↗</button>
          </div>
        </div>

        {/* Hero content */}
        <div style={{ position:"relative", zIndex:2, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", height:"calc(100% - 80px)", textAlign:"center", padding:"0 20px" }}>
          <div style={{ fontSize:11, letterSpacing:4, color:"rgba(255,255,255,0.4)", textTransform:"uppercase", marginBottom:16 }}>Premium Wallpapers</div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:"clamp(38px,6vw,80px)", fontWeight:700, margin:"0 0 20px", lineHeight:1.08, maxWidth:800 }}>
            {cur?.title || "Beautiful Walls"}
          </h1>
          <p style={{ color:"rgba(255,255,255,0.55)", fontSize:16, marginBottom:40, maxWidth:500 }}>
            {cur?.description || "Discover stunning high-resolution wallpapers for every screen."}
          </p>
          <form onSubmit={handleSearch} style={{ display:"flex", width:"min(560px,90vw)", boxShadow:"0 20px 60px rgba(0,0,0,0.5)" }}>
            <input
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              placeholder="Search mountains, ocean, abstract..."
              style={{ flex:1, padding:"16px 24px", background:"rgba(255,255,255,0.1)", backdropFilter:"blur(20px)", border:"1px solid rgba(255,255,255,0.15)", borderRight:"none", borderRadius:"30px 0 0 30px", color:"#fff", fontSize:15, outline:"none" }}
            />
            <button type="submit" style={{ background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:"0 30px 30px 0", padding:"0 28px", cursor:"pointer", color:"#fff", display:"flex", alignItems:"center", gap:8, fontSize:15, fontWeight:600 }}>
              <SearchIcon size={18}/> Search
            </button>
          </form>
          {featured.length > 1 && (
            <div style={{ display:"flex", gap:8, marginTop:28 }}>
              {featured.map((_, i) => (
                <div key={i} onClick={() => setFeatIdx(i)} style={{ width:i===featIdx?24:8, height:8, borderRadius:4, cursor:"pointer", background:i===featIdx?"#7c3aed":"rgba(255,255,255,0.25)", transition:"all 0.3s" }}/>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category rows */}
      <div style={{ padding:"0 40px 80px" }}>
        {loading && <Spinner />}
        {!loading && wallpapers.length === 0 && (
          <div style={{ textAlign:"center", padding:80 }}>
            <div style={{ fontSize:48, marginBottom:16 }}>🖼</div>
            <div style={{ fontSize:20, fontWeight:600, marginBottom:8 }}>No wallpapers yet</div>
            <div style={{ color:"rgba(255,255,255,0.4)", marginBottom:24 }}>Upload your first wallpapers from the Admin panel</div>
            <button onClick={() => onNavigate("admin/upload")} style={{ background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:10, padding:"12px 28px", color:"#fff", cursor:"pointer", fontSize:15, fontWeight:600 }}>
              Upload Wallpapers
            </button>
          </div>
        )}
        {CATEGORIES.filter(cat => byCategory[cat]?.length > 0).map(cat => (
          <div key={cat} style={{ marginBottom:60 }}>
            <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:24 }}>
              <div>
                <div style={{ fontSize:11, letterSpacing:3, color:"#7c3aed", textTransform:"uppercase", marginBottom:4 }}>Category</div>
                <h2 style={{ fontFamily:"'Playfair Display',serif", fontSize:30, fontWeight:700, margin:0 }}>{cat}</h2>
              </div>
              <button onClick={() => onNavigate("category/" + cat)} style={{ background:"transparent", border:"1px solid rgba(255,255,255,0.15)", borderRadius:20, padding:"8px 20px", color:"rgba(255,255,255,0.6)", cursor:"pointer", fontSize:13, display:"flex", alignItems:"center", gap:6 }}>
                View all <ChevronRight size={14}/>
              </button>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:16 }}>
              {byCategory[cat].map(wp => <WallpaperCard key={wp.id} wp={wp} onClick={w => onNavigate("preview/" + w.id)} />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// PREVIEW PAGE
// ═══════════════════════════════════════════════════════════════════════════
function PreviewPage({ id, onNavigate }) {
  const [wp, setWp] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get("/wallpapers/" + id)
      .then(w => {
        setWp(w);
        return api.get("/wallpapers?category=" + encodeURIComponent(w.category));
      })
      .then(all => setRelated(all.filter(w => w.id !== id).slice(0, 4)))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  const handleDownload = async () => {
    if (!wp) return;
    await api.post("/wallpapers/" + wp.id + "/download", {}).catch(() => {});
    const a = document.createElement("a");
    a.href = imgUrl(wp, "full");
    a.download = wp.title.replace(/\s+/g, "-") + "." + wp.filename.split(".").pop();
    a.target = "_blank";
    a.click();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 3000);
  };

  if (loading) return <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif" }}><TopNav onNavigate={onNavigate}/><Spinner/></div>;
  if (!wp) return null;

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif" }}>
      <TopNav onNavigate={onNavigate}/>
      {/* Breadcrumb */}
      <div style={{ padding:"16px 40px", display:"flex", alignItems:"center", gap:8, fontSize:13 }}>
        <span onClick={() => onNavigate("home")} style={{ color:"rgba(255,255,255,0.4)", cursor:"pointer" }}>Home</span>
        <span style={{ color:"rgba(255,255,255,0.2)" }}>›</span>
        <span onClick={() => onNavigate("category/" + wp.category)} style={{ color:"rgba(255,255,255,0.4)", cursor:"pointer" }}>{wp.category}</span>
        <span style={{ color:"rgba(255,255,255,0.2)" }}>›</span>
        <span style={{ color:"rgba(255,255,255,0.7)" }}>{wp.title}</span>
      </div>

      <div style={{ padding:"0 40px 60px", display:"grid", gridTemplateColumns:"1fr 340px", gap:40, maxWidth:1400, margin:"0 auto" }}>
        {/* Image */}
        <div>
          <div style={{ borderRadius:16, overflow:"hidden", aspectRatio:"16/9", background:"#111", boxShadow:"0 30px 80px rgba(0,0,0,0.6)" }}>
            <img src={imgUrl(wp, "thumb")} alt={wp.title} style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
          </div>
          {related.length > 0 && (
            <div style={{ marginTop:40 }}>
              <h3 style={{ fontFamily:"'Playfair Display',serif", fontSize:22, marginBottom:16 }}>More in {wp.category}</h3>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:12 }}>
                {related.map(w => <WallpaperCard key={w.id} wp={w} onClick={() => onNavigate("preview/" + w.id)}/>)}
              </div>
            </div>
          )}
        </div>

        {/* Info */}
        <div style={{ paddingTop:8 }}>
          <div style={{ fontSize:11, letterSpacing:3, color:"#7c3aed", textTransform:"uppercase", marginBottom:8 }}>{wp.category}</div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:30, fontWeight:700, margin:"0 0 14px", lineHeight:1.2 }}>{wp.title}</h1>
          {wp.description && <p style={{ color:"rgba(255,255,255,0.6)", lineHeight:1.7, marginBottom:24 }}>{wp.description}</p>}

          <div style={{ background:"rgba(255,255,255,0.05)", borderRadius:12, padding:20, marginBottom:24 }}>
            {[
              ["Resolution", wp.resolution || "—"],
              ["Category", wp.category],
              ["Downloads", (wp.downloads || 0).toLocaleString()],
              ["Added", new Date(wp.created_at).toLocaleDateString("en-US", { year:"numeric", month:"long", day:"numeric" })],
            ].map(([k, v]) => (
              <div key={k} style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
                <span style={{ color:"rgba(255,255,255,0.4)", fontSize:13 }}>{k}</span>
                <span style={{ fontSize:13, fontWeight:500 }}>{v}</span>
              </div>
            ))}
          </div>

          {wp.tags.length > 0 && (
            <div style={{ marginBottom:28 }}>
              <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)", marginBottom:10, display:"flex", alignItems:"center", gap:6 }}>
                <TagIcon size={13} stroke="rgba(255,255,255,0.4)"/>
                {wp.aiTagged ? "AI-Generated Tags" : "Tags"}
              </div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {wp.tags.map(tag => (
                  <span key={tag} onClick={() => onNavigate("search/" + encodeURIComponent(tag))} style={{ background:"rgba(124,58,237,0.2)", border:"1px solid rgba(124,58,237,0.3)", borderRadius:20, padding:"4px 12px", fontSize:12, color:"#c4b5fd", cursor:"pointer" }}>#{tag}</span>
                ))}
              </div>
            </div>
          )}

          <button onClick={handleDownload} style={{
            width:"100%", padding:"16px", borderRadius:12, border:"none", cursor:"pointer", fontSize:16, fontWeight:600,
            background: downloaded ? "linear-gradient(135deg,#059669,#10b981)" : "linear-gradient(135deg,#7c3aed,#4f46e5)",
            color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", gap:10,
            boxShadow:"0 8px 30px rgba(124,58,237,0.4)", transition:"all 0.3s",
          }}>
            {downloaded ? "✓ Downloading!" : <><DownloadIcon size={18}/> Download Original</>}
          </button>
          <p style={{ textAlign:"center", fontSize:12, color:"rgba(255,255,255,0.3)", marginTop:10 }}>
            Full resolution · {wp.resolution || "Original quality"}
          </p>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// CATEGORY PAGE
// ═══════════════════════════════════════════════════════════════════════════
function CategoryPage({ category, onNavigate }) {
  const [wallpapers, setWallpapers] = useState([]);
  const [selected, setSelected] = useState(category || "All");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = selected === "All" ? "/wallpapers" : "/wallpapers?category=" + encodeURIComponent(selected);
    api.get(url).then(setWallpapers).catch(console.error).finally(() => setLoading(false));
  }, [selected]);

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <TopNav onNavigate={onNavigate}/>
      <div style={{ padding:"24px 40px 0" }}>
        <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:36, fontWeight:700, margin:"0 0 24px" }}>
          {selected === "All" ? "All Wallpapers" : selected}
          <span style={{ fontSize:16, color:"rgba(255,255,255,0.35)", fontFamily:"'DM Sans',sans-serif", marginLeft:12 }}>{wallpapers.length} wallpapers</span>
        </h1>
        <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:32 }}>
          {["All", ...CATEGORIES].map(cat => (
            <button key={cat} onClick={() => setSelected(cat)} style={{
              background: selected===cat ? "linear-gradient(135deg,#7c3aed,#4f46e5)" : "rgba(255,255,255,0.06)",
              border: selected===cat ? "none" : "1px solid rgba(255,255,255,0.1)",
              borderRadius:20, padding:"8px 18px", color:"#fff", cursor:"pointer", fontSize:13, fontWeight:selected===cat?600:400, transition:"all 0.2s"
            }}>{cat}</button>
          ))}
        </div>
      </div>
      {loading ? <Spinner/> : (
        <div style={{ padding:"0 40px", display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))", gap:16 }}>
          {wallpapers.map(wp => <WallpaperCard key={wp.id} wp={wp} onClick={w => onNavigate("preview/" + w.id)}/>)}
          {wallpapers.length === 0 && <div style={{ gridColumn:"1/-1", textAlign:"center", padding:60, color:"rgba(255,255,255,0.3)" }}>No wallpapers in this category yet.</div>}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// SEARCH PAGE
// ═══════════════════════════════════════════════════════════════════════════
function SearchPage({ initialQuery, onNavigate }) {
  const [query, setQuery] = useState(initialQuery || "");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const performSearch = useCallback(async (q) => {
    if (!q.trim()) { setResults([]); return; }
    setSearching(true);
    try {
      const data = await api.get("/wallpapers?search=" + encodeURIComponent(q));
      setResults(data);
    } catch (e) { console.error(e); }
    setSearching(false);
  }, []);

  useEffect(() => { if (initialQuery) performSearch(initialQuery); }, [initialQuery]);

  const handleSubmit = (e) => { e.preventDefault(); performSearch(query); };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <TopNav onNavigate={onNavigate} showSearch={false}/>
      <div style={{ padding:"24px 40px" }}>
        <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:36, fontWeight:700, margin:"0 0 24px" }}>Search</h1>
        <form onSubmit={handleSubmit} style={{ display:"flex", maxWidth:600, marginBottom:32 }}>
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search by subject, color, mood, tag..."
            style={{ flex:1, padding:"14px 20px", background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.15)", borderRight:"none", borderRadius:"10px 0 0 10px", color:"#fff", fontSize:15, outline:"none" }}
          />
          <button type="submit" style={{ background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:"0 10px 10px 0", padding:"0 24px", cursor:"pointer", color:"#fff", fontSize:15, fontWeight:600 }}>Search</button>
        </form>

        {!query && (
          <div>
            <div style={{ fontSize:13, color:"rgba(255,255,255,0.4)", marginBottom:12 }}>Popular tags</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:10 }}>
              {["mountains","ocean","city","abstract","forest","space","sunset","minimal","animals","architecture","anime","cars","technology","people","food","travel"].map(t => (
                <span key={t} onClick={() => { setQuery(t); performSearch(t); }} style={{ background:"rgba(124,58,237,0.15)", border:"1px solid rgba(124,58,237,0.25)", borderRadius:20, padding:"8px 18px", fontSize:13, color:"#c4b5fd", cursor:"pointer" }}>#{t}</span>
              ))}
            </div>
          </div>
        )}

        {searching && <Spinner/>}

        {!searching && results.length > 0 && (
          <div>
            <div style={{ fontSize:13, color:"rgba(255,255,255,0.4)", marginBottom:16 }}>{results.length} results for "{query}"</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))", gap:16 }}>
              {results.map(wp => <WallpaperCard key={wp.id} wp={wp} onClick={w => onNavigate("preview/" + w.id)}/>)}
            </div>
          </div>
        )}
        {!searching && query && results.length === 0 && (
          <div style={{ textAlign:"center", padding:60, color:"rgba(255,255,255,0.3)" }}>No results for "{query}"</div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN UPLOAD PAGE
// ═══════════════════════════════════════════════════════════════════════════
function AdminUploadPage({ onNavigate }) {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ step:"", pct:0 });

  const handleFiles = (fileList) => {
    const imgs = Array.from(fileList).filter(f => f.type.startsWith("image/"));
    setFiles(prev => [...prev, ...imgs.map(f => ({ file: f, preview: URL.createObjectURL(f) }))]);
  };

  const removeFile = (idx) => setFiles(f => f.filter((_, i) => i !== idx));

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);

    // Step 1: upload files to server
    setProgress({ step:"Uploading images...", pct:20 });
    const formData = new FormData();
    files.forEach(({ file }) => formData.append("images", file));

    let uploaded;
    try {
      const r = await fetch(API + "/wallpapers/upload", { method:"POST", body:formData });
      uploaded = await r.json();
    } catch (e) {
      alert("Upload failed: " + e.message);
      setUploading(false);
      return;
    }

    // Step 2: AI tag each uploaded image
    setProgress({ step:"AI analyzing images...", pct:40 });
    const updated = [];
    for (let i = 0; i < uploaded.length; i++) {
      const wp = uploaded[i];
      setProgress({ step:`AI tagging ${i+1}/${uploaded.length}...`, pct: 40 + Math.round((i/uploaded.length)*50) });
      const ai = await autoTagImage(imgUrl(wp, "thumb"));
      // Save AI tags back to server
      const saved = await api.put("/wallpapers/" + wp.id, {
        title: ai.title || wp.title,
        category: ai.category || wp.category,
        description: ai.description || "",
        tags: ai.tags || [],
        resolution: wp.resolution,
        ai_tagged: true,
      }).catch(() => wp);
      updated.push(saved);
    }

    setProgress({ step:"Done!", pct:100 });
    setUploading(false);
    setFiles([]);
    onNavigate("admin/edit-batch/" + updated.map(w => w.id).join(","));
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <div style={{ padding:"24px 40px", display:"flex", alignItems:"center", gap:16 }}>
        <button onClick={() => onNavigate("admin")} style={{ background:"rgba(255,255,255,0.08)", border:"none", borderRadius:20, padding:"8px 16px", color:"#fff", cursor:"pointer", fontSize:13 }}>← Dashboard</button>
        <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:30, fontWeight:700, margin:0 }}>Upload Wallpapers</h1>
      </div>

      <div style={{ padding:"0 40px", maxWidth:800 }}>
        <div
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
          onClick={() => document.getElementById("fileInput").click()}
          style={{ border:"2px dashed rgba(124,58,237,0.4)", borderRadius:20, padding:60, textAlign:"center", background:"rgba(124,58,237,0.04)", cursor:"pointer", marginBottom:32 }}
        >
          <input id="fileInput" type="file" multiple accept="image/*" style={{ display:"none" }} onChange={e => handleFiles(e.target.files)}/>
          <UploadIcon size={48} stroke="rgba(124,58,237,0.5)"/>
          <div style={{ marginTop:16, fontSize:18, fontWeight:600 }}>Drop images here or click to browse</div>
          <div style={{ color:"rgba(255,255,255,0.4)", fontSize:14, marginTop:8 }}>JPG · PNG · WebP · Up to 50MB each · Multiple files</div>
        </div>

        {files.length > 0 && (
          <div style={{ marginBottom:32 }}>
            <div style={{ fontSize:14, color:"rgba(255,255,255,0.5)", marginBottom:14 }}>{files.length} file(s) selected</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))", gap:10 }}>
              {files.map((f, i) => (
                <div key={i} style={{ position:"relative", borderRadius:10, overflow:"hidden", aspectRatio:"16/9", background:"#111" }}>
                  <img src={f.preview} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                  <button onClick={() => removeFile(i)} style={{ position:"absolute", top:4, right:4, background:"rgba(0,0,0,0.7)", border:"none", borderRadius:"50%", width:22, height:22, cursor:"pointer", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", padding:0 }}>
                    <XIcon size={12}/>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {uploading && (
          <div style={{ marginBottom:24, background:"rgba(124,58,237,0.1)", borderRadius:12, padding:20 }}>
            <div style={{ display:"flex", justifyContent:"space-between", marginBottom:10, fontSize:14 }}>
              <span style={{ display:"flex", alignItems:"center", gap:8 }}><SparkleIcon size={14} stroke="#7c3aed"/>{progress.step}</span>
              <span style={{ color:"#7c3aed", fontWeight:600 }}>{progress.pct}%</span>
            </div>
            <div style={{ background:"rgba(255,255,255,0.1)", borderRadius:20, height:6, overflow:"hidden" }}>
              <div style={{ background:"linear-gradient(90deg,#7c3aed,#4f46e5)", height:"100%", width:progress.pct+"%", transition:"width 0.4s", borderRadius:20 }}/>
            </div>
          </div>
        )}

        <button onClick={handleUpload} disabled={files.length===0||uploading} style={{
          background: files.length===0||uploading ? "rgba(124,58,237,0.3)" : "linear-gradient(135deg,#7c3aed,#4f46e5)",
          border:"none", borderRadius:12, padding:"16px 40px", color:"#fff",
          cursor: files.length===0||uploading ? "not-allowed" : "pointer",
          fontSize:16, fontWeight:600, display:"flex", alignItems:"center", gap:10
        }}>
          <UploadIcon size={18}/>
          {uploading ? "Processing..." : `Upload${files.length>0?" "+files.length+" Image(s)":""} & AI Tag`}
        </button>
        <p style={{ color:"rgba(255,255,255,0.3)", fontSize:13, marginTop:12 }}>
          Server generates compressed thumbnails automatically. Claude AI tags each image for search.
        </p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN EDIT BATCH
// ═══════════════════════════════════════════════════════════════════════════
function AdminEditBatchPage({ ids, onNavigate }) {
  const [items, setItems] = useState([]);
  const [saved, setSaved] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all(ids.map(id => api.get("/wallpapers/" + id)))
      .then(setItems).catch(console.error).finally(() => setLoading(false));
  }, []);

  const update = (idx, field, val) => setItems(prev => prev.map((e, i) => i===idx ? {...e,[field]:val} : e));
  const updateTags = (idx, val) => update(idx, "tags", val.split(",").map(t=>t.trim()).filter(Boolean));

  const saveItem = async (idx) => {
    const wp = items[idx];
    await api.put("/wallpapers/" + wp.id, { title:wp.title, category:wp.category, description:wp.description, tags:wp.tags, resolution:wp.resolution, ai_tagged:wp.aiTagged });
    setSaved(s => ({...s,[idx]:true}));
    setTimeout(() => setSaved(s => ({...s,[idx]:false})), 2000);
  };

  const saveAll = async () => {
    await Promise.all(items.map((wp) => api.put("/wallpapers/" + wp.id, { title:wp.title, category:wp.category, description:wp.description, tags:wp.tags, resolution:wp.resolution, ai_tagged:wp.aiTagged })));
    onNavigate("admin");
  };

  if (loading) return <div style={{ minHeight:"100vh", background:"#0a0a0f" }}><Spinner/></div>;

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <div style={{ padding:"24px 40px", display:"flex", alignItems:"center", justifyContent:"space-between", borderBottom:"1px solid rgba(255,255,255,0.07)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          <button onClick={() => onNavigate("admin")} style={{ background:"rgba(255,255,255,0.08)", border:"none", borderRadius:20, padding:"8px 16px", color:"#fff", cursor:"pointer", fontSize:13 }}>← Dashboard</button>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:26, fontWeight:700, margin:0 }}>Review & Edit Details</h1>
        </div>
        <button onClick={saveAll} style={{ background:"linear-gradient(135deg,#059669,#10b981)", border:"none", borderRadius:10, padding:"10px 24px", color:"#fff", cursor:"pointer", fontSize:14, fontWeight:600 }}>
          Save All & Publish →
        </button>
      </div>

      <div style={{ padding:"24px 40px", display:"flex", flexDirection:"column", gap:24 }}>
        {items.map((wp, idx) => (
          <div key={wp.id} style={{ background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:16, padding:24, display:"grid", gridTemplateColumns:"220px 1fr", gap:24 }}>
            <div>
              <div style={{ borderRadius:10, overflow:"hidden", aspectRatio:"16/9", background:"#111", marginBottom:10 }}>
                <img src={imgUrl(wp, "thumb")} alt={wp.title} style={{ width:"100%", height:"100%", objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
              </div>
              <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)" }}>{wp.resolution}</div>
              {wp.aiTagged && <div style={{ display:"flex", alignItems:"center", gap:5, color:"#c4b5fd", fontSize:12, marginTop:4 }}><SparkleIcon size={12} stroke="#c4b5fd"/> AI Auto-tagged</div>}
            </div>

            <div style={{ display:"grid", gap:14 }}>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <div>
                  <label style={labelStyle}>Title</label>
                  <input value={wp.title} onChange={e=>update(idx,"title",e.target.value)} style={inputStyle}/>
                </div>
                <div>
                  <label style={labelStyle}>Category</label>
                  <select value={wp.category} onChange={e=>update(idx,"category",e.target.value)} style={{...inputStyle,cursor:"pointer"}}>
                    {CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label style={labelStyle}>Description</label>
                <textarea value={wp.description} onChange={e=>update(idx,"description",e.target.value)} rows={2} style={{...inputStyle,resize:"vertical"}}/>
              </div>
              <div>
                <label style={labelStyle}>Tags (comma-separated)</label>
                <input value={wp.tags.join(", ")} onChange={e=>updateTags(idx,e.target.value)} style={inputStyle} placeholder="mountain, sunset, landscape..."/>
              </div>
              <div style={{ display:"flex", justifyContent:"flex-end" }}>
                <button onClick={()=>saveItem(idx)} style={{ background:saved[idx]?"linear-gradient(135deg,#059669,#10b981)":"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:8, padding:"8px 22px", color:"#fff", cursor:"pointer", fontSize:13, fontWeight:600 }}>
                  {saved[idx] ? "✓ Saved" : "Save"}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN DASHBOARD
// ═══════════════════════════════════════════════════════════════════════════
function AdminDashboard({ onNavigate }) {
  const [wallpapers, setWallpapers] = useState([]);
  const [stats, setStats] = useState(null);
  const [filter, setFilter] = useState("All");
  const [loading, setLoading] = useState(true);

  const reload = () => {
    setLoading(true);
    Promise.all([api.get("/wallpapers"), api.get("/stats")])
      .then(([wps, s]) => { setWallpapers(wps); setStats(s); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };
  useEffect(reload, []);

  const filtered = filter==="All" ? wallpapers : wallpapers.filter(w=>w.category===filter);

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this wallpaper? This will remove the image files permanently.")) return;
    await api.delete("/wallpapers/" + id);
    reload();
  };

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <div style={{ padding:"24px 40px", display:"flex", alignItems:"center", justifyContent:"space-between", borderBottom:"1px solid rgba(255,255,255,0.07)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:16 }}>
          <button onClick={() => onNavigate("home")} style={{ background:"rgba(255,255,255,0.08)", border:"none", borderRadius:20, padding:"8px 16px", color:"#fff", cursor:"pointer", fontSize:13, display:"flex", alignItems:"center", gap:6 }}>
            <HomeIcon size={14}/> Home
          </button>
          <div style={{ fontFamily:"'Playfair Display',serif", fontSize:26, fontWeight:700 }}>Admin Dashboard</div>
        </div>
        <div style={{ display:"flex", gap:10 }}>
          <button onClick={reload} style={{ background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:10, padding:"10px 18px", color:"#fff", cursor:"pointer", fontSize:14, display:"flex", alignItems:"center", gap:6 }}>
            <RefreshIcon size={15}/> Refresh
          </button>
          <button onClick={() => onNavigate("admin/upload")} style={{ background:"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:10, padding:"10px 24px", color:"#fff", cursor:"pointer", fontSize:14, fontWeight:600, display:"flex", alignItems:"center", gap:8 }}>
            <UploadIcon size={16}/> Upload Images
          </button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div style={{ padding:"24px 40px", display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:16 }}>
          {[
            ["Total Wallpapers", stats.total, "#7c3aed"],
            ["Categories", CATEGORIES.length, "#4f46e5"],
            ["AI Tagged", stats.aiTagged, "#8b5cf6"],
            ["Total Downloads", stats.downloads.toLocaleString(), "#6366f1"],
          ].map(([label, val, color]) => (
            <div key={label} style={{ background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)", borderRadius:12, padding:20 }}>
              <div style={{ fontSize:28, fontWeight:700, color, fontFamily:"'Playfair Display',serif" }}>{val}</div>
              <div style={{ fontSize:13, color:"rgba(255,255,255,0.5)", marginTop:4 }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter */}
      <div style={{ padding:"0 40px 20px", display:"flex", gap:8, flexWrap:"wrap" }}>
        {["All", ...CATEGORIES].map(c => (
          <button key={c} onClick={() => setFilter(c)} style={{ background:filter===c?"rgba(124,58,237,0.3)":"rgba(255,255,255,0.05)", border:filter===c?"1px solid rgba(124,58,237,0.5)":"1px solid rgba(255,255,255,0.08)", borderRadius:20, padding:"6px 16px", color:filter===c?"#c4b5fd":"rgba(255,255,255,0.6)", cursor:"pointer", fontSize:13, transition:"all 0.2s" }}>{c}</button>
        ))}
      </div>

      {loading ? <Spinner/> : (
        <div style={{ padding:"0 40px" }}>
          <div style={{ background:"rgba(255,255,255,0.03)", border:"1px solid rgba(255,255,255,0.07)", borderRadius:14, overflow:"hidden" }}>
            <div style={{ display:"grid", gridTemplateColumns:"60px 1fr 110px 130px 90px 110px 100px", padding:"12px 16px", borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
              {["","Title","Category","Tags","Res","Added","Actions"].map(h => (
                <div key={h} style={{ fontSize:11, color:"rgba(255,255,255,0.35)", fontWeight:600, letterSpacing:1, textTransform:"uppercase" }}>{h}</div>
              ))}
            </div>
            {filtered.map(wp => (
              <div key={wp.id} style={{ display:"grid", gridTemplateColumns:"60px 1fr 110px 130px 90px 110px 100px", padding:"12px 16px", borderBottom:"1px solid rgba(255,255,255,0.04)", alignItems:"center" }}>
                <div style={{ width:48, height:32, borderRadius:6, overflow:"hidden", background:"#111" }}>
                  <img src={imgUrl(wp,"thumb")} alt={wp.title} style={{ width:"100%", height:"100%", objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
                </div>
                <div>
                  <div style={{ fontSize:13, fontWeight:600, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis", maxWidth:220 }}>{wp.title}</div>
                  {wp.aiTagged && <span style={{ fontSize:10, color:"#c4b5fd" }}>✦ AI</span>}
                </div>
                <div style={{ fontSize:12, color:"rgba(255,255,255,0.5)" }}>{wp.category}</div>
                <div style={{ fontSize:11, color:"rgba(255,255,255,0.35)", whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{wp.tags.slice(0,3).join(", ")}</div>
                <div style={{ fontSize:12, color:"rgba(255,255,255,0.4)" }}>{wp.resolution||"—"}</div>
                <div style={{ fontSize:12, color:"rgba(255,255,255,0.35)" }}>{new Date(wp.created_at).toLocaleDateString()}</div>
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={() => onNavigate("preview/"+wp.id)} style={actionBtn}><EyeIcon size={13}/></button>
                  <button onClick={() => onNavigate("admin/edit/"+wp.id)} style={actionBtn}><EditIcon size={13}/></button>
                  <button onClick={() => handleDelete(wp.id)} style={{...actionBtn, background:"rgba(239,68,68,0.15)", borderColor:"rgba(239,68,68,0.2)"}}>
                    <XIcon size={13} stroke="#f87171"/>
                  </button>
                </div>
              </div>
            ))}
            {filtered.length===0 && <div style={{ padding:40, textAlign:"center", color:"rgba(255,255,255,0.3)" }}>No wallpapers yet.</div>}
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ADMIN SINGLE EDIT
// ═══════════════════════════════════════════════════════════════════════════
function AdminEditPage({ id, onNavigate }) {
  const [wp, setWp] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.get("/wallpapers/" + id).then(setWp).catch(console.error).finally(() => setLoading(false));
  }, [id]);

  const update = (field, val) => setWp(p => ({...p,[field]:val}));

  const handleSave = async () => {
    await api.put("/wallpapers/" + wp.id, { title:wp.title, category:wp.category, description:wp.description, tags:wp.tags, resolution:wp.resolution, ai_tagged:wp.aiTagged });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) return <div style={{ minHeight:"100vh", background:"#0a0a0f" }}><Spinner/></div>;
  if (!wp) return null;

  return (
    <div style={{ minHeight:"100vh", background:"#0a0a0f", color:"#fff", fontFamily:"'DM Sans',sans-serif", paddingBottom:80 }}>
      <div style={{ padding:"24px 40px", display:"flex", alignItems:"center", gap:16 }}>
        <button onClick={() => onNavigate("admin")} style={{ background:"rgba(255,255,255,0.08)", border:"none", borderRadius:20, padding:"8px 16px", color:"#fff", cursor:"pointer", fontSize:13 }}>← Dashboard</button>
        <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:28, fontWeight:700, margin:0 }}>Edit Wallpaper</h1>
      </div>

      <div style={{ padding:"0 40px", maxWidth:700, display:"flex", flexDirection:"column", gap:20 }}>
        <div style={{ borderRadius:14, overflow:"hidden", aspectRatio:"16/9", background:"#111" }}>
          <img src={imgUrl(wp,"thumb")} alt={wp.title} style={{ width:"100%", height:"100%", objectFit:"cover" }} onError={e=>e.target.style.display="none"}/>
        </div>
        {[
          {label:"Title",field:"title",type:"input"},
          {label:"Description",field:"description",type:"textarea"},
          {label:"Resolution (e.g. 3840×2160)",field:"resolution",type:"input"},
        ].map(({label,field,type}) => (
          <div key={field}>
            <label style={labelStyle}>{label}</label>
            {type==="textarea"
              ? <textarea value={wp[field]||""} onChange={e=>update(field,e.target.value)} rows={3} style={{...inputStyle,resize:"vertical"}}/>
              : <input value={wp[field]||""} onChange={e=>update(field,e.target.value)} style={inputStyle}/>
            }
          </div>
        ))}
        <div>
          <label style={labelStyle}>Category</label>
          <select value={wp.category} onChange={e=>update("category",e.target.value)} style={{...inputStyle,cursor:"pointer"}}>
            {CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label style={labelStyle}>Tags (comma-separated)</label>
          <input value={(wp.tags||[]).join(", ")} onChange={e=>update("tags",e.target.value.split(",").map(t=>t.trim()).filter(Boolean))} style={inputStyle} placeholder="mountain, sunset, landscape..."/>
        </div>
        <button onClick={handleSave} style={{ background:saved?"linear-gradient(135deg,#059669,#10b981)":"linear-gradient(135deg,#7c3aed,#4f46e5)", border:"none", borderRadius:12, padding:14, color:"#fff", cursor:"pointer", fontSize:16, fontWeight:600, transition:"all 0.3s" }}>
          {saved ? "✓ Saved!" : "Save Changes"}
        </button>
      </div>
    </div>
  );
}

// ── Shared styles ──────────────────────────────────────────────────────────
const labelStyle = { fontSize:12, color:"rgba(255,255,255,0.4)", display:"block", marginBottom:8 };
const inputStyle = { width:"100%", padding:"10px 14px", background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, color:"#fff", fontSize:14, outline:"none", boxSizing:"border-box", fontFamily:"'DM Sans',sans-serif" };
const actionBtn = { background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:6, padding:"5px 8px", cursor:"pointer", color:"#fff", display:"flex", alignItems:"center" };

// ═══════════════════════════════════════════════════════════════════════════
// APP SHELL / ROUTER
// ═══════════════════════════════════════════════════════════════════════════
export default function WallcraftApp() {
  const [route, setRoute] = useState("home");

  const onNavigate = (r) => { setRoute(r); window.scrollTo(0,0); };

  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=DM+Sans:wght@400;500;600&display=swap";
    document.head.appendChild(link);
  }, []);

  const [page, p1, p2] = route.split("/");

  if (page === "home")       return <HomePage onNavigate={onNavigate}/>;
  if (page === "search")     return <SearchPage initialQuery={p1 ? decodeURIComponent(p1) : ""} onNavigate={onNavigate}/>;
  if (page === "categories") return <CategoryPage category={null} onNavigate={onNavigate}/>;
  if (page === "category")   return <CategoryPage category={p1} onNavigate={onNavigate}/>;
  if (page === "preview")    return <PreviewPage id={p1} onNavigate={onNavigate}/>;
  if (page === "admin") {
    if (!p1)                          return <AdminDashboard onNavigate={onNavigate}/>;
    if (p1 === "upload")              return <AdminUploadPage onNavigate={onNavigate}/>;
    if (p1 === "edit-batch")          return <AdminEditBatchPage ids={p2.split(",").filter(Boolean)} onNavigate={onNavigate}/>;
    if (p1 === "edit")                return <AdminEditPage id={p2} onNavigate={onNavigate}/>;
  }

  return <HomePage onNavigate={onNavigate}/>;
}