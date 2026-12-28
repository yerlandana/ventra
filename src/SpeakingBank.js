// Speaking World tabs Part 1, Part 2 and Part 3: the season question bank from
// src/speakingQuestions.js first, then IELTS8's own practice sets (passed in as classics).
import React, { useEffect, useState } from "react";
import { SEASONS, P1, P2, P3, seasonStatus, groupBySeason } from "./speakingQuestions";

const NAVY = "#0d2540", INDIGO = "#5F4FD9", GOLD = "#e8b923";
const box = { background: "white", borderRadius: 16, padding: "16px 18px", border: "1px solid #e5edf7", boxShadow: "0 6px 16px rgba(13,37,64,.05)", marginBottom: 12 };
const tipBox = { marginTop: 10, fontSize: 12.5, color: "#8a5a12", background: "#fff7e6", borderRadius: 10, padding: "9px 12px" };
const stratBox = { marginTop: 10, fontSize: 12.5, color: "#0d4f45", background: "#e2ece5", borderRadius: 10, padding: "9px 12px" };
const pad2 = (n) => String(n).padStart(2, "0");
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
export const spkTime = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;
const spkBtn = (bg, c) => ({ padding: "9px 15px", borderRadius: 999, border: "none", background: bg, color: c, fontWeight: 800, fontSize: 13, cursor: "pointer" });
const linkBtn = { marginTop: 10, padding: "7px 13px", borderRadius: 999, border: `1.5px solid ${INDIGO}`, background: "white", color: INDIGO, fontWeight: 700, fontSize: 12.5, cursor: "pointer" };

const STATUS_PILL = {
  ending: ["ends soon", "#8a5a12", "#fff7e6"],
  new: ["new", "#1E7A4F", "#e3f5ea"],
  upcoming: ["coming", "#64748b", "#f1f5f9"],
  past: ["past season", "#64748b", "#f1f5f9"],
};

function SeasonHead({ season, count, today }) {
  const s = SEASONS[season];
  const pill = STATUS_PILL[seasonStatus(season, today)];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", margin: "18px 0 8px" }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: INDIGO }}>{s.icon} {s.label}</div>
      {pill && <span style={{ fontSize: 10.5, fontWeight: 800, textTransform: "uppercase", letterSpacing: ".4px", color: pill[1], background: pill[2], borderRadius: 999, padding: "2px 9px" }}>{pill[0]}</span>}
      <span style={{ fontSize: 11.5, color: "#94a3b8" }}>{count} topics</span>
    </div>
  );
}

function ClassicsHead({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: "#8a5a12", margin: "26px 0 8px" }}>⭐ {children}</div>;
}

function Questions({ qs }) {
  return <ol style={{ margin: "10px 0 0", paddingLeft: 22, color: "#334155", fontSize: 14, lineHeight: 1.8 }}>{qs.map((q, i) => <li key={i}>{q}</li>)}</ol>;
}

