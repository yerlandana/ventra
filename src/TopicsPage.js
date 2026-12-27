// Topics: the author's presentations grouped by skill. Each topic: presentation, discussion, test, mock task.
// Content lives in src/topics.js, decks in public/topics/. Progress is kept in submissions/{email}.topics
// ({ [id]: { slides, discussion, test: {...}, mock: {...} } }) with a copy on the device.
import { useEffect, useMemo, useRef, useState } from "react";
import { t, useLang } from "./i18n";
import { TOPICS, TOPIC_GROUPS, STEPS, topicDeck, isRight, scoreOf, rightAnswer, stepsDone } from "./topics";
import { EXAM_KEY, EXAM_PROMPT_KEY } from "./EssayCheckerPage";

const INK = "#14123F", MUTED = "#6E6C8A", ACCENT = "#5F4FD9", LINE = "#ECEBF3";
const GROUP = Object.fromEntries(TOPIC_GROUPS.map((g) => [g.id, g]));
const STEP_LABEL = { slides: "Presentation", discussion: "Discussion", test: "Test", mock: "Mock test" };

const localKey = (email) => "ielts8-topics:" + email;
function readLocal(email) {
  try { const v = JSON.parse(localStorage.getItem(localKey(email)) || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
}
function writeLocal(email, v) {
  try { localStorage.setItem(localKey(email), JSON.stringify(v)); } catch (e) { /* kept in memory */ }
}
const newer = (a, b) => (String((a && a.at) || "") >= String((b && b.at) || "") ? a : b);
// Joins the account copy and the device copy topic by topic and step by step, keeping the newer entry.
function mergeProgress(remote, local) {
  const out = { ...remote };
  Object.entries(local || {}).forEach(([id, l]) => {
    const r = out[id] || {};
    const m = { ...r };
    STEPS.forEach((s) => { if (l[s] && (!r[s] || newer(l[s], r[s]) === l[s])) m[s] = l[s]; });
    out[id] = m;
  });
  return out;
}

const btn = (primary) => ({ padding: "10px 18px", borderRadius: 12, border: primary ? "none" : `1px solid ${LINE}`, background: primary ? ACCENT : "white", color: primary ? "white" : INK, fontWeight: 800, fontSize: 14, cursor: "pointer", fontFamily: "inherit" });
const card = { background: "white", border: `1px solid ${LINE}`, borderRadius: 20, padding: 16 };

// ── Recording (stays on the device) ─────────────────
function Recorder({ label }) {
  const [rec, setRec] = useState(null);
  const [clips, setClips] = useState([]);
  const [err, setErr] = useState("");
  const start = async () => {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream); const chunks = [];
      mr.ondataavailable = (e) => chunks.push(e.data);
      mr.onstop = () => { stream.getTracks().forEach((tr) => tr.stop()); setClips((c) => [...c, URL.createObjectURL(new Blob(chunks, { type: mr.mimeType }))]); };
      mr.start(); setRec(mr);
    } catch (e) { setErr(t("The microphone is not available. You can answer out loud without recording.")); }
  };
  const stop = () => { if (rec) rec.stop(); setRec(null); };
  useEffect(() => () => { if (rec && rec.state !== "inactive") rec.stop(); }, [rec]);
  return (
    <div style={{ marginTop: 10 }}>
      {!rec ? <button type="button" style={btn(false)} onClick={start}>● {label || t("Record myself")}</button>
        : <button type="button" style={{ ...btn(true), background: "#C2453D" }} onClick={stop}>■ {t("Stop")}</button>}
      {err && <div style={{ color: "#B3261E", fontSize: 13, marginTop: 6 }}>{err}</div>}
      {clips.map((u, i) => <audio key={u} controls src={u} style={{ display: "block", marginTop: 8, width: "100%", maxWidth: 420 }} aria-label={`${t("Recording")} ${i + 1}`} />)}
      {clips.length > 0 && <div style={{ fontSize: 12.5, color: MUTED, marginTop: 4 }}>{t("Recordings stay on this device only.")}</div>}
    </div>
  );
}

