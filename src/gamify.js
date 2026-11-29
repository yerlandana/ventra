// Game layer of the platform: levels from points, a daily streak, three daily quests, confetti and level-up.
// Everything is computed from progress/{email} (step timestamps and points), so nothing new is stored in
// Firestore. The last level a student has seen is kept on the device to show the level-up screen once.
import { useEffect, useState } from "react";
import { t } from "./i18n";

export const LEVELS = [
  { min: 0, name: "Rookie", icon: "🌱" },
  { min: 60, name: "Word Hunter", icon: "🔎" },
  { min: 150, name: "Fast Learner", icon: "⚡" },
  { min: 280, name: "Grammar Ninja", icon: "🥷" },
  { min: 450, name: "Band 6 Ready", icon: "🎯" },
  { min: 650, name: "Essay Warrior", icon: "⚔️" },
  { min: 900, name: "Band 7 Pro", icon: "🚀" },
  { min: 1200, name: "IELTS Master", icon: "👑" },
  { min: 1600, name: "Band 8 Legend", icon: "🏆" },
];

export function levelFor(points) {
  let i = 0;
  while (i < LEVELS.length - 1 && points >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i], next = LEVELS[i + 1];
  const pct = next ? (points - cur.min) / (next.min - cur.min) : 1;
  return { n: i + 1, ...cur, next, pct: Math.max(0, Math.min(1, pct)), toNext: next ? next.min - points : 0 };
}

export const totalPoints = (progress) =>
  Object.entries(progress || {}).filter(([k]) => k !== "__meta").reduce((s, [, v]) => s + ((v && v.points) || 0), 0);

const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

// Every lesson step a student submits carries a time; those times are their study days.
function activity(progress) {
  const items = [];
  Object.entries(progress || {}).forEach(([lessonId, v]) => {
    if (lessonId === "__meta" || !v) return;
    Object.entries(v.steps || {}).forEach(([step, s]) => { if (s && s.at) items.push({ lessonId, step, at: s.at, data: s }); });
    if (v.completedAt) items.push({ lessonId, step: "complete", at: v.completedAt });
  });
  return items;
}

export function streakOf(progress, extraDates = []) {
  const days = new Set([...activity(progress).map((a) => dayKey(a.at)), ...extraDates.map(dayKey)]);
  const today = new Date();
  const back = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return dayKey(d); };
  // A streak survives until the end of today: yesterday's activity still counts if today has none yet.
  let start = days.has(back(0)) ? 0 : days.has(back(1)) ? 1 : -1;
  let current = 0;
  if (start >= 0) while (days.has(back(start + current))) current++;
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today); d.setDate(d.getDate() - (6 - i));
    return { key: dayKey(d), label: d.toLocaleDateString("en-GB", { weekday: "narrow" }), on: days.has(dayKey(d)), today: i === 6 };
  });
  return { current, today: days.has(back(0)), week };
}

// Three small goals for today. extra: { mockToday, essayToday } from results kept outside lesson progress.
export function questsOf(progress, extra = {}) {
  const today = dayKey(new Date());
  const acts = activity(progress).filter((a) => dayKey(a.at) === today);
  const lessonStep = acts.some((a) => ["video", "slides", "test", "assignment"].includes(a.step));
  const words = acts.some((a) => a.step === "words");
  const testHigh = acts.some((a) => a.step === "test" && a.data && a.data.total && a.data.score / a.data.total >= 0.8);
  return [
    { id: "step", icon: "📘", title: "Finish a lesson step", hint: "Video, slides, test or task", done: lessonStep, go: "courses" },
    { id: "words", icon: "🧩", title: "Play a Words game", hint: "Any lesson's Words step", done: words, go: "courses" },
    { id: "power", icon: "🔥", title: "Power move", hint: "Score 80%+ on a test or take a mock test", done: testHigh || !!extra.mockToday || !!extra.essayToday, go: "mocks" },
  ];
}

