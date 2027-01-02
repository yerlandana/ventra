// Reels: a vertical feed of the teacher's short videos, one per screen, swipe up for the next.
// The feed lives in config/reels ({ items: [...] }, newest first); only the teacher can change it.
// A reel is a YouTube link (Shorts or a normal video) or a direct link to a video file (.mp4, Firebase Storage).
// What a student saved is kept in submissions/{email}.reels ({ saved: [ids] }), with a copy on the device.
import { useEffect, useMemo, useRef, useState } from "react";
import { t, useLang } from "./i18n";

export const REEL_TAGS = ["Writing", "Speaking", "Vocabulary", "Grammar", "Listening", "Reading", "Tips"];
const TAG_COLOR = { Writing:"#8A6414", Speaking:"#9B3C6E", Vocabulary:"#1D6B5A", Grammar:"#5F4FD9", Listening:"#2A2680", Reading:"#1D6B5A", Tips:"#B8620A" };
const ACCENT = "#5F4FD9";

export const ytId = (url) => { const m = (url || "").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; };
const isFile = (url) => (/^https?:\/\//i.test(url || "") || /^\/[\w/.-]+$/.test(url || "")) && !ytId(url);

// Shown until the teacher saves the feed for the first time; after that config/reels is the whole list.
export const STARTER_REELS = [
  { id:"advdis-opinion", url:"/course/adv-dis/reel-1-opinion.mp4", caption:"Advantages & Disadvantages: do you need an opinion? One word in the question decides", tag:"Writing" },
  { id:"advdis-67", url:"/course/adv-dis/reel-2-67-percent.mp4", caption:"67% of your Writing score comes from one essay", tag:"Writing" },
  { id:"advdis-peel", url:"/course/adv-dis/reel-3-peel.mp4", caption:"PEEL: why your essay gets Band 5", tag:"Writing" },
  { id:"maps-3-stages", url:"/course/maps/maps-3-stages-reel.mp4", caption:"Maps in IELTS Writing: 3 stages to Band 7+", tag:"Writing" },
  { id:"maps-1", url:"/course/maps/maps-1-introduction.mp4", caption:"Maps, part 1 of 3: Introduction", tag:"Writing" },
  { id:"maps-2", url:"/course/maps/maps-2-overview.mp4", caption:"Maps, part 2 of 3: Overview", tag:"Writing" },
  { id:"maps-3", url:"/course/maps/maps-3-details.mp4", caption:"Maps, part 3 of 3: Details", tag:"Writing" },
];

const localKey = (email) => "ielts8-reels-saved:" + email;
function readLocalSaved(email) {
  try { const v = JSON.parse(localStorage.getItem(localKey(email)) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; }
}
function writeLocalSaved(email, ids) {
  try { localStorage.setItem(localKey(email), JSON.stringify(ids)); } catch (e) { /* kept in memory for this visit */ }
}

// Sends a command to a YouTube iframe that was loaded with enablejsapi=1.
function ytCommand(frame, func) {
  try { frame && frame.contentWindow && frame.contentWindow.postMessage(JSON.stringify({ event:"command", func, args:[] }), "*"); } catch (e) { /* the player keeps its own controls */ }
}

function ReelPlayer({ reel, active, muted, onToggleSound }) {
  const frame = useRef(null);
  const video = useRef(null);
  const id = ytId(reel.url);

  // Native video: play only the reel on screen.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) { v.muted = muted; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    else { v.pause(); }
  }, [active, muted]);

  // YouTube: follow the sound switch once the player is on screen.
  useEffect(() => {
    if (!active || !id) return;
    const tm = setTimeout(() => { ytCommand(frame.current, muted ? "mute" : "unMute"); ytCommand(frame.current, "playVideo"); }, 600);
    return () => clearTimeout(tm);
  }, [active, muted, id]);

  if (id) {
    if (!active) {
      return <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" style={{ width:"100%", height:"100%", objectFit:"cover", filter:"brightness(.75)" }} />;
    }
    const src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${id}&rel=0&modestbranding=1&enablejsapi=1`;
    return <iframe ref={frame} title={reel.caption || "Reel"} src={src} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen
      style={{ width:"100%", height:"100%", border:0, background:"#000" }} />;
  }
  if (isFile(reel.url)) {
    return <video ref={video} src={reel.url} playsInline loop muted={muted} preload={active ? "auto" : "metadata"} onClick={onToggleSound}
      style={{ width:"100%", height:"100%", objectFit:"cover", background:"#000" }} />;
  }
  return <div style={{ color:"#fff", padding:20 }}>{t("This link cannot be played.")}</div>;
}

function SideButton({ label, icon, on, onClick }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={on}
      style={{ display:"flex", flexDirection:"column", alignItems:"center", gap:3, border:"none", background:"none", color:"#fff", cursor:"pointer", fontFamily:"inherit", fontSize:11, fontWeight:700, textShadow:"0 1px 3px rgba(0,0,0,.5)" }}>
      <span style={{ width:46, height:46, borderRadius:"50%", background:on ? ACCENT : "rgba(0,0,0,.38)", display:"grid", placeItems:"center", fontSize:21, backdropFilter:"blur(6px)" }}>{icon}</span>
      {label}
    </button>
  );
}

function AdminBar({ items, onSave }) {
  const [url, setUrl] = useState("");
  const [caption, setCaption] = useState("");
  const [tag, setTag] = useState(REEL_TAGS[0]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const add = async () => {
    const u = url.trim();
    if (!/^https?:\/\//i.test(u)) { setNote("Paste the full link, starting with https://"); return; }
    setBusy(true);
    try {
      await onSave([{ id:String(Date.now()), url:u, caption:caption.trim(), tag, at:new Date().toISOString() }, ...items]);
      setUrl(""); setCaption("");
      setNote(ytId(u) ? "Added. YouTube video: keep it Public or Unlisted with embedding allowed." : "Added. Video file.");
    } catch (e) { setNote("Could not save: " + e.message); }
    setBusy(false);
  };
  const remove = async (id) => {
    if (!window.confirm("Remove this reel?")) return;
    try { await onSave(items.filter(r => r.id !== id)); } catch (e) { setNote("Could not save: " + e.message); }
  };
  const move = async (i, d) => {
    const j = i + d; if (j < 0 || j >= items.length) return;
    const next = items.slice(); [next[i], next[j]] = [next[j], next[i]];
    try { await onSave(next); } catch (e) { setNote("Could not save: " + e.message); }
  };
  const inp = { padding:"9px 11px", borderRadius:10, border:"1px solid #E7E6F0", fontSize:13, fontFamily:"inherit", outline:"none" };

  return (
    <div style={{ background:"#F7F7FB", borderRadius:16, padding:"12px 14px", marginBottom:12 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ border:"none", background:"none", padding:0, fontWeight:800, fontSize:13, color:"#14123F", cursor:"pointer", fontFamily:"inherit" }}>
        🎬 Manage reels ({items.length}) {open ? "▲" : "▼"}
      </button>
      {open && (
        <div style={{ marginTop:10 }}>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://youtube.com/shorts/... or a video file link" aria-label="Reel link" style={{ ...inp, flex:"2 1 260px" }} />
            <input value={caption} onChange={e => setCaption(e.target.value)} placeholder="Caption (shown on the video)" aria-label="Caption" style={{ ...inp, flex:"2 1 200px" }} />
            <select value={tag} onChange={e => setTag(e.target.value)} aria-label="Topic" style={{ ...inp, flex:"0 0 auto" }}>{REEL_TAGS.map(x => <option key={x}>{x}</option>)}</select>
            <button onClick={add} disabled={busy} style={{ padding:"9px 18px", borderRadius:10, border:"none", background:ACCENT, color:"#fff", fontWeight:800, fontSize:13, cursor:"pointer" }}>{busy ? "Saving..." : "Add"}</button>
          </div>
          {note && <div style={{ fontSize:12, marginTop:6, color:/^Could not|^Paste/.test(note) ? "#B3261E" : "#1E7A4F" }}>{note}</div>}
          <div style={{ marginTop:10, maxHeight:220, overflowY:"auto" }}>
            {items.map((r, i) => (
              <div key={r.id} style={{ display:"flex", alignItems:"center", gap:8, padding:"6px 0", borderTop:"1px solid #E7E6F0", fontSize:12.5 }}>
                <span style={{ fontWeight:800, color:TAG_COLOR[r.tag] || "#6E6C8A", minWidth:74 }}>{r.tag}</span>
                <span style={{ flex:1, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{r.caption || r.url}</span>
                <button onClick={() => move(i, -1)} aria-label="Move up" style={{ border:"none", background:"none", cursor:"pointer" }}>↑</button>
                <button onClick={() => move(i, 1)} aria-label="Move down" style={{ border:"none", background:"none", cursor:"pointer" }}>↓</button>
                <button onClick={() => remove(r.id)} aria-label="Remove" style={{ border:"none", background:"none", cursor:"pointer", color:"#B3261E" }}>✕</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReelsPage({ email, isAdmin, feed, saved: savedStore }) {
  useLang();
  const [items, setItems] = useState(null);
  const [saved, setSaved] = useState(() => readLocalSaved(email));
  const [filter, setFilter] = useState("All");
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [height, setHeight] = useState(600);
  const [toast, setToast] = useState("");
  const box = useRef(null);

  useEffect(() => {
    feed.load().then(list => setItems(Array.isArray(list) ? list : STARTER_REELS)).catch(() => setItems(STARTER_REELS));
    savedStore.load().then(ids => {
      if (!Array.isArray(ids)) return;
      const merged = [...new Set([...ids, ...readLocalSaved(email)])];
      setSaved(merged); writeLocalSaved(email, merged);
    }).catch(() => {});
  }, [email]); // eslint-disable-line react-hooks/exhaustive-deps

  // The feed fills the screen below the top bar.
  useEffect(() => {
    const fit = () => { const el = box.current; if (el) setHeight(Math.max(420, window.innerHeight - el.getBoundingClientRect().top - 8)); };
    fit(); window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [items, isAdmin]);

  const shown = useMemo(() => {
    const all = items || [];
    if (filter === "Saved") return all.filter(r => saved.includes(r.id));
    if (filter === "All") return all;
    return all.filter(r => r.tag === filter);
  }, [items, filter, saved]);
  const tags = useMemo(() => REEL_TAGS.filter(x => (items || []).some(r => r.tag === x)), [items]);

  // The reel that fills most of the feed is the one that plays.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    setActive(0); el.scrollTop = 0;
    const obs = new IntersectionObserver(entries => {
      entries.forEach(en => { if (en.isIntersecting && en.intersectionRatio > 0.6) setActive(Number(en.target.dataset.i)); });
    }, { root:el, threshold:[0.6] });
    el.querySelectorAll("[data-i]").forEach(n => obs.observe(n));
    return () => obs.disconnect();
  }, [shown]);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(""), 1600); };
  const toggleSave = (id) => {
    const next = saved.includes(id) ? saved.filter(x => x !== id) : [id, ...saved];
    setSaved(next); writeLocalSaved(email, next);
    savedStore.save(next).catch(() => {});
    flash(next.includes(id) ? t("Saved") : t("Removed from saved"));
  };
  const share = async (r) => {
    const url = ytId(r.url) ? `https://youtube.com/shorts/${ytId(r.url)}` : new URL(r.url, window.location.href).href;
    try {
      if (navigator.share) await navigator.share({ title:"IELTS8", text:r.caption || "IELTS8", url });
      else { await navigator.clipboard.writeText(url); flash(t("Link copied")); }
    } catch (e) { /* the student closed the share sheet */ }
  };
  const go = (i) => {
    const el = box.current, n = el && el.querySelector(`[data-i="${i}"]`);
    if (n) el.scrollTo({ top:n.offsetTop, behavior:"smooth" });
  };
  const onKey = (e) => {
    if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); go(Math.min(active + 1, shown.length - 1)); }
    if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); go(Math.max(active - 1, 0)); }
  };
  const saveFeed = async (next) => { await feed.save(next); setItems(next); };

  const chip = (k, label) => (
    <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}
      style={{ flex:"none", padding:"7px 13px", borderRadius:999, border:"1px solid " + (filter === k ? "#14123F" : "#E7E6F0"), background:filter === k ? "#14123F" : "#fff", color:filter === k ? "#fff" : "#6E6C8A", fontWeight:700, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>{label}</button>
  );

  return (
    <div style={{ maxWidth:520, margin:"0 auto" }}>
      {isAdmin && items && <AdminBar items={items} onSave={saveFeed} />}
      <div style={{ display:"flex", gap:6, overflowX:"auto", paddingBottom:8, scrollbarWidth:"none" }}>
        {chip("All", t("All"))}
        {chip("Saved", "🔖 " + t("Saved"))}
        {tags.map(x => chip(x, x))}
      </div>

      <div style={{ position:"relative" }}>
      <div ref={box} className="reels-feed" tabIndex={0} onKeyDown={onKey} aria-label={t("Reels")} style={{ outline:"none", height, overflowY:"auto", scrollSnapType:"y mandatory", borderRadius:22, background:"#0b0a1f", position:"relative", overscrollBehavior:"contain" }}>
        {items === null && <div style={{ color:"#fff", textAlign:"center", paddingTop:120 }}>{t("Loading...")}</div>}
        {items && shown.length === 0 && (
          <div style={{ color:"#fff", textAlign:"center", padding:"120px 30px" }}>
            <div style={{ fontSize:44 }}>🎬</div>
            <div style={{ fontWeight:800, fontSize:17, marginTop:8 }}>{filter === "Saved" ? t("No saved reels yet") : t("No reels yet")}</div>
            <div style={{ color:"rgba(255,255,255,.7)", fontSize:13.5, marginTop:6 }}>{filter === "Saved" ? t("Tap 🔖 on a reel to keep it here.") : t("New short videos from your teacher will appear here.")}</div>
          </div>
        )}
        {shown.map((r, i) => {
          const near = Math.abs(i - active) <= 1;
          const on = saved.includes(r.id);
          return (
            <section key={r.id} data-i={i} style={{ position:"relative", height, scrollSnapAlign:"start", scrollSnapStop:"always", overflow:"hidden", background:"#000" }}>
              {near ? <ReelPlayer reel={r} active={i === active} muted={muted} onToggleSound={() => setMuted(m => !m)} /> : null}
              <div style={{ position:"absolute", left:0, right:70, bottom:0, padding:"60px 16px 18px", background:"linear-gradient(transparent, rgba(0,0,0,.7))", color:"#fff", pointerEvents:"none" }}>
                {r.tag && <span style={{ display:"inline-block", background:TAG_COLOR[r.tag] || ACCENT, borderRadius:999, padding:"3px 10px", fontSize:11.5, fontWeight:800, marginBottom:6 }}>{r.tag}</span>}
                {r.caption && <div style={{ fontWeight:700, fontSize:15, lineHeight:1.35, textShadow:"0 1px 3px rgba(0,0,0,.5)" }}>{r.caption}</div>}
              </div>
              <div style={{ position:"absolute", right:10, bottom:90, display:"flex", flexDirection:"column", gap:16 }}>
                <SideButton label={muted ? t("Sound") : t("Mute")} icon={muted ? "🔇" : "🔊"} on={!muted} onClick={() => setMuted(m => !m)} />
                <SideButton label={on ? t("Saved") : t("Save")} icon="🔖" on={on} onClick={() => toggleSave(r.id)} />
                <SideButton label={t("Share")} icon="↗" onClick={() => share(r)} />
                {i < shown.length - 1 && <SideButton label={t("Next")} icon="⌄" onClick={() => go(i + 1)} />}
              </div>
              {i === 0 && shown.length > 1 && active === 0 && (
                <div aria-hidden="true" style={{ position:"absolute", top:14, left:0, right:0, textAlign:"center", color:"rgba(255,255,255,.85)", fontSize:12, fontWeight:700, pointerEvents:"none" }}>↑ {t("Swipe up for the next reel")}</div>
              )}
            </section>
          );
        })}
      </div>
      {toast && <div role="status" style={{ position:"absolute", bottom:20, left:"50%", transform:"translateX(-50%)", background:"rgba(0,0,0,.75)", color:"#fff", padding:"8px 14px", borderRadius:999, fontSize:13, fontWeight:700, pointerEvents:"none" }}>{toast}</div>}
      </div>
    </div>
  );
}