function useCountdown(seconds, running) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => { setLeft(seconds); }, [seconds]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(id);
  }, [running]);
  return left;
}
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ── Questions ───────────────────────────────────────
// Options are shown in a fixed shuffled order per question, so the right answer is not always first.
function shuffled(list, seedText) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; const j = h % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

function Question({ q, i, value, onChange, checked }) {
  const ok = checked && isRight(q, value);
  const opts = q.type === "mc" ? shuffled(q.options.map((o, k) => [k, o]), q.q)
    : q.type === "tf" ? [[true, "True"], [false, "False"]]
    : q.type === "tfng" ? [["True", "True"], ["False", "False"], ["Not Given", "Not Given"]] : null;
  return (
    <div style={{ padding: "12px 0", borderTop: i ? `1px solid ${LINE}` : "none" }}>
      <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 8 }}>{i + 1}. {q.q}</div>
      {opts ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }} role="radiogroup" aria-label={`${t("Question")} ${i + 1}`}>
          {opts.map(([v, label]) => {
            const on = value === v;
            const right = checked && v === q.answer;
            return (
              <button key={String(v)} type="button" role="radio" aria-checked={on} disabled={checked} onClick={() => onChange(v)}
                style={{ padding: "8px 13px", borderRadius: 999, fontFamily: "inherit", fontSize: 13.5, fontWeight: 700, cursor: checked ? "default" : "pointer",
                  border: `1.5px solid ${right ? "#1E7A4F" : on ? (checked ? "#B3261E" : ACCENT) : LINE}`,
                  background: right ? "#E9F6EC" : on ? (checked ? "#FCEBEA" : "#F1EFFC") : "white", color: INK }}>{label}</button>
            );
          })}
        </div>
      ) : (
        <input value={value || ""} disabled={checked} onChange={(e) => onChange(e.target.value)} aria-label={`${t("Answer")} ${i + 1}`}
          style={{ padding: "9px 12px", borderRadius: 10, border: `1.5px solid ${checked ? (ok ? "#1E7A4F" : "#B3261E") : LINE}`, fontSize: 14, fontFamily: "inherit", width: "min(320px,100%)", outline: "none" }} />
      )}
      {checked && !ok && <div style={{ fontSize: 13, color: "#1E7A4F", marginTop: 6, fontWeight: 700 }}>{t("Correct answer")}: {rightAnswer(q)}</div>}
    </div>
  );
}

function QuizBox({ questions, saved, onSave, intro }) {
  const [answers, setAnswers] = useState({});
  const [checked, setChecked] = useState(false);
  const score = scoreOf(questions, answers);
  const all = questions.every((q, i) => answers[i] !== undefined && answers[i] !== "");
  const submit = () => {
    setChecked(true);
    const best = Math.max(score, (saved && saved.best) || 0);
    onSave({ score, total: questions.length, best, attempts: ((saved && saved.attempts) || 0) + 1, at: new Date().toISOString() });
  };
  return (
    <div>
      {intro}
      {saved && !checked && <div style={{ background: "#E9F6EC", color: "#1D5E31", borderRadius: 12, padding: "9px 13px", fontWeight: 700, fontSize: 13.5, marginBottom: 10 }}>{t("Last result")}: {saved.score}/{saved.total} · {t("Best")}: {saved.best}/{saved.total}</div>}
      {questions.map((q, i) => <Question key={i} q={q} i={i} value={answers[i]} checked={checked} onChange={(v) => setAnswers((a) => ({ ...a, [i]: v }))} />)}
      <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        {!checked ? <button type="button" style={{ ...btn(true), opacity: all ? 1 : 0.5 }} disabled={!all} onClick={submit}>{t("Check my answers")}</button>
          : <>
              <span style={{ fontWeight: 800, fontSize: 18 }}>{score} / {questions.length}</span>
              <button type="button" style={btn(false)} onClick={() => { setAnswers({}); setChecked(false); }}>{t("Try again")}</button>
            </>}
        {!all && !checked && <span style={{ fontSize: 12.5, color: MUTED }}>{t("Answer every question to check.")}</span>}
      </div>
    </div>
  );
}