// ---------- visuals ----------
const CSS = `
.gm-chip{display:inline-flex;align-items:center;gap:8px;background:#F3F1FC;border-radius:999px;padding:5px 12px 5px 6px;font-weight:800;font-size:13px;color:#2A2680;white-space:nowrap;border:none;cursor:pointer;font-family:inherit}
.gm-lv{display:inline-flex;align-items:center;justify-content:center;min-width:26px;height:26px;border-radius:50%;background:linear-gradient(135deg,#C9973A,#E4BF6C);color:#15225A;font-size:12px}
.gm-bar{width:64px;height:6px;border-radius:9px;background:#E4E1F8;overflow:hidden}
.gm-bar i{display:block;height:100%;background:linear-gradient(90deg,#5F4FD9,#9A8BF0);border-radius:9px;transition:width .8s cubic-bezier(.2,.8,.2,1)}
.gm-fire{display:inline-flex;align-items:center;gap:4px;background:#FFF1E6;color:#C2410C;border-radius:999px;padding:6px 11px;font-weight:800;font-size:13px;white-space:nowrap}
.gm-fire.off{background:#F4F4F8;color:#9B9AB2;filter:grayscale(1)}
.gm-fire span{display:inline-block}
.gm-fire.on span{animation:gm-flick 1.6s ease-in-out infinite}
@keyframes gm-flick{0%,100%{transform:scale(1) rotate(-3deg)}50%{transform:scale(1.15) rotate(4deg)}}
.gm-panel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.4fr);gap:14px}
@media (max-width:900px){.gm-panel{grid-template-columns:minmax(0,1fr)}}
.gm-card{background:#fff;border:1px solid #ECEBF3;border-radius:20px;padding:16px 18px;position:relative;overflow:hidden}
.gm-card h4{margin:0 0 10px;font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#8B8AA6}
.gm-big{font-size:30px;font-weight:800;line-height:1}
.gm-week{display:flex;gap:6px;margin-top:12px}
.gm-day{flex:1;text-align:center;font-size:11px;font-weight:700;color:#9B9AB2}
.gm-day i{display:flex;align-items:center;justify-content:center;height:30px;border-radius:10px;background:#F4F4F8;margin-bottom:4px;font-style:normal;font-size:15px}
.gm-day.on i{background:#FFE7D3}
.gm-day.today i{outline:2px solid #F59E0B;outline-offset:1px}
.gm-xpbar{height:12px;border-radius:9px;background:#F1EFFC;overflow:hidden;margin:12px 0 6px}
.gm-xpbar i{display:block;height:100%;background:linear-gradient(90deg,#5F4FD9,#C9973A);border-radius:9px;transition:width 1s cubic-bezier(.2,.8,.2,1)}
.gm-quest{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:none;background:#F7F7FB;border-radius:14px;padding:10px 12px;margin-bottom:8px;cursor:pointer;font-family:inherit;color:#14123F;transition:transform .15s}
.gm-quest:hover{transform:translateX(3px)}
.gm-quest.done{background:#E9F6EC}
.gm-quest .ic{font-size:20px;width:34px;height:34px;display:flex;align-items:center;justify-content:center;background:#fff;border-radius:10px}
.gm-quest .ck{margin-left:auto;width:24px;height:24px;border-radius:50%;border:2px solid #D6D3EA;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#fff;flex-shrink:0}
.gm-quest.done .ck{background:#2F8F5B;border-color:#2F8F5B;animation:gm-pop .4s cubic-bezier(.2,.8,.2,1.5)}
.gm-chest{display:flex;align-items:center;gap:10px;font-size:13.5px;font-weight:800;color:#8A6414;background:#FBF5E6;border-radius:12px;padding:8px 12px}
.gm-chest.open{background:linear-gradient(90deg,#FBF5E6,#FFE9B3);animation:gm-glow 1.8s ease-in-out infinite alternate}
@keyframes gm-glow{to{box-shadow:0 0 0 3px rgba(201,151,58,.35)}}
@keyframes gm-pop{from{transform:scale(.3)}to{transform:scale(1)}}
.gm-confetti{position:fixed;inset:0;pointer-events:none;z-index:2000;overflow:hidden}
.gm-confetti i{position:absolute;top:-12px;width:9px;height:14px;border-radius:2px;animation:gm-fall linear forwards}
@keyframes gm-fall{to{transform:translate3d(var(--dx),110vh,0) rotate(var(--r))}}
.gm-xp{position:fixed;left:50%;top:38%;transform:translate(-50%,-50%);z-index:2001;pointer-events:none;font-weight:900;font-size:44px;color:#C9973A;text-shadow:0 4px 0 #15225A,0 10px 30px rgba(0,0,0,.25);animation:gm-rise 1.6s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes gm-rise{0%{opacity:0;transform:translate(-50%,-20%) scale(.6)}20%{opacity:1;transform:translate(-50%,-50%) scale(1.1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-120%) scale(1)}}
.gm-modal{position:fixed;inset:0;z-index:2002;display:flex;align-items:center;justify-content:center;background:rgba(10,8,38,.72);padding:16px}
.gm-modal-box{background:linear-gradient(160deg,#2A2680,#15225A);color:#fff;border-radius:26px;padding:28px 26px;text-align:center;max-width:360px;width:100%;box-shadow:0 30px 80px rgba(0,0,0,.5);animation:gm-pop .5s cubic-bezier(.2,.8,.2,1.4)}
.gm-modal-box .em{font-size:64px;line-height:1;margin-bottom:8px;animation:gm-flick 1.4s ease-in-out infinite}
.gm-modal-box button{margin-top:18px;border:none;border-radius:12px;padding:12px 22px;background:#C9973A;color:#15225A;font-weight:900;font-size:15px;cursor:pointer;font-family:inherit}
@media (max-width:640px){.gm-hide-sm,.gm-chip .gm-bar{display:none}.gm-chip{padding:5px 10px 5px 5px}}
@media (prefers-reduced-motion:reduce){.gm-confetti{display:none}.gm-xp,.gm-modal-box,.gm-fire.on span,.gm-chest.open,.gm-quest.done .ck{animation:none}}
`;
export const GameStyle = () => <style>{CSS}</style>;

