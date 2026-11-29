// The last two steps of a lesson: the lesson's Kahoot and the Results summary ("What you learned").
// Kahoots live in the teacher's Kahoot account (ids in src/lessonExtras.js). Students play either live in
// class (game PIN) or through a challenge link the teacher pastes here; links are kept in config/kahoots.
import { useState } from "react";
import { t } from "./i18n";

const card = { padding: "10px 6px" };
const btn = (primary) => ({
  display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 18px", borderRadius: 12, border: primary ? "none" : "1.5px solid #E4E1F8",
  background: primary ? "#46178F" : "white", color: primary ? "white" : "#2A2680", fontWeight: 800, fontSize: 14.5, cursor: "pointer",
  textDecoration: "none", fontFamily: "inherit",
});

export function KahootStep({ extra, lessonN, isAdmin, link, onSaveLink, saved, onDone }) {
  const [draft, setDraft] = useState(link || "");
  const [busy, setBusy] = useState(false);
  const details = `https://create.kahoot.it/details/${extra.kahoot}`;
  return (
    <div style={card}>
      <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 800 }}>{t("Kahoot: Lesson {n} game", { n: lessonN })}</h3>
      <p style={{ margin: "0 0 14px", fontSize: 14, color: "#55536F", lineHeight: 1.55 }}>
        About 10 quick questions on today's skills, grammar and words. Play it to see how much you remember.
      </p>
      {saved && <div style={{ background: "#E9F6EC", color: "#1D5E31", borderRadius: 12, padding: "10px 14px", fontWeight: 700, fontSize: 14, marginBottom: 14 }}>{t("✓ You played this Kahoot")}</div>}

      {link ? (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a href={link} target="_blank" rel="noreferrer" style={btn(true)}>{t("▶ Play the Kahoot")}</a>
          {!isAdmin && !saved && <button type="button" style={btn(false)} onClick={onDone}>{t("I played it ✓")}</button>}
        </div>
      ) : (
        <div style={{ background: "#F4EEFF", borderRadius: 14, padding: "12px 16px", fontSize: 14, lineHeight: 1.55, color: "#2E1A5C" }}>
          {t("Your teacher runs this Kahoot live in class. Open kahoot.it, enter the game PIN from the screen and play.")}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
            <a href="https://kahoot.it" target="_blank" rel="noreferrer" style={btn(true)}>{t("Open kahoot.it")}</a>
            {!isAdmin && !saved && <button type="button" style={btn(false)} onClick={onDone}>{t("I played it ✓")}</button>}
          </div>
        </div>
      )}

      {isAdmin && (
        <div style={{ marginTop: 18, background: "#F7F7FB", borderRadius: 14, padding: "14px 16px" }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 8 }}>{t("Teacher")}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
            <a href={details} target="_blank" rel="noreferrer" style={btn(true)}>Host live / open in Kahoot</a>
            <a href={`https://create.kahoot.it/creator/${extra.kahoot}`} target="_blank" rel="noreferrer" style={btn(false)}>Edit questions</a>
          </div>
          <label style={{ display: "block", fontSize: 12.5, fontWeight: 700, color: "#5D5A8C", marginBottom: 6 }}>
            Homework link for students (in Kahoot: Assign → copy the challenge link). Empty = students play live in class.
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="https://kahoot.it/challenge/..."
              style={{ flex: 1, minWidth: 220, padding: "10px 12px", borderRadius: 10, border: "2px solid #E7E6F0", fontSize: 14 }} />
            <button type="button" disabled={busy || draft.trim() === (link || "")} style={{ ...btn(false), opacity: busy ? 0.6 : 1 }}
              onClick={async () => { setBusy(true); try { await onSaveLink(draft.trim()); } catch (e) { alert(t("Could not save: ") + e.message); } setBusy(false); }}>
              {busy ? t("Saving...") : t("Save link")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// The summary at the end of a lesson: what the student learned and how they did in each step.
export function ResultsStep({ lessonN, extra, words, steps, stepsDone, lp, submission, onOpenStep }) {
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : "-");
  const rows = steps.filter((s) => s.key !== "results").map((s) => {
    const d = stepsDone[s.key];
    let value = s.done ? t("✓ Done") : t("Not yet");
    if (s.key === "video" && d) value = `${d.correct}/${d.count} correct`;
    if (s.key === "test" && d) value = `${pct(d.score, d.total)}${d.best != null && d.best !== d.score ? ` · best ${pct(d.best, d.total)}` : ""}`;
    else if (s.key === "test" && lp.quizScore != null) value = `${lp.quizScore}%`;
    if (s.key === "assignment" && submission) {
      if (submission.ai) value = `Band ${Number(submission.ai.overall).toFixed(1)} (AI)`;
      else if (submission.score != null) value = pct(submission.score, submission.total);
      else if (submission.rubric?.overall != null) value = `Band ${submission.rubric.overall} (${t("self")})`;
    }
    if (s.key === "words" && d) value = d.best != null ? `${t("Best")} ${d.best}%` : t("✓ Done");
    return { ...s, value };
  });
  const required = steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done).length;
  const all = doneCount === required.length;
  return (
    <div style={card}>
      <div style={{ background: "linear-gradient(135deg,#2A2680,#15225A)", color: "white", borderRadius: 18, padding: "18px 20px", marginBottom: 16 }}>
        <div style={{ fontSize: 12, fontWeight: 800, letterSpacing: ".1em", color: "#E4BF6C" }}>{t("LESSON")} {lessonN} · {extra ? extra.skill.toUpperCase() : t("RESULTS")}</div>
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{all ? t("Lesson complete! Here is what you learned") : t("Your progress in this lesson")}</div>
        <div style={{ fontSize: 14, color: "#D9D5F7", marginTop: 6 }}>
          {doneCount}/{required.length} main steps done{lp.points ? ` · ${lp.points} points` : ""}
        </div>
      </div>

      {extra && (
        <>
          <h3 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800 }}>What you learned: {extra.topic}</h3>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 18px" }}>
            {extra.learned.map((t) => (
              <li key={t} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "7px 0", borderTop: "1px solid #F0EEFA", fontSize: 14.5, lineHeight: 1.45 }}>
                <span aria-hidden="true" style={{ color: "#2F8F5B", fontWeight: 900 }}>✓</span><span>{t}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {words && words.length > 0 && (
        <>
          <h3 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800 }}>{t("New words")}</h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
            {words.map((w) => (
              <span key={w.word} style={{ fontSize: 13, padding: "5px 11px", borderRadius: 999, background: "#F1EFFC", color: "#2A2680" }}>
                <b>{w.word}</b> · {w.ru}
              </span>
            ))}
          </div>
        </>
      )}

      <h3 style={{ margin: "0 0 8px", fontSize: 17, fontWeight: 800 }}>{t("Your results")}</h3>
      <div style={{ border: "1px solid #ECEBF3", borderRadius: 14, overflow: "hidden" }}>
        {rows.map((r, i) => (
          <button key={r.key} type="button" onClick={() => onOpenStep(r.key)}
            style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, padding: "11px 14px", border: "none", borderTop: i ? "1px solid #F0EEFA" : "none", background: "white", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}>
            <span style={{ flex: 1, fontWeight: 700, fontSize: 14 }}>{t(r.label)}{r.optional ? <span style={{ fontWeight: 600, color: "#8B8AA6" }}> · {t("optional")}</span> : null}</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: r.done ? "#1D5E31" : "#8B8AA6" }}>{r.value}</span>
            <span aria-hidden="true" style={{ color: "#C9C6E4" }}>›</span>
          </button>
        ))}
      </div>
      {!all && <p style={{ fontSize: 13.5, color: "#5D5A8C", marginTop: 12 }}>{t("Finish the remaining steps to complete the lesson. Tap a step to open it.")}</p>}
    </div>
  );
}