// ── Steps ───────────────────────────────────────────
function SlidesStep({ topic, done, onDone }) {
  return (
    <div>
      <iframe title={topic.title} src={topicDeck(topic)} allowFullScreen frameBorder="0" style={{ width: "100%", aspectRatio: "16 / 10", display: "block", borderRadius: 16, background: "#100E35" }} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <button type="button" style={btn(!done)} onClick={onDone}>{done ? t("Done ✓") : t("I went through the slides")}</button>
        <a href={topicDeck(topic)} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: ACCENT, fontWeight: 700 }}>{t("Open in a new tab")}</a>
      </div>
    </div>
  );
}

function DiscussionStep({ topic, done, onDone }) {
  return (
    <div>
      <p style={{ margin: "0 0 10px", color: MUTED, fontSize: 14, lineHeight: 1.55 }}>{t("Talk about each question for 30 to 60 seconds, in pairs or with your teacher. Use words from the presentation.")}</p>
      {topic.discussionTip && <div style={{ background: "#FFF4DF", color: "#6B4C0E", borderRadius: 12, padding: "9px 13px", fontSize: 13.5, fontWeight: 600, marginBottom: 10 }}>💡 {topic.discussionTip}</div>}
      <ol style={{ paddingLeft: 22, margin: 0 }}>{topic.discussion.map((q) => <li key={q} style={{ fontSize: 15.5, fontWeight: 700, margin: "8px 0", lineHeight: 1.45 }}>{q}</li>)}</ol>
      <Recorder />
      <div style={{ marginTop: 12 }}><button type="button" style={btn(!done)} onClick={onDone}>{done ? t("Done ✓") : t("We discussed every question")}</button></div>
    </div>
  );
}

function WritingMock({ mock, saved, onSave, onWrite }) {
  const go = () => {
    try { sessionStorage.setItem(EXAM_KEY, mock.task); sessionStorage.setItem(EXAM_PROMPT_KEY, mock.prompt); } catch (e) { /* the checker opens without the question */ }
    onSave({ kind: "writing", done: true, at: new Date().toISOString() });
    onWrite();
  };
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "#8A6414" }}>IELTS Writing {mock.task} · 40 {t("minutes")} · 250+ {t("words")}</div>
      <div style={{ background: "#14123F", color: "white", borderRadius: 16, padding: "16px 18px", fontSize: 16, lineHeight: 1.55, fontWeight: 600, margin: "8px 0 12px" }}>{mock.prompt}</div>
      <p style={{ margin: "0 0 12px", color: MUTED, fontSize: 14 }}>{t("The Essay Checker opens with this question and a 40-minute timer. When you finish, it checks your essay by the IELTS criteria.")}</p>
      <button type="button" style={btn(true)} onClick={go}>{saved ? t("Write it again in the Essay Checker") : t("Write it in the Essay Checker")} →</button>
    </div>
  );
}

function ReadingMock({ mock, saved, onSave }) {
  const [started, setStarted] = useState(false);
  const left = useCountdown(mock.minutes * 60, started);
  if (!started) return (
    <div>
      <p style={{ margin: "0 0 12px", color: MUTED, fontSize: 14 }}>{t("A short IELTS-style passage with {n} questions. You have {m} minutes.", { n: mock.questions.length, m: mock.minutes })}</p>
      {saved && <div style={{ background: "#E9F6EC", color: "#1D5E31", borderRadius: 12, padding: "9px 13px", fontWeight: 700, fontSize: 13.5, marginBottom: 10 }}>{t("Last result")}: {saved.score}/{saved.total} · {t("Best")}: {saved.best}/{saved.total}</div>}
      <button type="button" style={btn(true)} onClick={() => setStarted(true)}>{t("Start the mock test")}</button>
    </div>
  );
  return (
    <div>
      <div style={{ position: "sticky", top: 70, zIndex: 5, display: "inline-block", background: left ? "#14123F" : "#B3261E", color: "white", borderRadius: 999, padding: "6px 14px", fontWeight: 800, fontSize: 14, marginBottom: 10 }}>⏱ {left ? mmss(left) : t("Time is up")}</div>
      <h3 style={{ margin: "0 0 8px", fontSize: 19 }}>{mock.title}</h3>
      {mock.passage.map(([k, p]) => (
        <p key={k} style={{ margin: "0 0 10px", fontSize: 15, lineHeight: 1.65 }}><b style={{ color: ACCENT }}>{k}</b>&nbsp;&nbsp;{p}</p>
      ))}
      <div style={{ background: "#F7F7FB", borderRadius: 12, padding: "10px 13px", fontSize: 13.5, fontWeight: 600, margin: "6px 0 4px" }}>{mock.instructions}</div>
      <QuizBox questions={mock.questions} saved={saved} onSave={(r) => onSave({ kind: "reading", done: true, ...r })} />
    </div>
  );
}