// ── Part 1 ──────────────────────────────────────────────────────────
export function Part1Bank({ classics = [], onOpenDeck, today = new Date() }) {
  const [open, setOpen] = useState(null);
  const groups = groupBySeason(P1, today);
  return (
    <div>
      <div style={{ ...tipBox, marginTop: 0, fontSize: 13 }}>📌 Tap a topic to open the questions. Answer in 2–3 sentences: answer, reason, example.</div>
      {groups.map(g => {
        const t = g.items.find(x => x.n === open);
        return (
          <div key={g.season}>
            <SeasonHead season={g.season} count={g.items.length} today={today} />
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {g.items.map(x => (
                <button key={x.n} onClick={() => setOpen(open === x.n ? null : x.n)} aria-pressed={open === x.n}
                  style={{ padding: "7px 12px", borderRadius: 999, border: `1.5px solid ${open === x.n ? INDIGO : "#dbe6f3"}`, background: open === x.n ? INDIGO : "white", color: open === x.n ? "white" : NAVY, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>
                  <span style={{ opacity: .6, marginRight: 5, fontVariantNumeric: "tabular-nums" }}>{pad2(x.n)}</span>{x.topic}
                </button>
              ))}
            </div>
            {t && (
              <div style={{ ...box, marginTop: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: INDIGO }}>Part 1 · Topic {pad2(t.n)}</div>
                <div style={{ fontSize: 17, fontWeight: 800, color: NAVY, marginTop: 2 }}>{t.topic}</div>
                <Questions qs={t.qs} />
                {t.deck && onOpenDeck && <button style={linkBtn} onClick={() => onOpenDeck(t.deck)}>📚 Open the {t.topic} lesson in Topics →</button>}
              </div>
            )}
          </div>
        );
      })}
      {classics.length > 0 && <ClassicsHead>IELTS8 practice topics</ClassicsHead>}
      {classics.map(t => (
        <div key={t.topic} style={box}>
          <div style={{ fontSize: 16, fontWeight: 800, color: NAVY }}>{t.icon} {t.topic}</div>
          <ul style={{ margin: "10px 0 0", paddingLeft: 20, color: "#334155", fontSize: 14, lineHeight: 1.8 }}>{t.qs.map((q, i) => <li key={i}>{q}</li>)}</ul>
          <div style={tipBox}>💡 {t.tip}</div>
        </div>
      ))}
    </div>
  );
}

// ── Part 2 ──────────────────────────────────────────────────────────
// Bank cards have key "b<n>", IELTS8 practice cards "c<index>".
export function allCards(classics = []) {
  return [
    ...P2.map(c => ({ ...c, key: "b" + c.n })),
    ...classics.map((c, i) => ({ key: "c" + i, n: null, icon: "⭐", title: cap(c.title.replace(/^Describe (an? )?/, "").replace(/\.$/, "")), prompt: c.title, bullets: c.bullets, tip: c.tip, season: "classic" })),
  ];
}

export function Part2Bank({ classics = [], selected, onSelect, onOpenDeck, today = new Date() }) {
  const cards = allCards(classics);
  const groups = groupBySeason(P2, today);
  const firstKey = groups.length ? "b" + groups[0].items[0].n : cards[0].key;
  const [own, setOwn] = useState(null);
  const current = selected !== undefined ? selected : own;
  const cue = cards.find(c => c.key === current) || cards.find(c => c.key === firstKey);
  const follow = cue.n != null ? P3.find(p => p.n === cue.n) : null;

  const [phase, setPhase] = useState("idle"); // idle | prep | talk | done
  const [sec, setSec] = useState(0);
  useEffect(() => { setPhase("idle"); setSec(0); }, [cue.key]);
  useEffect(() => {
    if (phase !== "prep" && phase !== "talk") return;
    if (sec <= 0) { if (phase === "prep") { setPhase("talk"); setSec(120); } else setPhase("done"); return; }
    const id = setTimeout(() => setSec(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, sec]);

  const pick = (key) => { if (onSelect) onSelect(key); else setOwn(key); window.scrollTo(0, 0); };
  const randomCard = () => {
    const pool = cards.filter(c => c.key !== cue.key);
    if (pool.length) pick(pool[Math.floor(Math.random() * pool.length)].key);
  };
  const rowBtn = (c) => (
    <button key={c.key} onClick={() => pick(c.key)} aria-current={c.key === cue.key ? "true" : undefined}
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", padding: "10px 14px", marginBottom: 6, borderRadius: 12, border: `1.5px solid ${c.key === cue.key ? INDIGO : "#e5edf7"}`, background: c.key === cue.key ? "#f1efff" : "white", color: NAVY, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
      {c.n != null && <span style={{ color: "#94a3b8", fontVariantNumeric: "tabular-nums", minWidth: 20 }}>{pad2(c.n)}</span>}
      <span>{c.icon}</span><span>{c.title}</span>
    </button>
  );

  return (
    <div>
      <div style={{ ...box, padding: 18, boxShadow: "0 8px 22px rgba(13,37,64,.08)", marginBottom: 14 }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: INDIGO }}>
          {cue.n != null ? `Part 2 · Topic ${cue.n} · ${SEASONS[cue.season].label}` : "Cue card · IELTS8 practice"}
        </div>
        <div style={{ fontSize: 18, fontWeight: 800, color: NAVY, margin: "4px 0 10px" }}>{cue.icon} {cue.prompt}</div>
        <div style={{ fontSize: 13, color: "#64748b", marginBottom: 6 }}>You should say:</div>
        <ul style={{ margin: 0, paddingLeft: 20, color: "#334155", fontSize: 14, lineHeight: 1.8 }}>{cue.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>
        {cue.tip && <div style={{ ...tipBox, marginTop: 12 }}>💡 {cue.tip}</div>}
        {cue.deck && onOpenDeck && <button style={linkBtn} onClick={() => onOpenDeck(cue.deck)}>📚 Open the lesson on this topic in Topics →</button>}

        <div style={{ marginTop: 16, textAlign: "center", background: NAVY, borderRadius: 14, padding: 16, color: "white" }}>
          <div style={{ fontSize: 12, opacity: .7, letterSpacing: ".5px", textTransform: "uppercase" }}>
            {phase === "idle" && "Ready when you are"}
            {phase === "prep" && "⏳ Preparation — make notes"}
            {phase === "talk" && "🎙️ Speak now — keep going!"}
            {phase === "done" && "✅ Time! Well done"}
          </div>
          {(phase === "prep" || phase === "talk") && <div style={{ fontSize: 44, fontWeight: 800, fontVariantNumeric: "tabular-nums", color: phase === "talk" ? GOLD : "#9ED9CF" }}>{spkTime(sec)}</div>}
          {phase === "idle" && <div style={{ fontSize: 13, opacity: .8, margin: "6px 0 12px" }}>1 min to prepare · 2 min to talk</div>}
          {phase === "done" && <div style={{ fontSize: 13, opacity: .85, margin: "6px 0 12px" }}>{follow ? "Now answer the Part 3 questions below." : "Rate your fluency, vocab, grammar & pronunciation — then try another card."}</div>}
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginTop: 10 }}>
            {phase === "idle" && <button onClick={() => { setPhase("prep"); setSec(60); }} style={spkBtn(GOLD, "#3a2a00")}>▶ Start (1 min prep)</button>}
            {phase === "prep" && <button onClick={() => { setPhase("talk"); setSec(120); }} style={spkBtn(GOLD, "#3a2a00")}>Skip to talk →</button>}
            {(phase === "prep" || phase === "talk") && <button onClick={() => { setPhase("idle"); setSec(0); }} style={spkBtn("rgba(255,255,255,0.15)", "white")}>Stop</button>}
            <button onClick={randomCard} style={spkBtn("rgba(255,255,255,0.15)", "white")}>↻ Random card</button>
          </div>
        </div>

        {follow && (
          <div style={{ marginTop: 14, borderTop: "1px dashed #dbe6f3", paddingTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: "#0d4f45" }}>Part 3 · {follow.icon} {follow.theme}</div>
            <Questions qs={follow.qs} />
            <div style={stratBox}>🎯 Strategy: {follow.strategy}</div>
          </div>
        )}
      </div>

      {groups.map(g => (
        <div key={g.season}>
          <SeasonHead season={g.season} count={g.items.length} today={today} />
          {g.items.map(c => rowBtn(cards.find(x => x.key === "b" + c.n)))}
        </div>
      ))}
      {classics.length > 0 && <ClassicsHead>IELTS8 practice cards</ClassicsHead>}
      {cards.filter(c => c.season === "classic").map(rowBtn)}
    </div>
  );
}

// ── Part 3 ──────────────────────────────────────────────────────────
export function Part3Bank({ classics = [], onOpenCard, today = new Date() }) {
  const groups = groupBySeason(P3, today);
  return (
    <div>
      {groups.map(g => (
        <div key={g.season}>
          <SeasonHead season={g.season} count={g.items.length} today={today} />
          {g.items.map(t => (
            <div key={t.n} style={box}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "1px", textTransform: "uppercase", color: INDIGO }}>Part 3 · Topic {t.n}</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: NAVY, marginTop: 2 }}>{t.icon} {t.theme}</div>
              <Questions qs={t.qs} />
              <div style={stratBox}>🎯 Strategy: {t.strategy}</div>
              {onOpenCard && P2.some(c => c.n === t.n) && <button style={linkBtn} onClick={() => onOpenCard("b" + t.n)}>🎤 Part 2 card for this topic →</button>}
            </div>
          ))}
        </div>
      ))}
      {classics.length > 0 && <ClassicsHead>IELTS8 practice themes</ClassicsHead>}
      {classics.map(t => (
        <div key={t.theme} style={box}>
          <div style={{ fontSize: 16, fontWeight: 800, color: NAVY }}>{t.theme}</div>
          <ul style={{ margin: "10px 0 0", paddingLeft: 20, color: "#334155", fontSize: 14, lineHeight: 1.8 }}>{t.qs.map((q, i) => <li key={i}>{q}</li>)}</ul>
          <div style={stratBox}>🎯 Strategy: {t.strategy}</div>
        </div>
      ))}
    </div>
  );
}