// Top bar: streak flame and level chip. Click opens the dashboard.
export function GameBadge({ points, streak, onClick }) {
  const lv = levelFor(points);
  return (
    <>
      <GameStyle />
      <span className={"gm-fire " + (streak.current ? "on" : "off")} title={streak.current ? t("{n}-day streak", { n: streak.current }) : t("Study today to start a streak")}>
        <span aria-hidden="true">🔥</span>{streak.current}
      </span>
      <button type="button" className="gm-chip" onClick={onClick} title={lv.next ? t("{n} XP to {name}", { n: lv.toNext, name: lv.next.name }) : t("Top level")}>
        <span className="gm-lv">{lv.n}</span>
        <span className="gm-hide-sm">{lv.name}</span>
        <span className="gm-bar" aria-hidden="true"><i style={{ width: `${lv.pct * 100}%` }} /></span>
        <span>{points} XP</span>
      </button>
    </>
  );
}

// Dashboard row: level, streak and today's quests.
export function GamePanel({ points, streak, quests, onGo }) {
  const lv = levelFor(points);
  const doneQ = quests.filter((q) => q.done).length;
  return (
    <div className="gm-panel">
      <GameStyle />
      <div className="gm-card">
        <h4>{t("Level")} {lv.n}</h4>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 38 }} aria-hidden="true">{lv.icon}</span>
          <div><div className="gm-big" style={{ fontSize: 22 }}>{lv.name}</div><div style={{ fontSize: 13, color: "#8B8AA6", marginTop: 4 }}>{points} XP</div></div>
        </div>
        <div className="gm-xpbar" aria-hidden="true"><i style={{ width: `${lv.pct * 100}%` }} /></div>
        <div style={{ fontSize: 12.5, color: "#5D5A8C", fontWeight: 700 }}>{lv.next ? t("{n} XP to {name}", { n: lv.toNext, name: `${lv.next.icon} ${lv.next.name}` }) : t("You reached the top level!")}</div>
      </div>
      <div className="gm-card">
        <h4>{t("Streak")}</h4>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className={"gm-fire " + (streak.current ? "on" : "off")} style={{ fontSize: 22, padding: "4px 10px" }}><span aria-hidden="true">🔥</span></span>
          <span className="gm-big">{streak.current}</span><span style={{ fontWeight: 700, color: "#8B8AA6" }}>{t(streak.current === 1 ? "day" : "days")}</span>
        </div>
        <div style={{ fontSize: 12.5, color: "#5D5A8C", fontWeight: 700, marginTop: 6 }}>
          {streak.today ? t("Done for today. Come back tomorrow!") : streak.current ? t("Study today to keep your streak alive!") : t("Finish one step today to start a streak.")}
        </div>
        <div className="gm-week" aria-label={t("Last 7 days")}>
          {streak.week.map((d) => <div key={d.key} className={"gm-day" + (d.on ? " on" : "") + (d.today ? " today" : "")}><i>{d.on ? "🔥" : ""}</i>{d.label}</div>)}
        </div>
      </div>
      <div className="gm-card">
        <h4>{t("Today's quests")} · {doneQ}/{quests.length}</h4>
        {quests.map((q) => (
          <button key={q.id} type="button" className={"gm-quest" + (q.done ? " done" : "")} onClick={() => onGo(q.go)}>
            <span className="ic" aria-hidden="true">{q.icon}</span>
            <span style={{ minWidth: 0 }}><b style={{ fontSize: 14 }}>{t(q.title)}</b><span style={{ display: "block", fontSize: 12, color: "#6E6C8A" }}>{t(q.hint)}</span></span>
            <span className="ck" aria-label={q.done ? t("done") : t("not done")}>{q.done ? "✓" : ""}</span>
          </button>
        ))}
        <div className={"gm-chest" + (doneQ === quests.length ? " open" : "")}>
          <span style={{ fontSize: 20 }} aria-hidden="true">{doneQ === quests.length ? "🎁" : "🔒"}</span>
          {doneQ === quests.length ? t("All quests done! You're on fire today.") : t("Complete all {n} to open today's chest", { n: quests.length })}
        </div>
      </div>
    </div>
  );
}