const BANDS = ["5.0", "5.5", "6.0", "6.5", "7.0", "7.5", "8.0", "8.5"];
function SpeakingMock({ mock, saved, onSave }) {
  const [stage, setStage] = useState("intro"); // intro, p1, prep, talk, p3, end
  const prepLeft = useCountdown(60, stage === "prep");
  const talkLeft = useCountdown(120, stage === "talk");
  const [band, setBand] = useState("");
  useEffect(() => { if (stage === "prep" && prepLeft === 0) setStage("talk"); }, [stage, prepLeft]);
  const head = (n, label, time) => <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "#9B3C6E", marginBottom: 6 }}>Part {n} · {label}{time ? ` · ${time}` : ""}</div>;
  const qs = (list) => <ol style={{ paddingLeft: 22, margin: 0 }}>{list.map((q) => <li key={q} style={{ fontSize: 15.5, fontWeight: 700, margin: "7px 0" }}>{q}</li>)}</ol>;

  if (stage === "intro") return (
    <div>
      <p style={{ margin: "0 0 12px", color: MUTED, fontSize: 14, lineHeight: 1.55 }}>{t("A short Speaking test in three parts, about 8 minutes. Record yourself, listen back and give yourself a band.")}</p>
      {saved && saved.band && <div style={{ background: "#E9F6EC", color: "#1D5E31", borderRadius: 12, padding: "9px 13px", fontWeight: 700, fontSize: 13.5, marginBottom: 10 }}>{t("Last time you gave yourself")} {saved.band}</div>}
      <button type="button" style={btn(true)} onClick={() => setStage("p1")}>{t("Start the mock test")}</button>
    </div>
  );
  if (stage === "p1") return (
    <div>
      {head(1, "Interview", "2 to 3 sentences each")}
      {qs(mock.part1)}
      <Recorder label={t("Record Part 1")} />
      <div style={{ marginTop: 12 }}><button type="button" style={btn(true)} onClick={() => setStage("prep")}>{t("Next: Part 2")} →</button></div>
    </div>
  );
  if (stage === "prep" || stage === "talk") return (
    <div>
      {head(2, "Long turn", stage === "prep" ? t("1 minute to prepare") : t("speak for up to 2 minutes"))}
      <div style={{ border: `2px solid ${INK}`, borderRadius: 14, padding: "14px 16px", maxWidth: 520 }}>
        <div style={{ fontWeight: 800, fontSize: 16.5, marginBottom: 6 }}>{mock.cue.title}</div>
        <div style={{ fontSize: 14, color: MUTED, marginBottom: 4 }}>You should say:</div>
        <ul style={{ margin: 0, paddingLeft: 20 }}>{mock.cue.points.map((p) => <li key={p} style={{ fontSize: 15, margin: "3px 0" }}>{p}</li>)}</ul>
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, margin: "12px 0 4px", color: stage === "talk" && talkLeft === 0 ? "#B3261E" : INK }}>⏱ {mmss(stage === "prep" ? prepLeft : talkLeft)}</div>
      {stage === "prep" ? (
        <>
          <textarea aria-label={t("Notes")} placeholder={t("Keywords only, one line for each point")} rows={4} style={{ width: "100%", maxWidth: 520, borderRadius: 12, border: `1px solid ${LINE}`, padding: 10, fontFamily: "inherit", fontSize: 14 }} />
          <div><button type="button" style={btn(false)} onClick={() => setStage("talk")}>{t("I'm ready, start speaking")}</button></div>
        </>
      ) : (
        <>
          {talkLeft === 0 && <div style={{ fontWeight: 700, color: "#B3261E" }}>{t("Thank you. That's the end of Part 2.")}</div>}
          <Recorder label={t("Record Part 2")} />
          <div style={{ marginTop: 12 }}><button type="button" style={btn(true)} onClick={() => setStage("p3")}>{t("Next: Part 3")} →</button></div>
        </>
      )}
    </div>
  );
  if (stage === "p3") return (
    <div>
      {head(3, "Discussion", "4 to 6 sentences each")}
      {qs(mock.part3)}
      <Recorder label={t("Record Part 3")} />
      <div style={{ marginTop: 12 }}><button type="button" style={btn(true)} onClick={() => setStage("end")}>{t("Finish")} →</button></div>
    </div>
  );
  return (
    <div>
      <h3 style={{ margin: "0 0 6px" }}>{t("How did it go?")}</h3>
      <p style={{ margin: "0 0 10px", color: MUTED, fontSize: 14 }}>{t("Listen to your recordings. Did you answer fully, speak without long pauses, and use words from the topic? Choose the band you think you got.")}</p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }} role="radiogroup" aria-label={t("Your band")}>
        {BANDS.map((b) => <button key={b} type="button" role="radio" aria-checked={band === b} onClick={() => setBand(b)} style={{ ...btn(band === b), padding: "8px 14px" }}>{b}</button>)}
      </div>
      <button type="button" style={btn(true)} onClick={() => { onSave({ kind: "speaking", done: true, band: band || null, at: new Date().toISOString() }); setStage("intro"); }}>{t("Save")}</button>
    </div>
  );
}

// ── Pages ───────────────────────────────────────────
function TopicView({ topic, progress, onSave, onBack, onWrite }) {
  const p = progress || {};
  const [step, setStep] = useState(() => STEPS.find((s) => !p[s]) || "slides");
  const g = GROUP[topic.group];
  const now = () => new Date().toISOString();
  const mark = (s, v) => onSave(topic.id, s, v);
  const go = (s) => { setStep(s); window.scrollTo(0, 0); };
  const next = STEPS[STEPS.indexOf(step) + 1];
  return (
    <div style={{ maxWidth: 900, margin: "0 auto" }}>
      <button type="button" onClick={onBack} style={{ border: "none", background: "none", color: MUTED, fontWeight: 700, fontSize: 13, cursor: "pointer", padding: 0, marginBottom: 8, fontFamily: "inherit" }}>← {t("All topics")}</button>
      <div style={{ background: g.bg, borderRadius: 20, padding: "18px 20px", marginBottom: 14 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: g.color }}>{g.emoji} {t(g.label)} · {topic.level}</div>
        <h2 style={{ margin: "4px 0 2px", fontSize: 24, fontWeight: 800, color: INK }}>{topic.title}</h2>
        <div style={{ color: MUTED, fontSize: 14 }}>{topic.sub}</div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }} role="tablist">
        {STEPS.map((s, i) => (
          <button key={s} type="button" role="tab" aria-selected={step === s} onClick={() => go(s)}
            style={{ padding: "9px 14px", borderRadius: 999, border: `1px solid ${step === s ? INK : LINE}`, background: step === s ? INK : "white", color: step === s ? "white" : INK, fontWeight: 700, fontSize: 13.5, cursor: "pointer", fontFamily: "inherit" }}>
            {p[s] ? "✓" : i + 1} {t(STEP_LABEL[s])}
          </button>
        ))}
      </div>
      <div style={card}>
        {step === "slides" && <SlidesStep topic={topic} done={!!p.slides} onDone={() => { mark("slides", { at: now() }); go("discussion"); }} />}
        {step === "discussion" && <DiscussionStep topic={topic} done={!!p.discussion} onDone={() => { mark("discussion", { at: now() }); go("test"); }} />}
        {step === "test" && <QuizBox key={topic.id + "-test"} questions={topic.test} saved={p.test} onSave={(r) => mark("test", r)}
          intro={<p style={{ margin: "0 0 4px", color: MUTED, fontSize: 14 }}>{t("{n} questions on the presentation. Answer all of them, then check.", { n: topic.test.length })}</p>} />}
        {step === "mock" && topic.mock.kind === "speaking" && <SpeakingMock mock={topic.mock} saved={p.mock} onSave={(r) => mark("mock", r)} />}
        {step === "mock" && topic.mock.kind === "writing" && <WritingMock mock={topic.mock} saved={p.mock} onSave={(r) => mark("mock", r)} onWrite={onWrite} />}
        {step === "mock" && topic.mock.kind === "reading" && <ReadingMock mock={topic.mock} saved={p.mock} onSave={(r) => mark("mock", r)} />}
      </div>
      {next && p[step] && <div style={{ marginTop: 12 }}><button type="button" style={btn(true)} onClick={() => go(next)}>{t("Next")}: {t(STEP_LABEL[next])} →</button></div>}
    </div>
  );
}