// Confetti burst; shows for a moment and removes itself. big = more pieces (lesson complete).
export function Confetti({ big }) {
  const [on, setOn] = useState(true);
  useEffect(() => { const t = setTimeout(() => setOn(false), big ? 3600 : 2600); return () => clearTimeout(t); }, [big]);
  if (!on) return null;
  const colors = ["#C9973A", "#E4BF6C", "#5F4FD9", "#2A2680", "#2F8F5B", "#E8743B", "#9A8BF0"];
  const n = big ? 140 : 70;
  return (
    <div className="gm-confetti" aria-hidden="true">
      <GameStyle />
      {Array.from({ length: n }, (_, i) => {
        const r = (k) => { const x = Math.sin((i + 1) * 91.7 + k * 13.3) * 43758.5; return x - Math.floor(x); };
        return <i key={i} style={{ left: `${r(1) * 100}%`, background: colors[i % colors.length], animationDuration: `${1.6 + r(2) * 1.8}s`, animationDelay: `${r(3) * 0.5}s`, "--dx": `${(r(4) - 0.5) * 240}px`, "--r": `${r(5) * 900}deg`, transform: `rotate(${r(6) * 360}deg)` }} />;
      })}
    </div>
  );
}

export function XpBurst({ amount }) {
  return <div className="gm-xp" aria-hidden="true"><GameStyle />+{amount} XP</div>;
}

export function LevelUp({ points, onClose }) {
  const lv = levelFor(points);
  return (
    <div className="gm-modal" role="dialog" aria-modal="true" aria-label={t("Level up")}>
      <GameStyle />
      <Confetti big />
      <div className="gm-modal-box">
        <div className="em" aria-hidden="true">{lv.icon}</div>
        <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: ".14em", color: "#E4BF6C" }}>{t("LEVEL UP!")}</div>
        <div style={{ fontSize: 28, fontWeight: 900, marginTop: 6 }}>Level {lv.n}: {lv.name}</div>
        <div style={{ fontSize: 14, color: "#D9D5F7", marginTop: 8 }}>{lv.next ? t("Next: {name} at {n} XP", { name: `${lv.next.icon} ${lv.next.name}`, n: lv.next.min }) : t("You are a legend. Go get that Band 8!")}</div>
        <button type="button" onClick={onClose} autoFocus>{t("Keep going →")}</button>
      </div>
    </div>
  );
}

// Level the student has already celebrated, kept on the device.
const SEEN = (email) => `ielts8-level-seen-${email}`;
export function seenLevel(email) { try { return Number(localStorage.getItem(SEEN(email)) || 0); } catch (e) { return 0; } }
export function setSeenLevel(email, n) { try { localStorage.setItem(SEEN(email), String(n)); } catch (e) { /* ignore */ } }