const OPEN_KEY = "ielts8-topic-open";
export default function TopicsPage({ email, store, onWrite }) {
  useLang();
  const [progress, setProgress] = useState(() => readLocal(email));
  const [group, setGroup] = useState("all");
  const [openId, setOpenId] = useState(() => { try { return sessionStorage.getItem(OPEN_KEY); } catch (e) { return null; } });
  const latest = useRef(progress);
  latest.current = progress;

  useEffect(() => {
    store.load().then((remote) => {
      const merged = mergeProgress(remote || {}, readLocal(email));
      setProgress(merged); writeLocal(email, merged);
      if (JSON.stringify(merged) !== JSON.stringify(remote || {})) store.save(merged).catch(() => {});
    }).catch(() => {});
  }, [email]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (id, step, value) => {
    const next = { ...latest.current, [id]: { ...(latest.current[id] || {}), [step]: value } };
    latest.current = next;
    setProgress(next); writeLocal(email, next);
    store.save(next).catch(() => { /* kept on the device, saved next time */ });
  };
  const open = (id) => { setOpenId(id); try { if (id) sessionStorage.setItem(OPEN_KEY, id); else sessionStorage.removeItem(OPEN_KEY); } catch (e) { /* ignore */ } window.scrollTo(0, 0); };

  const list = useMemo(() => TOPICS.filter((tp) => group === "all" || tp.group === group), [group]);
  const topic = TOPICS.find((tp) => tp.id === openId);
  if (topic) return <TopicView key={topic.id} topic={topic} progress={progress[topic.id]} onSave={save} onBack={() => open(null)} onWrite={onWrite} />;

  const finished = TOPICS.filter((tp) => stepsDone(progress[tp.id]) === STEPS.length).length;
  const chip = (id, label) => (
    <button key={id} type="button" onClick={() => setGroup(id)} aria-pressed={group === id}
      style={{ flex: "none", padding: "8px 14px", borderRadius: 999, border: `1px solid ${group === id ? INK : LINE}`, background: group === id ? INK : "white", color: group === id ? "white" : MUTED, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>{label}</button>
  );
  return (
    <div style={{ maxWidth: 1000, margin: "0 auto" }}>
      <div style={{ background: INK, color: "white", borderRadius: 20, padding: "22px 20px", marginBottom: 14 }}>
        <h2 style={{ fontSize: 26, fontWeight: 800, margin: "0 0 6px" }}>{t("Topics")} 📚</h2>
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.55, opacity: 0.9 }}>{t("Every topic has four steps: the presentation, a discussion, a short test and a mock task in IELTS format.")}</p>
        <div style={{ marginTop: 10, fontWeight: 800, fontSize: 13.5, color: "#C9C3F5" }}>{t("{a} of {b} topics finished", { a: finished, b: TOPICS.length })}</div>
      </div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 10, scrollbarWidth: "none" }}>
        {chip("all", t("All"))}
        {TOPIC_GROUPS.map((g) => chip(g.id, `${g.emoji} ${t(g.label)}`))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(250px,1fr))", gap: 14 }}>
        {list.map((tp) => {
          const g = GROUP[tp.group], n = stepsDone(progress[tp.id]);
          return (
            <button key={tp.id} type="button" onClick={() => open(tp.id)}
              style={{ textAlign: "left", background: "white", border: `1px solid ${LINE}`, borderRadius: 18, padding: 16, cursor: "pointer", fontFamily: "inherit", color: INK, display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ alignSelf: "flex-start", background: g.bg, color: g.color, borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 800 }}>{g.emoji} {t(g.label)}</span>
              <span style={{ fontWeight: 800, fontSize: 16.5, lineHeight: 1.3 }}>{tp.title}</span>
              <span style={{ fontSize: 13, color: MUTED, lineHeight: 1.4, flex: 1 }}>{tp.sub}</span>
              <span style={{ fontSize: 12, color: MUTED, fontWeight: 700 }}>{tp.level} · {n === STEPS.length ? "✓ " + t("Finished") : `${n}/${STEPS.length}`}</span>
              <span aria-hidden="true" style={{ height: 6, background: "#F1EFFC", borderRadius: 9, overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${(n / STEPS.length) * 100}%`, background: n === STEPS.length ? "#1E7A4F" : ACCENT }} /></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Teacher's view of one student's topics (admin panel, read only).
export function TopicsReport({ data, name }) {
  const started = TOPICS.filter((tp) => stepsDone(data && data[tp.id]) > 0);
  if (!started.length) return <div style={{ fontSize: 13, color: "#666" }}>{name} has not started any topic yet.</div>;
  const date = (p) => { const at = STEPS.map((s) => p[s] && p[s].at).filter(Boolean).sort().pop(); try { return at ? new Date(at).toLocaleDateString("ru-RU") : ""; } catch (e) { return ""; } };
  const mockText = (m) => !m ? "-" : m.kind === "reading" ? `${m.score}/${m.total} (best ${m.best})` : m.kind === "speaking" ? (m.band ? `Band ${m.band} (self)` : "done") : "opened in Essay Checker";
  return (
    <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
      <thead><tr style={{ color: "#888", fontSize: 11, textTransform: "uppercase", textAlign: "left" }}><th style={{ padding: "4px 8px" }}>Topic</th><th style={{ padding: "4px 8px" }}>Steps</th><th style={{ padding: "4px 8px" }}>Test</th><th style={{ padding: "4px 8px" }}>Mock</th><th style={{ padding: "4px 8px" }}>Last</th></tr></thead>
      <tbody>
        {started.map((tp) => {
          const p = data[tp.id];
          return (
            <tr key={tp.id} style={{ borderTop: "1px solid #ECEAF8" }}>
              <td style={{ padding: "6px 8px", fontWeight: 700 }}>{tp.title}<div style={{ fontWeight: 600, fontSize: 11.5, color: "#8B8AA6" }}>{GROUP[tp.group].label}</div></td>
              <td style={{ padding: "6px 8px", whiteSpace: "nowrap" }} title={STEPS.map((s) => `${STEP_LABEL[s]}: ${p[s] ? "done" : "not yet"}`).join(", ")}>{STEPS.map((s) => (p[s] ? "✓" : "·")).join(" ")}</td>
              <td style={{ padding: "6px 8px", color: "#5D5A8C" }}>{p.test ? `${p.test.score}/${p.test.total} (best ${p.test.best}, ${p.test.attempts}×)` : "-"}</td>
              <td style={{ padding: "6px 8px", fontWeight: 700, color: "#2A2680" }}>{mockText(p.mock)}</td>
              <td style={{ padding: "6px 8px", color: "#888" }}>{date(p)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
