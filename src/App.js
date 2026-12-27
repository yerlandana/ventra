// src/App.js
import { useState, useEffect, useRef } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, collection, getDocs } from "firebase/firestore";
import { SKELETONS, LESSON_SKELETON } from "./skeletons";
import { HOMEWORK, PRACTICE } from "./homework";
import { DISCUSSION_TOPICS } from "./discussion";
import WorkbookPage from "./WorkbookPage";
import DailyPage, { DailyStrip } from "./DailyPage";
import WordGames from "./WordGames";
import LoginScene from "./LoginScene";
import MockHub, { MockStrip, LessonMocks, MockFrame } from "./MockHub";
import ReelsPage from "./ReelsPage";
import TopicsPage, { TopicsReport } from "./TopicsPage";
import InstallHint from "./InstallHint";
import { MOCKS } from "./mockTests";
import { t, useLang, LangSwitch } from "./i18n";
import { useCopyGuard } from "./copyGuard";
import RealEnglishPage, { CourseCatalog, RealEnglishReport } from "./RealEnglishPage";
import EssayCheckerPage, { EssaysReport, EXAM_KEY } from "./EssayCheckerPage";
import { LESSON_WORDS } from "./lessonWords";
import { LESSON_EXTRAS } from "./lessonExtras";
import { KahootStep, ResultsStep } from "./LessonWrapUp";
import { GameBadge, GamePanel, Confetti, XpBurst, LevelUp, levelFor, totalPoints, streakOf, questsOf, seenLevel, setSeenLevel } from "./gamify";
import { readLocal as readLocalMocks } from "./mockTests";
import { LEVELS as WORKBOOK_LEVELS } from "./workbook";
import { MC_DECK, MC_GAME, MC_READING, MC_SPEAKING, MC_PIE, MC_WRITING } from "./masterclass";
import { getStorage, ref as storageRef, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, onAuthStateChanged, signOut } from "firebase/auth";

// ─── FIREBASE CONFIG ───
const firebaseConfig = {
  apiKey: "AIzaSyB4tHLoM4JHRnFhYWg6fWMrKH_VqboOfGs",
  authDomain: "login-8c975.firebaseapp.com",
  databaseURL: "https://login-8c975.firebaseio.com",
  projectId: "login-8c975",
  storageBucket: "login-8c975.firebasestorage.app",
  messagingSenderId: "579935469606",
  appId: "1:579935469606:web:fdfa1d938afc2f3fc726e7",
  measurementId: "G-WDF1RWTML3"
};

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);
const auth = getAuth(firebaseApp);
const storage = getStorage(firebaseApp);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const ADMIN_EMAIL = "dyerlanova@gmail.com";
// Students who can log in directly (no DB entry needed) with every module unlocked.
// Empty: every student now comes from the roster the teacher manages in Admin.
const FULL_ACCESS = {};
const hasFullAccess = (email) => !!FULL_ACCESS[(email || "").trim().toLowerCase()];

// ─── AUTH: verify a signed-in Google user and build their session ───
// Throws "no-access" / "revoked" when the account isn't allowed in.
async function resolveSession(user) {
  const email = (user.email || "").trim().toLowerCase();
  if (!email) throw new Error("no-email");
  if (email === ADMIN_EMAIL) {
    return { email, role: "admin", name: user.displayName || "Teacher Dana" };
  }
  if (FULL_ACCESS[email]) {
    try { await FB.setStudent(email, { name: FULL_ACCESS[email], status: "active", fullAccess: true, lastLogin: new Date().toISOString() }); } catch(_) {}
    return { email, role: "student", name: FULL_ACCESS[email] };
  }
  const student = await FB.getStudent(email);
  if (!student) throw new Error("no-access");
  if (student.status === "revoked") throw new Error("revoked");
  await FB.updateStudent(email, { lastLogin: new Date().toISOString() });
  return { email, role: "student", name: student.name || user.displayName || email, masterclassOnly: student.plan === "masterclass" };
}

// ─── FIRESTORE HELPERS ───
const FB = {
  // Students
  getStudents: async () => {
    const snap = await getDocs(collection(db, "students"));
    const result = {};
    snap.forEach(d => { result[d.id] = d.data(); });
    return result;
  },
  getStudent: async (email) => {
    const snap = await getDoc(doc(db, "students", email));
    return snap.exists() ? snap.data() : null;
  },
  setStudent: async (email, data) => {
    await setDoc(doc(db, "students", email), data);
  },
  updateStudent: async (email, data) => {
    await updateDoc(doc(db, "students", email), data);
  },
  deleteStudent: async (email) => {
    await deleteDoc(doc(db, "students", email));
  },
  // Progress
  getProgress: async (email) => {
    const snap = await getDoc(doc(db, "progress", email));
    return snap.exists() ? snap.data() : {};
  },
  setProgress: async (email, data) => {
    await setDoc(doc(db, "progress", email), data, { merge: true });
  },
  getAllProgress: async () => {
    const snap = await getDocs(collection(db, "progress"));
    const result = {};
    snap.forEach(d => { result[d.id] = d.data(); });
    return result;
  },
  // Submissions
  getSubmissions: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? snap.data() : {};
  },
  setSubmission: async (email, lessonId, data) => {
    await setDoc(doc(db, "submissions", email), { [lessonId]: data }, { merge: true });
  },
  // Workbook answers live in the student's submissions document, which only the student and the teacher can read.
  getWorkbook: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? (snap.data().workbook || null) : null;
  },
  setWorkbook: async (email, workbook) => {
    await setDoc(doc(db, "submissions", email), { workbook }, { merge: true });
  },
  // Mock test results (Listening, Reading, Speaking pages in public/), next to the workbook in the same document.
  getMocks: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? (snap.data().mocks || []) : [];
  },
  setMocks: async (email, mocks) => {
    await setDoc(doc(db, "submissions", email), { mocks }, { merge: true });
  },
  // Essays checked in the Essay Checker (last 30, with the AI report), same document.
  getEssays: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? (snap.data().essays || []) : [];
  },
  setEssays: async (email, essays) => {
    await setDoc(doc(db, "submissions", email), { essays }, { merge: true });
  },
  // Real English (B1 -> B2) course progress and writing, same document.
  getRealEnglish: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? (snap.data().realEnglish || null) : null;
  },
  setRealEnglish: async (email, realEnglish) => {
    await setDoc(doc(db, "submissions", email), { realEnglish }, { merge: true });
  },
  // Reels feed (short videos from the teacher), newest first. Only the teacher can write config/.
  getReels: async () => {
    const snap = await getDoc(doc(db, "config", "reels"));
    return snap.exists() ? (snap.data().items || []) : null;
  },
  setReels: async (items) => {
    await setDoc(doc(db, "config", "reels"), { items });
  },
  // Topics progress (presentation, discussion, test, mock per topic), in the student's submissions document.
  getTopics: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? (snap.data().topics || {}) : {};
  },
  setTopics: async (email, topics) => {
    await setDoc(doc(db, "submissions", email), { topics }, { merge: true });
  },
  // Reels the student saved (ids), in the student's own submissions document.
  getReelsSaved: async (email) => {
    const snap = await getDoc(doc(db, "submissions", email));
    return snap.exists() ? ((snap.data().reels || {}).saved || []) : [];
  },
  setReelsSaved: async (email, saved) => {
    await setDoc(doc(db, "submissions", email), { reels: { saved } }, { merge: true });
  },
  // Kahoot challenge links per lesson (pasted by the teacher in the lesson's Kahoot step).
  getKahootLinks: async () => {
    const snap = await getDoc(doc(db, "config", "kahoots"));
    return snap.exists() ? snap.data() : {};
  },
  setKahootLink: async (lessonId, url) => {
    await setDoc(doc(db, "config", "kahoots"), { [lessonId]: url }, { merge: true });
  },
  // Modules — каждый урок хранится отдельно
  getModules: async () => {
    const snap = await getDoc(doc(db, "config", "structure"));
    if (!snap.exists()) return null;
    const structure = snap.data().modules;
    // Конвертируем pairs обратно в массивы
    structure.forEach(m => m.lessons.forEach(l => {
      l.quiz.questions.forEach(q => {
        if (q.type === "match" && q.pairs && q.pairs[0] && q.pairs[0].k !== undefined) {
          q.pairs = q.pairs.map(p => [p.k, p.v]);
        }
      });
    }));
    // Загружаем материалы каждого урока отдельно
    const allLessons = structure.flatMap(m => m.lessons);
    await Promise.all(allLessons.map(async (lesson) => {
      try {
        const lSnap = await getDoc(doc(db, "lessons", lesson.id));
        if (lSnap.exists()) lesson.materials = lSnap.data().materials || [];
        else lesson.materials = [];
      } catch(e) { lesson.materials = []; }
    }));
    return structure;
  },
  setModules: async (modules) => {
    // Конвертируем вложенные массивы (pairs) в объекты для Firestore
    const sanitize = (modules) => modules.map(m => ({
      ...m,
      lessons: m.lessons.map(l => ({
        ...l,
        materials: [],
        quiz: {
          ...l.quiz,
          questions: l.quiz.questions.map(q => {
            if (q.type === "match" && q.pairs) {
              return {
                ...q,
                pairs: q.pairs.map(([k, v]) => ({ k, v }))
              };
            }
            return q;
          })
        }
      }))
    }));
    const structure = sanitize(modules);
    await setDoc(doc(db, "config", "structure"), { modules: structure });
    // Сохраняем материалы каждого урока отдельно
    const allLessons = modules.flatMap(m => m.lessons);
    await Promise.all(allLessons.map(l =>
      setDoc(doc(db, "lessons", l.id), { materials: l.materials || [] }, { merge: true })
    ));
  },
  // Сохранить материалы только одного урока
  setLessonMaterials: async (lessonId, materials) => {
    await setDoc(doc(db, "lessons", lessonId), { materials }, { merge: true });
  },
  getLessonMaterials: async (lessonId) => {
    const snap = await getDoc(doc(db, "lessons", lessonId));
    return snap.exists() ? (snap.data().materials || []) : [];
  },
  // Files the teacher uploads for a lesson (videos, slides, PDFs)
  uploadLessonFile: (lessonId, file, onProgress) => new Promise((resolve, reject) => {
    const path = `lessons/${lessonId}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const task = uploadBytesResumable(storageRef(storage, path), file, { contentType: file.type });
    task.on("state_changed",
      snap => onProgress(Math.round(snap.bytesTransferred / snap.totalBytes * 100)),
      reject,
      async () => resolve({ path, url: await getDownloadURL(task.snapshot.ref) }));
  }),
  deleteLessonFile: (path) => deleteObject(storageRef(storage, path)),
};

// ─── LOCAL SESSION ───
const getSession = () => { try { return JSON.parse(localStorage.getItem("lms_session")); } catch { return null; } };
const saveSession = (s) => localStorage.setItem("lms_session", JSON.stringify(s));

// ─── TAG COLORS — only the 4 IELTS skills carry an accent; everything else is monochrome ───
const TC = {
  Reading:   "#FF5959",
  Listening: "#FAD05A",
  Writing:   "#49BEB6",
  Speaking:  "#075F63",
  Intro:   "#6b7280",
  Vocab:   "#6b7280",
  Grammar: "#374151",
  Mock:    "#0a0a0a",
  Final:   "#0a0a0a",
};
// Tag chip text color — yellow Listening needs dark text for contrast
const TT = (tag) => tag === "Listening" ? "#0a0a0a" : "#ffffff";

// ─── ASSIGNMENT TIMER + SELF-ASSESSMENT RUBRIC ───
const ASSIGNMENT_TIMER_MS = 60 * 60 * 1000; // 1 hour
const RUBRIC_DEFS = {
  essay: [
    { key: "tr",  label: "Task Response",        help: "Did I fully answer all parts of the question with a clear position and developed ideas?" },
    { key: "cc",  label: "Coherence & Cohesion", help: "Is the essay logically organised with clear paragraphs and appropriate linkers?" },
    { key: "lr",  label: "Lexical Resource",     help: "Is my vocabulary varied and accurate, with some less common words used correctly?" },
    { key: "gra", label: "Grammar",              help: "Did I use a range of structures (complex, conditional, passive) with few errors?" },
  ],
  speaking: [
    { key: "fc",  label: "Fluency & Coherence",  help: "Did I speak smoothly without long pauses and connect ideas well?" },
    { key: "lr",  label: "Lexical Resource",     help: "Did I use a range of vocabulary, including topic-specific words and natural expressions?" },
    { key: "gra", label: "Grammar",              help: "Did I use a mix of simple and complex sentences with few errors?" },
    { key: "pr",  label: "Pronunciation",        help: "Was my pronunciation clear, with natural rhythm, stress and intonation?" },
  ],
};
const BAND_OPTIONS = [4, 5, 6, 7, 8, 9];
const BAND_HINT = { 4:"Limited", 5:"Modest", 6:"Competent", 7:"Good", 8:"Very good", 9:"Expert" };
const wordCountOf = (s) => (s || "").trim().split(/\s+/).filter(Boolean).length;
const fmtTime = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
};

// ─── TIMED TEST: 25 questions · 30-minute limit ───
const QUIZ_TIMER_MS = 30 * 60 * 1000; // 30 minutes

// ─── QUIZ ILLUSTRATIONS (inline SVG, aviation + IELTS themed) ───
const QUIZ_SVG = {
  plane: (
    <g>
      <path d="M14,46 L86,30 Q98,27 104,34 Q98,41 86,40 L60,42 L44,58 L36,57 L44,43 L24,45 L16,53 L10,52 Z" fill="#5F4FD9"/>
      <circle cx="98" cy="35" r="3" fill="#9ED9CF"/>
      <path d="M50,42 L40,30 L46,30 L60,40 Z" fill="#0D4F45"/>
    </g>
  ),
  airport: (
    <g>
      <rect x="14" y="40" width="92" height="26" rx="3" fill="#5F4FD9" opacity=".9"/>
      <path d="M14,40 Q60,24 106,40 Z" fill="#49BEB6"/>
      <g fill="#E5EEFA"><rect x="22" y="46" width="10" height="14"/><rect x="38" y="46" width="10" height="14"/><rect x="54" y="46" width="10" height="14"/><rect x="70" y="46" width="10" height="14"/><rect x="86" y="46" width="10" height="14"/></g>
      <path d="M70,30 L90,16 L92,18 L78,34 Z" fill="#0a0a0a"/>
    </g>
  ),
  controlTower: (
    <g>
      <rect x="52" y="30" width="14" height="40" fill="#7A7870"/>
      <path d="M44,30 L74,30 L68,14 L50,14 Z" fill="#5F4FD9"/>
      <rect x="50" y="18" width="18" height="8" fill="#E5EEFA"/>
      <rect x="28" y="64" width="62" height="6" fill="#3D3C39"/>
    </g>
  ),
  runway: (
    <g>
      <path d="M30,16 L48,16 L82,68 L10,68 Z" fill="#3D3C39"/>
      <g fill="#F5C07A"><rect x="42" y="22" width="6" height="8"/><rect x="40" y="36" width="8" height="9"/><rect x="36" y="52" width="10" height="10"/></g>
    </g>
  ),
  boardingPass: (
    <g>
      <rect x="12" y="24" width="96" height="36" rx="4" fill="#fff" stroke="#5F4FD9" strokeWidth="2"/>
      <rect x="78" y="24" width="2" height="36" fill="#5F4FD9" strokeDasharray="3 3"/>
      <circle cx="93" cy="42" r="9" fill="#E5EEFA"/>
      <path d="M88,42 L98,38 L96,42 L98,46 Z" fill="#5F4FD9"/>
      <g fill="#5F4FD9"><rect x="20" y="32" width="34" height="4" rx="2"/><rect x="20" y="42" width="24" height="3" rx="1.5"/><rect x="20" y="49" width="40" height="3" rx="1.5"/></g>
    </g>
  ),
  departureBoard: (
    <g>
      <rect x="14" y="18" width="92" height="48" rx="4" fill="#0a0a0a"/>
      <g fill="#49BEB6"><rect x="20" y="24" width="30" height="5"/><rect x="56" y="24" width="18" height="5"/><rect x="80" y="24" width="20" height="5" fill="#F5C07A"/></g>
      <g fill="#9ED9CF" opacity=".8"><rect x="20" y="35" width="26" height="4"/><rect x="56" y="35" width="16" height="4"/><rect x="80" y="35" width="20" height="4" fill="#F5C07A"/><rect x="20" y="44" width="30" height="4"/><rect x="56" y="44" width="14" height="4"/><rect x="80" y="44" width="20" height="4" fill="#F5C07A"/><rect x="20" y="53" width="24" height="4"/><rect x="56" y="53" width="18" height="4"/><rect x="80" y="53" width="20" height="4" fill="#FF5959"/></g>
    </g>
  ),
  worldMap: (
    <g>
      <circle cx="60" cy="42" r="30" fill="#E5EEFA" stroke="#5F4FD9" strokeWidth="1.5"/>
      <path d="M44,30 Q54,26 62,32 Q56,40 64,46 Q52,52 46,46 Q40,38 44,30 Z" fill="#49BEB6"/>
      <path d="M70,34 Q80,32 82,40 Q76,48 70,44 Z" fill="#49BEB6"/>
      <path d="M40,42 Q70,18 86,40" fill="none" stroke="#FF5959" strokeWidth="2" strokeDasharray="2 4"/>
      <circle cx="40" cy="42" r="3" fill="#FF5959"/><circle cx="86" cy="40" r="3" fill="#FF5959"/>
    </g>
  ),
  luggage: (
    <g>
      <rect x="40" y="30" width="40" height="40" rx="5" fill="#5F4FD9"/>
      <rect x="52" y="20" width="16" height="12" rx="4" fill="none" stroke="#3D3C39" strokeWidth="3"/>
      <g stroke="#9ED9CF" strokeWidth="2"><line x1="48" y1="36" x2="48" y2="64"/><line x1="72" y1="36" x2="72" y2="64"/></g>
      <rect x="55" y="44" width="10" height="8" rx="2" fill="#F5C07A"/>
    </g>
  ),
  passport: (
    <g>
      <rect x="36" y="18" width="48" height="48" rx="3" fill="#0D4F45"/>
      <circle cx="60" cy="38" r="11" fill="none" stroke="#F5C07A" strokeWidth="2"/>
      <path d="M60,27 L60,49 M49,38 L71,38" stroke="#F5C07A" strokeWidth="1"/>
      <rect x="48" y="55" width="24" height="4" rx="2" fill="#F5C07A"/>
    </g>
  ),
  headphones: (
    <g>
      <path d="M30,52 V42 a30,30 0 0,1 60,0 V52" fill="none" stroke="#5F4FD9" strokeWidth="5"/>
      <rect x="24" y="48" width="14" height="20" rx="5" fill="#5F4FD9"/>
      <rect x="82" y="48" width="14" height="20" rx="5" fill="#5F4FD9"/>
    </g>
  ),
  book: (
    <g>
      <path d="M60,26 Q44,20 26,24 V62 Q44,58 60,64 Q76,58 94,62 V24 Q76,20 60,26 Z" fill="#49BEB6"/>
      <path d="M60,26 V64" stroke="#0D4F45" strokeWidth="2"/>
      <g stroke="#E0F4EF" strokeWidth="1.5"><line x1="32" y1="34" x2="54" y2="32"/><line x1="32" y1="42" x2="54" y2="40"/><line x1="66" y1="32" x2="88" y2="34"/><line x1="66" y1="40" x2="88" y2="42"/></g>
    </g>
  ),
  pencil: (
    <g>
      <rect x="30" y="44" width="50" height="14" rx="2" transform="rotate(-30 55 51)" fill="#F5C07A"/>
      <path d="M70,30 L82,24 L86,34 Z" transform="rotate(-30 78 29)" fill="#0a0a0a"/>
      <rect x="28" y="44" width="8" height="14" transform="rotate(-30 32 51)" fill="#FF5959"/>
    </g>
  ),
  speechBubble: (
    <g>
      <path d="M22,24 H98 a6,6 0 0,1 6,6 V52 a6,6 0 0,1 -6,6 H46 L34,68 V58 H22 a6,6 0 0,1 -6,-6 V30 a6,6 0 0,1 6,-6 Z" fill="#49BEB6"/>
      <g fill="#fff"><circle cx="42" cy="41" r="4"/><circle cx="60" cy="41" r="4"/><circle cx="78" cy="41" r="4"/></g>
    </g>
  ),
  clock: (
    <g>
      <circle cx="60" cy="42" r="26" fill="#fff" stroke="#5F4FD9" strokeWidth="4"/>
      <path d="M60,42 V26 M60,42 L74,48" stroke="#0a0a0a" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="60" cy="42" r="3" fill="#FF5959"/>
    </g>
  ),
  lineGraph: (
    <g>
      <line x1="22" y1="20" x2="22" y2="64" stroke="#7A7870" strokeWidth="2"/>
      <line x1="22" y1="64" x2="100" y2="64" stroke="#7A7870" strokeWidth="2"/>
      <polyline points="26,58 44,48 60,52 76,32 96,24" fill="none" stroke="#5F4FD9" strokeWidth="3"/>
      <g fill="#FF5959"><circle cx="44" cy="48" r="3"/><circle cx="76" cy="32" r="3"/><circle cx="96" cy="24" r="3"/></g>
    </g>
  ),
  barChart: (
    <g>
      <line x1="22" y1="20" x2="22" y2="64" stroke="#7A7870" strokeWidth="2"/>
      <line x1="22" y1="64" x2="100" y2="64" stroke="#7A7870" strokeWidth="2"/>
      <g><rect x="32" y="44" width="13" height="20" fill="#5F4FD9"/><rect x="52" y="32" width="13" height="32" fill="#49BEB6"/><rect x="72" y="38" width="13" height="26" fill="#F5C07A"/><rect x="92" y="50" width="8" height="14" fill="#FF5959"/></g>
    </g>
  ),
  pieChart: (
    <g transform="translate(60,42)">
      <path d="M0,0 L0,-28 A28,28 0 0,1 24,14 Z" fill="#5F4FD9"/>
      <path d="M0,0 L24,14 A28,28 0 0,1 -18,21 Z" fill="#49BEB6"/>
      <path d="M0,0 L-18,21 A28,28 0 0,1 -27,-7 Z" fill="#F5C07A"/>
      <path d="M0,0 L-27,-7 A28,28 0 0,1 0,-28 Z" fill="#FF5959"/>
      <circle cx="0" cy="0" r="10" fill="#fff"/>
    </g>
  ),
};
const QuizImage = ({ id }) => {
  const art = QUIZ_SVG[id];
  if (!art) return null;
  return (
    <div style={{ borderRadius:12, overflow:"hidden", border:"1px solid #e5e5e5", marginBottom:18,
      background:"linear-gradient(160deg,#E5EEFA 0%,#E0F4EF 100%)" }}>
      <svg viewBox="0 0 120 80" width="100%" style={{ display:"block", maxHeight:160 }} role="img" aria-label={`${id} illustration`}>{art}</svg>
    </div>
  );
};

// ─── BRAND LOGO (inline SVG) ───
const BrandLogo = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style={{ display:"block", flexShrink:0 }}>
    <rect width="32" height="32" rx="7" fill="#0a0a0a"/>
    <text x="16" y="22" textAnchor="middle" fontSize="18" fontWeight="800" fill="#ffffff"
          fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
          letterSpacing="-1">8</text>
    <circle cx="25" cy="7" r="2.5" fill="#FF5959"/>
  </svg>
);
const Brand = ({ size = 22, onClick }) => (
  <div onClick={onClick} style={{ display:"flex", alignItems:"center", gap:8, cursor: onClick ? "pointer" : "default" }}>
    <BrandLogo size={size} />
    <span style={{ fontWeight:800, fontSize:15, color:"#0a0a0a", letterSpacing:"-0.3px" }}>IELTS<span style={{ color:"#0a0a0a" }}>8</span></span>
  </div>
);

/// ─── UPDATED INITIAL_MODULES ───
// Replace the existing INITIAL_MODULES constant in src/App.js with this block.
// 25 lessons across 5 modules: 20 topic lessons and 5 mock-test lessons (each mock counts as a lesson).

const INITIAL_MODULES = [
  // ──────────────────────────────────────────────
  // MODULE 1: LISTENING & READING FOUNDATIONS
  // ──────────────────────────────────────────────
  {
    id: 1, title: "MODULE 1: LISTENING & READING FOUNDATIONS", color: "#0a0a0a", bg: "#fafafa",
    lessons: [
      {
        id: "1-1", n: 1,
        title: "Listening Part 1: Form & Note Completion",
        tag: "Listening", materials: [], mockLink: "mock-1",
        quiz: { questions: [{"type":"mc","q":"How many questions are there in IELTS Listening Part 1?","options":["5","10","20","40"],"answer":1,"points":10,"img":"headphones"},{"type":"mc","q":"What does Part 1 usually sound like?","options":["An academic lecture","A conversation between two people about an everyday situation","A university seminar","A talk by one speaker on a science topic"],"answer":1,"points":10,"img":"speechBubble"},{"type":"mc","q":"Which task type is most common in Part 1?","options":["Form or note completion","Essay writing","Diagram labelling","Matching headings"],"answer":0,"points":10},{"type":"mc","q":"The instruction says ONE WORD AND/OR A NUMBER. Which answer is allowed?","options":["the green bridge","12 Hill Road","Tuesday","on Tuesday morning"],"answer":2,"points":10},{"type":"mc","q":"What should you do in the time before the audio starts?","options":["Relax and wait","Read the form and predict the type of each answer","Write random answers","Read Part 4"],"answer":1,"points":10,"img":"clock"},{"type":"mc","q":"The gap says: Phone: ___ . What type of answer do you expect?","options":["A name","A number","A date","A place"],"answer":1,"points":10},{"type":"mc","q":"You hear: \"It's on the 5th, sorry, the 15th of May.\" What do you write?","options":["5 May","15 May","5 or 15 May","Nothing"],"answer":1,"points":10},{"type":"mc","q":"You hear: \"H, A, double R, I, S.\" What do you write?","options":["Haris","Harris","Harriss","Hariss"],"answer":1,"points":10},{"type":"mc","q":"In a phone number, speakers often say \"oh\" for:","options":["0","1","8","the letter H only"],"answer":0,"points":10},{"type":"mc","q":"You missed an answer. What should you do?","options":["Stop and think about it","Ask for the audio again","Leave it, follow the next question and guess at the end","Go back to the first question"],"answer":2,"points":10},{"type":"tf","q":"You hear each recording only once in the real test.","answer":true,"points":10},{"type":"tf","q":"Spelling mistakes in a Part 1 answer can lose the mark.","answer":true,"points":10},{"type":"tf","q":"Going over the word limit can lose the mark, even if the idea is correct.","answer":true,"points":10},{"type":"tf","q":"The answers in a Part 1 form usually come in the same order as the audio.","answer":true,"points":10},{"type":"tf","q":"The first number a speaker says is always the correct answer.","answer":false,"points":10},{"type":"fitb","q":"A wrong answer mentioned on purpose to confuse you is called a _______.","answer":"distractor","points":10},{"type":"fitb","q":"Before listening, you try to guess the type of each answer. This skill is called _______.","answer":"predicting","points":10},{"type":"fitb","q":"A speaker spells a name. \"T, T\" can also be said as _______ T.","answer":"double","points":10},{"type":"fitb","q":"Part 1 is the _______ of the four Listening parts.","answer":"easiest","points":10},{"type":"match","q":"Match each gap to the type of answer you expect","pairs":[["Family name: ___","A spelled word"],["Phone: ___","A number"],["Start date: ___","A day and month"],["Fee: £ ___","An amount of money"]],"points":20},{"type":"match","q":"Match each phrase to what it signals","pairs":[["sorry, I mean","A correction"],["double T","Two letters the same"],["in the end","The final decision"],["oh","The number zero"]],"points":20,"img":"headphones"}]},
        assignment: { type: "writing", prompt: "Listen to the phone call and complete the enrolment form. Write ONE WORD AND/OR A NUMBER for each answer." }
      },
      {
        id: "1-2", n: 2,
        title: "Reading — True/False/Not Given, MCQ, Short Answer | Articles",
        tag: "Reading", materials: [],
        quiz: { questions: [{"type":"mc","q":"In an IELTS Reading 'True/False/Not Given' task, when should you choose 'Not Given'?","options":["When the statement contradicts the passage","When the statement agrees with the passage","When there is no information in the passage to confirm or deny the statement","When the statement is partly true"],"answer":2,"points":10,"img":"book"},{"type":"mc","q":"In a 'Yes/No/Not Given' task, what exactly are you assessing the statements against?","options":["The writer's claims or opinions","Stated facts only","Your own opinion","Information from other passages"],"answer":0,"points":10},{"type":"mc","q":"If a Short Answer question says 'NO MORE THAN THREE WORDS AND/OR A NUMBER', which answer is acceptable?","options":["'in the early nineteenth century'","'1850'","'a very large number of people'","'the second half of the year'"],"answer":1,"points":10},{"type":"mc","q":"Which is the BEST strategy for True/False/Not Given questions?","options":["Read the whole passage word by word first","Use your background knowledge to decide","Match keywords and look for paraphrases in the passage","Always pick 'Not Given' if unsure"],"answer":2,"points":10,"img":"book"},{"type":"mc","q":"In an IELTS MCQ with one correct answer, the wrong options are often called:","options":["Synonyms","Distractors","Paraphrases","Headings"],"answer":1,"points":10},{"type":"mc","q":"Choose the correct article: 'She is ___ honest student.'","options":["a","an","the","(no article)"],"answer":1,"points":10},{"type":"mc","q":"Choose the correct article: 'He bought ___ university degree online.'","options":["a","an","the","(no article)"],"answer":0,"points":10},{"type":"mc","q":"Which sentence uses 'the' correctly?","options":["The honesty is important.","I play the piano every day.","She likes the music in general.","We had the breakfast at home."],"answer":1,"points":10},{"type":"mc","q":"Choose the correct option: 'The sun rises in ___ east.'","options":["a","an","the","(no article)"],"answer":2,"points":10,"img":"worldMap"},{"type":"mc","q":"Which sentence correctly uses the zero article?","options":["I love the nature.","Cats are independent animals.","She went to the bed early.","The life is hard."],"answer":1,"points":10},{"type":"mc","q":"Choose the correct article: 'We flew over ___ Pacific Ocean.'","options":["a","an","the","(no article)"],"answer":2,"points":10,"img":"plane"},{"type":"mc","q":"Choose the correct article: '___ Mount Everest is the highest mountain on Earth.'","options":["A","An","The","(no article)"],"answer":3,"points":10},{"type":"mc","q":"In TFNG questions, the statements usually appear:","options":["In a random order","In the same order as the information in the passage","In reverse order","Grouped by paragraph headings"],"answer":1,"points":10,"img":"book"},{"type":"tf","q":"In IELTS Reading, 'False' means the statement directly contradicts the information in the passage.","answer":true,"points":10},{"type":"tf","q":"Exceeding the word limit in a Short Answer question (e.g. writing four words when three are allowed) still earns the mark if the meaning is correct.","answer":false,"points":10},{"type":"tf","q":"You should use your own general knowledge, rather than the passage, to answer True/False/Not Given questions.","answer":false,"points":10,"img":"book"},{"type":"tf","q":"The indefinite articles 'a' and 'an' can be used before plural nouns.","answer":false,"points":10},{"type":"tf","q":"We use 'an' before a word that begins with a vowel sound, not just a vowel letter.","answer":true,"points":10},{"type":"fitb","q":"When a statement contradicts the passage in a TFNG task, the correct answer is _______.","answer":"false","points":10},{"type":"fitb","q":"Use the article _______ before a singular noun beginning with a consonant sound, as in '_____ book'.","answer":"a","points":10,"img":"book"},{"type":"fitb","q":"We use the definite article _______ when referring to something already mentioned or known to both speakers.","answer":"the","points":10},{"type":"fitb","q":"In a TFNG task, if the passage neither confirms nor contradicts the statement, the answer is 'Not _______'.","answer":"given","points":10},{"type":"fitb","q":"Choose the article: 'I need _______ umbrella because it is raining.'","answer":"an","points":10},{"type":"match","q":"Match each TFNG answer to the correct situation","pairs":[["True","The statement agrees with the passage"],["False","The statement contradicts the passage"],["Not Given","There is no relevant information in the passage"]],"points":20,"img":"book"},{"type":"match","q":"Match each noun phrase to the correct article","pairs":[["apple (one of many)","an"],["Sahara Desert","the"],["water (in general)","(no article)"],["car (one, first mention)","a"]],"points":20}]},
        assignment: { type: "writing", prompt: "Read any English news article. Write 5 True/False/Not Given statements about it (with answers) and use 'a', 'an', 'the' correctly in 6 example sentences." }
      },
      {
        id: "1-3", n: 3,
        title: "Writing Task 1 — Line Graph | Past Simple vs Past Continuous",
        tag: "Writing", materials: [],
        quiz: { questions: [{"type":"mc","q":"In an IELTS Writing Task 1 line graph response, what should the overview paragraph contain?","options":["Specific data figures for every year","The main trends and most notable features","Your personal opinion about the data","A conclusion recommending action"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"Which verb best describes a sudden, steep increase on a line graph?","options":["edged up","rose sharply","dipped slightly","levelled off"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"Choose the correct sentence using the Past Simple to describe a completed trend.","options":["Sales were rising in 2010.","Sales rose to 50 units in 2010.","Sales have risen in 2010.","Sales rise in 2010."],"answer":1,"points":10},{"type":"mc","q":"The word 'plateaued' on a line graph means the figures:","options":["increased rapidly","remained stable / stayed the same","fell to zero","fluctuated wildly"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"Which sentence correctly uses the Past Continuous?","options":["The number fell while prices were rising.","The number was fell while prices rose.","The number falling while prices rose.","The number fell while prices rise."],"answer":0,"points":10},{"type":"mc","q":"What is the best adverb to describe a slow, steady increase?","options":["dramatically","gradually","abruptly","steeply"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"When a line reaches its highest point before declining, we say it:","options":["bottomed out","peaked","stagnated","plummeted"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"Which tense is normally used for the main body description of a line graph showing past years (e.g. 1990-2000)?","options":["Present Simple","Past Simple","Present Perfect","Future Simple"],"answer":1,"points":10},{"type":"mc","q":"Identify the noun form: 'There was a sharp _____ in unemployment.'","options":["rise","rose","risen","rising"],"answer":0,"points":10},{"type":"mc","q":"Which sentence describes data that went up and down repeatedly?","options":["The figures plateaued throughout the decade.","The figures fluctuated throughout the decade.","The figures plummeted throughout the decade.","The figures soared throughout the decade."],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"Choose the grammatically correct combination of Past Simple and Past Continuous.","options":["While the population grew, prices were also increasing.","While the population growing, prices increased.","While the population grow, prices were increasing.","While the population was grew, prices increased."],"answer":0,"points":10},{"type":"mc","q":"Which phrase correctly introduces a Task 1 report?","options":["I think the graph is interesting because","The line graph illustrates the changes in","In my opinion the data shows","To sum up the graph proves that"],"answer":1,"points":10},{"type":"mc","q":"What does 'a slight decline' indicate?","options":["A small decrease","A large decrease","A sudden increase","No change at all"],"answer":0,"points":10},{"type":"tf","q":"A good IELTS Task 1 line graph answer should include your personal opinion.","answer":false,"points":10},{"type":"tf","q":"The Past Continuous (was/were + -ing) is often used to show a longer action in progress at a point in the past.","answer":true,"points":10},{"type":"tf","q":"The words 'rose' and 'increased' have a similar meaning when describing trends.","answer":true,"points":10},{"type":"tf","q":"'Plummeted' describes a gradual, gentle decrease.","answer":false,"points":10},{"type":"tf","q":"For a line graph covering future projections (e.g. up to 2050), you may use future forms such as 'will' or 'is expected to'.","answer":true,"points":10,"img":"lineGraph"},{"type":"fitb","q":"The opposite of the verb 'rose' when describing a downward trend is _______.","answer":"fell","points":10},{"type":"fitb","q":"When a line reaches its maximum value, we say it _______ at that point.","answer":"peaked","points":10,"img":"lineGraph"},{"type":"fitb","q":"Past Continuous is formed with 'was' or 'were' plus the verb's _______ form (e.g. rising).","answer":"ing","points":10},{"type":"fitb","q":"An adverb meaning 'slowly and steadily' often used for gentle trends is _______.","answer":"gradually","points":10},{"type":"fitb","q":"When figures stay at the same level over time, we can say they _______ (remained flat).","answer":"plateaued","points":10,"img":"lineGraph"},{"type":"match","q":"Match each trend verb to its meaning","pairs":[["rose","went up"],["fell","went down"],["fluctuated","rose and fell repeatedly"],["plateaued","stayed the same"]],"points":20},{"type":"match","q":"Match each adverb to the type of change it describes","pairs":[["sharply","a sudden, large change"],["gradually","a slow, steady change"],["slightly","a small change"]],"points":20}]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 1: The line graph below shows the percentage of people using the internet in three countries (UK, Kazakhstan, Japan) from 2000 to 2020.\nUK: 25% → 96%, Kazakhstan: 2% → 79%, Japan: 30% → 93%.\nSummarise the main features and make comparisons where relevant. Write at least 150 words.\nAlso write 4 original sentences using Past Simple and Past Continuous together." }
      },
      {
        id: "1-4", n: 4,
        title: "Writing Task 2 — Advantages/Disadvantages Essay | Grammar Review",
        tag: "Writing", materials: [],
        quiz: { questions: [{"type":"mc","q":"What is the minimum word count required for IELTS Writing Task 2?","options":["150 words","200 words","250 words","300 words"],"answer":2,"points":10,"img":"pencil"},{"type":"mc","q":"How many minutes are you advised to spend on Writing Task 2?","options":["20 minutes","30 minutes","40 minutes","60 minutes"],"answer":2,"points":10,"img":"clock"},{"type":"mc","q":"Which is the recommended structure for an advantages/disadvantages essay?","options":["Introduction, one body paragraph, conclusion","Introduction, two body paragraphs, conclusion","Conclusion, body, introduction","Body paragraphs only"],"answer":1,"points":10},{"type":"mc","q":"Which linker is used to introduce a contrasting idea?","options":["Furthermore","However","Therefore","Moreover"],"answer":1,"points":10},{"type":"mc","q":"Which phrase best signals the second side of an argument?","options":["For example","On the other hand","In conclusion","First of all"],"answer":1,"points":10},{"type":"mc","q":"What should the introduction of a Task 2 essay do?","options":["Give your personal opinion only","Paraphrase the question and outline the essay","List all examples","Repeat the question word for word"],"answer":1,"points":10,"img":"pencil"},{"type":"mc","q":"Which linker is best for adding extra supporting information?","options":["In contrast","Furthermore","Although","Whereas"],"answer":1,"points":10},{"type":"mc","q":"What is the main purpose of the conclusion?","options":["Introduce a brand-new idea","Summarise the main points and restate the position","Give a long example","Ask the reader a question"],"answer":1,"points":10},{"type":"mc","q":"Choose the grammatically correct sentence.","options":["There is many advantages to studying abroad.","There are many advantages to studying abroad.","There be many advantages to studying abroad.","There has many advantages to studying abroad."],"answer":1,"points":10},{"type":"mc","q":"Choose the correct form: 'One major benefit is that people _____ access to better jobs.'","options":["gains","gain","gaining","to gain"],"answer":1,"points":10},{"type":"mc","q":"Which sentence uses the correct conditional?","options":["If governments invested more, transport would improve.","If governments invest more, transport would improved.","If governments will invest more, transport improve.","If governments invested more, transport will improving."],"answer":0,"points":10},{"type":"mc","q":"Which word is a formal synonym for 'a lot of' suitable for academic writing?","options":["loads of","tons of","numerous","heaps of"],"answer":2,"points":10},{"type":"mc","q":"Which linker shows a result or consequence?","options":["Consequently","Although","Whereas","On the other hand"],"answer":0,"points":10},{"type":"tf","q":"An advantages/disadvantages essay should present both sides before reaching a conclusion.","answer":true,"points":10},{"type":"tf","q":"Writing fewer than 250 words can reduce your Task Achievement score.","answer":true,"points":10,"img":"pencil"},{"type":"tf","q":"'However' and 'Furthermore' mean exactly the same thing.","answer":false,"points":10},{"type":"tf","q":"Each body paragraph should focus on one main idea.","answer":true,"points":10},{"type":"tf","q":"It is good practice to copy the exact words of the question in your introduction instead of paraphrasing.","answer":false,"points":10},{"type":"fitb","q":"The first paragraph of the essay is called the _______.","answer":"introduction","points":10},{"type":"fitb","q":"To contrast two ideas, you can use the linker 'on the other _______'.","answer":"hand","points":10},{"type":"fitb","q":"A good essay needs a clear _______ sentence at the start of each body paragraph.","answer":"topic","points":10},{"type":"fitb","q":"You should write at least 250 _______ in Task 2.","answer":"words","points":10,"img":"pencil"},{"type":"fitb","q":"The linker 'in _______' is used to show the opposite of a previous idea, as in 'in contrast'.","answer":"contrast","points":10},{"type":"match","q":"Match each linker to its function","pairs":[["However","Contrast"],["Furthermore","Addition"],["Therefore","Result"],["For example","Illustration"]],"points":20},{"type":"match","q":"Match each essay part to its main purpose","pairs":[["Introduction","Paraphrase the question"],["Body paragraph","Develop one main idea"],["Conclusion","Summarise the points"]],"points":20}]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 2: Some people think that the advantages of living in a big city outweigh the disadvantages. To what extent do you agree or disagree?\nWrite at least 250 words with an introduction, two body paragraphs (advantages & disadvantages), and a conclusion." }
      },
      {
        id: "1-5", n: 5,
        title: "Speaking Part 1 — Fluency | Comparative and Superlative",
        tag: "Speaking", materials: [],
        quiz: { questions: [{"type":"mc","q":"In IELTS Speaking Part 1, what is the best length for most answers?","options":["One word only","Two to three sentences","A two-minute monologue","A single rehearsed paragraph of 200 words"],"answer":1,"points":10,"img":"speechBubble"},{"type":"mc","q":"Why is fluency rewarded in IELTS Speaking?","options":["It shows you can speak smoothly without too many unnatural pauses","It means you talk as fast as possible","It proves you memorised the answers","It shows you use difficult words"],"answer":0,"points":10},{"type":"mc","q":"Which is the correct comparative form of 'big'?","options":["biger","more big","bigger","biggest"],"answer":2,"points":10},{"type":"mc","q":"Which is the correct superlative of 'good'?","options":["goodest","the best","the better","the most good"],"answer":1,"points":10},{"type":"mc","q":"A good way to extend a Part 1 answer is to:","options":["Repeat the question word for word","Add a reason or example after your main point","Stay completely silent to think","Answer only with 'yes' or 'no'"],"answer":1,"points":10,"img":"speechBubble"},{"type":"mc","q":"Which sentence is grammatically correct?","options":["My city is more big than yours.","My city is bigger than yours.","My city is more bigger than yours.","My city is the bigger than yours."],"answer":1,"points":10},{"type":"mc","q":"What is the comparative form of 'bad'?","options":["badder","worse","worst","more bad"],"answer":1,"points":10},{"type":"mc","q":"Which superlative is correct for 'far'?","options":["the farrest","the most far","the furthest","the farer"],"answer":2,"points":10},{"type":"mc","q":"Some 'filler' phrases like 'Well, let me think...' are useful in Part 1 because they:","options":["Waste the examiner's time","Help you sound natural while you organise your thoughts","Lower your score automatically","Should never be used"],"answer":1,"points":10,"img":"speechBubble"},{"type":"mc","q":"Which sentence uses the superlative correctly?","options":["This is the more interesting hobby I have.","This is the most interesting hobby I have.","This is most interesting hobby I have.","This is the interestingest hobby I have."],"answer":1,"points":10},{"type":"mc","q":"For a two-syllable adjective ending in '-y' like 'happy', the comparative is:","options":["more happy","happier","happyer","happiest"],"answer":1,"points":10},{"type":"mc","q":"If you don't understand a Part 1 question, the best strategy is to:","options":["Stay silent","Politely ask the examiner to repeat or rephrase it","Answer a different question","End the test"],"answer":1,"points":10},{"type":"mc","q":"Which word correctly completes: 'Summer is _____ than winter here.'","options":["hot","hotter","hottest","more hot"],"answer":1,"points":10},{"type":"tf","q":"In IELTS Speaking Part 1, you should give very long, essay-length answers to every question.","answer":false,"points":10},{"type":"tf","q":"Adding reasons and examples helps you speak more fluently and develop your answers.","answer":true,"points":10,"img":"speechBubble"},{"type":"tf","q":"The superlative of 'good' is 'goodest'.","answer":false,"points":10},{"type":"tf","q":"Long adjectives such as 'beautiful' usually form the comparative with 'more' (more beautiful), not '-er'.","answer":true,"points":10},{"type":"tf","q":"Speaking extremely fast with no pauses always gives you the highest fluency score.","answer":false,"points":10},{"type":"fitb","q":"Complete the comparative: 'Tokyo is _______ than my hometown.' (big)","answer":"bigger","points":10},{"type":"fitb","q":"Complete the superlative: 'It was _______ day of my life.' (use 'the' + happy)","answer":"the happiest","points":10},{"type":"fitb","q":"The irregular comparative of 'bad' is _______.","answer":"worse","points":10},{"type":"fitb","q":"To avoid awkward silence while thinking, a useful filler is: 'Well, _______ me think...'","answer":"let","points":10,"img":"speechBubble"},{"type":"fitb","q":"Complete with a superlative: 'Mount Everest is _______ mountain in the world.' (use 'the' + high)","answer":"the highest","points":10},{"type":"match","q":"Match each adjective to its correct comparative form","pairs":[["good","better"],["bad","worse"],["far","further"],["happy","happier"]],"points":20},{"type":"match","q":"Match each Part 1 strategy to its purpose","pairs":[["Give a reason","Extends and develops your answer"],["Use a filler phrase","Buys natural thinking time"],["Ask to repeat","Clarifies a question you missed"]],"points":20,"img":"speechBubble"}]},
        assignment: { type: "speaking", prompt: "Record yourself (2–3 min) answering:\n1. Describe your hometown. Is it bigger or smaller than the capital?\n2. What is the most interesting place you have ever visited? Why was it better than other places?\n3. Compare studying alone vs studying in a group.\n\nPaste a recording link or write your answers (min. 150 words)." }
      },
      {
        id: "mock-1", n: null,
        title: "MOCK TEST 1",
        tag: "Mock", materials: [],
        quiz: { questions: [{"type":"mc","q":"In the IELTS Listening test, how many sections are there in total?","options":["2","3","4","5"],"answer":2,"points":10,"img":"headphones"},{"type":"mc","q":"You will hear: 'The library opens at half past nine.' What time does it open?","options":["9:15","9:30","9:45","10:30"],"answer":1,"points":10,"img":"clock"},{"type":"match","q":"Match each speaker to the place they are describing","pairs":[["A modern building with many books","Library"],["A place to catch flights","Airport"],["A room with beds for patients","Hospital"]],"points":20,"img":"airport"},{"type":"mc","q":"In a matching task you hear: 'Gate B7 is now boarding.' Which word signals the location?","options":["now","boarding","Gate","is"],"answer":2,"points":10,"img":"departureBoard"},{"type":"tf","q":"In IELTS Listening, you hear the recording twice.","answer":false,"points":10,"img":"headphones"},{"type":"mc","q":"For an IELTS Reading 'True/False/Not Given' question, you choose 'Not Given' when the statement is:","options":["Clearly stated as correct","Contradicted by the text","Neither confirmed nor contradicted by the text","A grammatical error"],"answer":2,"points":10,"img":"book"},{"type":"tf","q":"In Reading, 'False' means the statement contradicts the information in the passage.","answer":true,"points":10},{"type":"tf","q":"For short-answer questions in Reading, you should usually write a full sentence with at least ten words.","answer":false,"points":10},{"type":"mc","q":"A Reading short-answer instruction says 'NO MORE THAN TWO WORDS'. Which answer is acceptable?","options":["The very large city centre","city centre","A busy city centre area","in the city centre area today"],"answer":1,"points":10,"img":"book"},{"type":"fitb","q":"The definite article used before a specific, already-known noun is '_______'.","answer":"the","points":10},{"type":"fitb","q":"Use the indefinite article '_______' before a singular word starting with a consonant sound, e.g. '___ book'.","answer":"a","points":10,"img":"book"},{"type":"mc","q":"Which sentence uses articles correctly?","options":["I saw a elephant at zoo.","I saw an elephant at the zoo.","I saw an elephant at a zoo yesterday once.","I saw the elephant at an zoo."],"answer":1,"points":10},{"type":"mc","q":"In Writing Task 1, a line graph is best used to show:","options":["Parts of a whole at one moment","Changes or trends over time","A single fixed value","Directions on a map"],"answer":1,"points":10,"img":"lineGraph"},{"type":"fitb","q":"Past Simple of 'rise' is '_______' (e.g. Sales ___ sharply in 2010).","answer":"rose","points":10,"img":"lineGraph"},{"type":"mc","q":"Choose the correct Past Continuous sentence for describing a trend.","options":["Sales was rising steadily.","Sales were rising steadily.","Sales is rising steadily.","Sales rising steadily were."],"answer":1,"points":10,"img":"lineGraph"},{"type":"tf","q":"In Writing Task 1, the Past Simple is appropriate when describing data from a completed past year such as 2005.","answer":true,"points":10},{"type":"match","q":"Match each verb to its Past Simple form","pairs":[["fall","fell"],["increase","increased"],["grow","grew"]],"points":20,"img":"lineGraph"},{"type":"mc","q":"Which phrase best describes a small downward movement on a line graph?","options":["soared dramatically","dipped slightly","plummeted sharply","remained stable"],"answer":1,"points":10,"img":"lineGraph"},{"type":"mc","q":"An 'advantages and disadvantages' essay in Writing Task 2 should mainly:","options":["Tell a personal story","Discuss the benefits and drawbacks of a topic","Describe a graph in detail","List vocabulary words only"],"answer":1,"points":10,"img":"pencil"},{"type":"fitb","q":"A common linking word to introduce a drawback is 'One _______ is that...' (a negative point).","answer":"disadvantage","points":10},{"type":"tf","q":"A Writing Task 2 essay should have a clear introduction, body paragraphs, and a conclusion.","answer":true,"points":10,"img":"pencil"},{"type":"mc","q":"In Speaking Part 1 you are asked to compare two cities. Which sentence is correct?","options":["My city is more big than yours.","My city is bigger than yours.","My city is the bigger than yours.","My city is biggest than yours."],"answer":1,"points":10,"img":"speechBubble"},{"type":"mc","q":"Choose the correct superlative form.","options":["This is the most fast train.","This is the fastest train.","This is the more fast train.","This is fastest train."],"answer":1,"points":10},{"type":"fitb","q":"The comparative of the adjective 'good' is '_______'.","answer":"better","points":10},{"type":"match","q":"Match each adjective to its superlative form","pairs":[["happy","happiest"],["bad","worst"],["expensive","most expensive"]],"points":20,"img":"speechBubble"}]},
        assignment: { type: "essay", prompt: "MOCK ESSAY — Task 2: Some people believe that technology is making people less social. Others argue it helps them connect better. Discuss both views and give your own opinion. Write at least 250 words." }
      },
    ]
  },

  // ──────────────────────────────────────────────
  // MODULE 2: LISTENING ADVANCED & WRITING
  // ──────────────────────────────────────────────
  {
    id: 2, title: "MODULE 2: LISTENING ADVANCED & WRITING", color: "#0a0a0a", bg: "#fafafa",
    lessons: [
      {
        id: "2-1", n: 6,
        title: "Listening — Maps & Plans Labelling | Present Perfect vs Past Simple",
        tag: "Listening", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In Map Labelling tasks, labels must:", options: ["Be inferred","Come directly from the audio","Be guessed from context","Be written in capitals only"], answer: 1, points: 10 },
          { type: "mc", q: "Which sentence uses Present Perfect correctly?", options: ["I have went to Paris.","I went to Paris last year.","I have never been to Paris.","I been to Paris."], answer: 2, points: 10 },
          { type: "tf", q: "Present Perfect is used with specific past time expressions like 'yesterday'.", answer: false, points: 10 },
          { type: "fitb", q: "Map labelling tasks require you to follow directions and label a _______ or building plan.", answer: "map", points: 10 },
        ]},
        assignment: { type: "writing", prompt: "Write 6 sentences using Present Perfect and 6 using Past Simple. Explain the difference between these two tenses in your own words (3–4 sentences). Example topic: your learning journey." }
      },
      {
        id: "2-2", n: 7,
        title: "Reading — Matching Headings, Locating Information, Summary Completion | Passive Voice",
        tag: "Reading", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In 'Matching Headings', you match headings to:", options: ["Individual sentences","Whole paragraphs","Keywords","Titles"], answer: 1, points: 10 },
          { type: "mc", q: "Which sentence is in the Passive Voice?", options: ["Scientists discovered penicillin.","Penicillin was discovered by scientists.","Scientists have discovered penicillin.","Scientists are discovering penicillin."], answer: 1, points: 10 },
          { type: "tf", q: "In Summary Completion, answers must come from the passage.", answer: true, points: 10 },
          { type: "fitb", q: "Passive voice is formed with 'be' + past _______.", answer: "participle", points: 10 },
        ]},
        assignment: { type: "writing", prompt: "Rewrite these 6 sentences in the Passive Voice:\n1. The government introduced new tax laws.\n2. Researchers conducted three experiments.\n3. Engineers designed the new bridge.\n4. The company launched its product in 2022.\n5. Teachers assessed all students fairly.\n6. Scientists are studying climate change globally." }
      },
      {
        id: "2-3", n: 8,
        title: "Writing Task 1 — Bar Chart & Pie Chart | Grammar Review",
        tag: "Writing", materials: [], guideUrl: "/writing-guide.html",
        quiz: { questions: [{"type":"mc","q":"In IELTS Writing Task 1, when describing a bar chart or pie chart, you should:","options":["Give your personal opinion about the data","Only describe data objectively without any opinion","Suggest solutions to the problems shown","Predict what will happen in the future"],"answer":1,"points":10,"img":"barChart"},{"type":"mc","q":"A good overview for a Task 1 chart should:","options":["List every single number in the chart","Summarise the main trends or most striking features","Be the last sentence of the conclusion only","Repeat the question word for word"],"answer":1,"points":10,"img":"pieChart"},{"type":"mc","q":"\"Asia _______ 45% of all global air passengers in 2023.\" Choose the best phrase to complete this sentence.","options":["accounted for","accounted to","was accounted","accounting of"],"answer":0,"points":10,"img":"worldMap"},{"type":"mc","q":"If Airline A carried 4 million passengers and Airline B carried 2 million, which sentence is correct?","options":["Airline A carried twice as many passengers as Airline B","Airline B carried twice as many passengers as Airline A","Airline A carried half as many passengers as Airline B","Airline A carried two times fewer passengers than Airline B"],"answer":0,"points":10,"img":"plane"},{"type":"mc","q":"Which word best describes a slice making up more than 50% of a pie chart?","options":["minority","fraction","majority","remainder"],"answer":2,"points":10,"img":"pieChart"},{"type":"mc","q":"\"The number of flights at Heathrow rose _______ 300 to 450 between 2010 and 2020.\" Choose the correct prepositions.","options":["from ... to","by ... from","at ... by","of ... to"],"answer":0,"points":10,"img":"airport"},{"type":"mc","q":"Which sentence uses a percentage correctly to compare proportions?","options":["Business travel made up a quarter, while leisure travel accounted for almost half.","Business travel made the quarter, while leisure travel accounted half.","Business travel was a quarter percent of leisure travel half.","Business travel quarter and leisure travel half accounted."],"answer":0,"points":10,"img":"boardingPass"},{"type":"mc","q":"To describe the smallest segment of a pie chart of reasons for flying, you could write:","options":["The largest proportion flew for business.","Visiting family made up the smallest share, at just 5%.","The majority flew for tourism above all else.","Tourism accounted for the second largest slice only."],"answer":1,"points":10,"img":"pieChart"},{"type":"mc","q":"Which is the best synonym for \"rose sharply\" when describing a bar's increase?","options":["fell gradually","increased significantly","remained stable","fluctuated slightly"],"answer":1,"points":10,"img":"barChart"},{"type":"mc","q":"In the sentence \"Each of the airports _______ a different number of flights,\" which verb form is grammatically correct?","options":["handle","handles","are handling","have handled"],"answer":1,"points":10,"img":"departureBoard"},{"type":"mc","q":"Which sentence correctly uses an approximation for chart data?","options":["Exactly around 60% of passengers were tourists.","Roughly two thirds of passengers were tourists.","Approximately exactly 60% of passengers.","Around precisely two thirds were tourists."],"answer":1,"points":10,"img":"luggage"},{"type":"mc","q":"Which comparative sentence is grammatically correct?","options":["Dubai handled more flights than any other airport.","Dubai handled more flights then any other airport.","Dubai handled the more flights than other airports.","Dubai handled flights more than any other airport did it."],"answer":0,"points":10,"img":"airport"},{"type":"mc","q":"A pie chart is most appropriate for showing:","options":["Changes in passenger numbers over many years","How a total is divided into parts at one point in time","The exact speed of different aircraft","A timeline of airline mergers"],"answer":1,"points":10,"img":"pieChart"},{"type":"tf","q":"In IELTS Writing Task 1, you should include your own opinion about whether the trends are good or bad.","answer":false,"points":10,"img":"pencil"},{"type":"tf","q":"The phrase \"accounted for\" can be used to express what proportion or percentage a category represents.","answer":true,"points":10,"img":"pieChart"},{"type":"tf","q":"A bar chart is generally better than a pie chart for comparing values across several different categories.","answer":true,"points":10,"img":"barChart"},{"type":"tf","q":"If 50% chose business and 25% chose leisure, it is correct to say twice as many people chose business as leisure.","answer":true,"points":10,"img":"plane"},{"type":"tf","q":"A Task 1 response should always finish with a paragraph recommending what the airline should do next.","answer":false,"points":10,"img":"clock"},{"type":"fitb","q":"A summary sentence highlighting the main features of a chart is called the _______.","answer":"overview","points":10,"img":"barChart"},{"type":"fitb","q":"\"Tourism _______ for the largest proportion of reasons for flying.\" Fill in the verb (past tense).","answer":"accounted","points":10,"img":"pieChart"},{"type":"fitb","q":"A pie chart slice equal to 50% can be described as exactly _______ of the total.","answer":"half","points":10,"img":"pieChart"},{"type":"fitb","q":"\"The number of passengers _______ steadily from 2015 to 2020.\" Fill in a verb meaning went up (past tense).","answer":"increased","points":10,"img":"lineGraph"},{"type":"fitb","q":"When a category represents the greatest share of a pie chart, we call it the _______ (opposite of minority).","answer":"majority","points":10,"img":"pieChart"},{"type":"match","q":"Match each percentage to the fraction commonly used to describe it","pairs":[["25%","a quarter"],["50%","a half"],["75%","three quarters"],["10%","a tenth"]],"points":20,"img":"pieChart"},{"type":"match","q":"Match each chart-description phrase to its meaning","pairs":[["accounted for","made up a proportion of"],["the majority","more than half"],["twice as many as","double the amount of"]],"points":20,"img":"barChart"}]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 1: The pie chart shows the distribution of household spending in Kazakhstan in 2023: Food 35%, Housing 25%, Transport 15%, Education 12%, Entertainment 8%, Other 5%.\nWrite a 150-word report summarising the main features and making comparisons." }
      },
      {
        id: "mock-2", n: null,
        title: "MOCK TEST 2",
        tag: "Mock", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which correctly uses Present Perfect?", options: ["She has went home.","She went home already.","She has already gone home.","She is gone home."], answer: 2, points: 10 },
          { type: "mc", q: "Matching Headings tasks require you to match headings to:", options: ["Sentences","Words","Paragraphs","Authors"], answer: 2, points: 10 },
          { type: "tf", q: "Passive voice is common in IELTS academic writing.", answer: true, points: 10 },
          { type: "fitb", q: "In Map Labelling, answers must come from the _______ recording.", answer: "audio", points: 10 },
          { type: "match", q: "Match the listening section to its typical task type", pairs: [["Section 1","Everyday social conversation"],["Section 2","A talk or speech"],["Section 3","Academic discussion"],["Section 4","University lecture"]], points: 20 },
          { type: "mc", q: "Which sentence best describes the largest pie segment?", options: ["It was quite small","Food accounted for the largest share at 35%","Food was normal","The smallest was food"], answer: 1, points: 10 },
        ]},
        assignment: { type: "essay", prompt: "MOCK TASK 1: The bar chart shows the number of tourists visiting five cities (London, Paris, Dubai, Tokyo, Almaty) in 2023. London: 20M, Paris: 18M, Dubai: 15M, Tokyo: 12M, Almaty: 3M.\nSummarise the main features and make comparisons. Write at least 150 words." }
      },
    ]
  },

  // ──────────────────────────────────────────────
  // MODULE 3: WRITING TASKS & CONDITIONALS
  // ──────────────────────────────────────────────
  {
    id: 3, title: "MODULE 3: WRITING TASKS & CONDITIONALS", color: "#0a0a0a", bg: "#fafafa",
    lessons: [
      {
        id: "3-1", n: 9,
        title: "Writing Task 2 — Cause/Problem Solution Essay | Cohesive Devices",
        tag: "Writing", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In a Problem-Solution essay, the typical structure is:", options: ["Problem only","Solution only","Problem → Cause → Solution → Conclusion","Introduction → Opinion → Example"], answer: 2, points: 10 },
          { type: "mc", q: "Which is a cohesive device that introduces a result?", options: ["Although","However","Therefore","Despite"], answer: 2, points: 10 },
          { type: "tf", q: "Cohesive devices help ideas flow logically from one sentence to the next.", answer: true, points: 10 },
          { type: "fitb", q: "'Furthermore' and 'Moreover' are used to _______ a point.", answer: "add", points: 10 },
        ]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 2: In many cities, traffic congestion is a serious problem. What are the causes of this problem and what measures could be taken to solve it?\nWrite at least 250 words. Use at least 6 different cohesive devices." }
      },
      {
        id: "3-2", n: 10,
        title: "Speaking Part 2 — Long Turn | Past Perfect",
        tag: "Speaking", materials: [],
        quiz: { questions: [
          { type: "mc", q: "How long is the Speaking Part 2 long turn?", options: ["30 seconds","1–2 minutes","5 minutes","10 minutes"], answer: 1, points: 10 },
          { type: "mc", q: "Which sentence uses Past Perfect correctly?", options: ["She had finished dinner before he arrived.","She finished dinner before he was arrived.","She had finish dinner before he arrived.","She has finished dinner before he arrived."], answer: 0, points: 10 },
          { type: "tf", q: "You get 1 minute to prepare your notes in Part 2.", answer: true, points: 10 },
          { type: "fitb", q: "Past Perfect = had + past _______.", answer: "participle", points: 10 },
        ]},
        assignment: { type: "speaking", prompt: "Prepare and record a 1–2 minute Part 2 talk on the following cue card:\n\n'Describe a memorable journey you have taken.'\nYou should say:\n- Where you went\n- When and why you went\n- What happened during the journey\n- And explain why it was memorable\n\nUse Past Perfect at least twice in your answer. Paste a link or write your answer." }
      },
      {
        id: "3-3", n: 11,
        title: "Listening — Table/Form/Note Completion | Prepositions",
        tag: "Listening", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In Form Completion tasks, how should you write proper nouns?", options: ["Lowercase only","Exactly as you hear them","In block capitals always","Abbreviated"], answer: 1, points: 10 },
          { type: "mc", q: "Choose the correct preposition: 'She arrived _____ Monday morning.'", options: ["in","at","on","by"], answer: 2, points: 10 },
          { type: "tf", q: "Spelling errors in Listening answers cost marks.", answer: true, points: 10 },
          { type: "match", q: "Match the preposition to its use", pairs: [["in","months and years"],["on","days and dates"],["at","specific times"]], points: 20 },
        ]},
        assignment: { type: "writing", prompt: "Complete these sentences with the correct preposition (in/on/at/by/for/since):\n1. I have been studying IELTS _______ six months.\n2. The exam starts _______ 9:00 AM.\n3. She was born _______ March.\n4. The results will be ready _______ Monday.\n5. He has lived here _______ 2020.\nThen write 5 more original sentences using prepositions of time correctly." }
      },
      {
        id: "mock-3", n: null,
        title: "MOCK TEST 3",
        tag: "Mock", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which cohesive device shows contrast?", options: ["Furthermore","Therefore","Nevertheless","In addition"], answer: 2, points: 10 },
          { type: "mc", q: "Speaking Part 2 cue card preparation time is:", options: ["30 seconds","1 minute","2 minutes","No preparation allowed"], answer: 1, points: 10 },
          { type: "tf", q: "Past Perfect describes an action completed before another past action.", answer: true, points: 10 },
          { type: "fitb", q: "In Form Completion, you must spell answers _______ as heard.", answer: "correctly", points: 10 },
          { type: "mc", q: "Which preposition is correct: 'I'll meet you _____ the café.'", options: ["in","at","on","by"], answer: 1, points: 10 },
          { type: "fitb", q: "A Problem-Solution essay must include both the _______ and a proposed fix.", answer: "problem", points: 10 },
          { type: "match", q: "Match the essay type to its structure", pairs: [["Opinion essay","State view + 2 body paragraphs"],["Problem-Solution","Problem + Cause + Solution"],["Advantages/Disadvantages","Both sides + optional opinion"],["Discussion","Both views + your stance"]], points: 20 },
        ]},
        assignment: { type: "essay", prompt: "MOCK TASK 2: Many young people today are choosing to live alone rather than with their families. Discuss the advantages and disadvantages of this trend. Write at least 250 words." }
      },
    ]
  },

  // ──────────────────────────────────────────────
  // MODULE 4: READING SKILLS & CONDITIONALS
  // ──────────────────────────────────────────────
  {
    id: 4, title: "MODULE 4: READING SKILLS & CONDITIONALS", color: "#0a0a0a", bg: "#fafafa",
    lessons: [
      {
        id: "4-1", n: 12,
        title: "Reading — Matching Information, Choosing Title, Sentence Completion | Grammar Review",
        tag: "Reading", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In 'Matching Information', you match specific information to:", options: ["Headings","Paragraphs","Writers","Dates"], answer: 1, points: 10 },
          { type: "mc", q: "What is the best strategy for 'Choosing the Title'?", options: ["Pick the title with the most keywords","Choose the title that covers the whole passage","Pick the longest title","Choose the first title"], answer: 1, points: 10 },
          { type: "tf", q: "Sentence Completion answers must fit grammatically in the gap.", answer: true, points: 10 },
          { type: "fitb", q: "In Choosing the Title, you must find the title that reflects the _______ theme.", answer: "main", points: 10 },
        ]},
        assignment: { type: "writing", prompt: "Read any two-paragraph English text (news, Wikipedia). Write:\n1. A suitable title for the whole text\n2. One sentence summarising each paragraph\n3. Three Sentence Completion questions (with answers) based on the text" }
      },
      {
        id: "4-2", n: 13,
        title: "Writing Task 1 — Tables | Zero and 1st Conditionals",
        tag: "Writing", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Zero Conditional is used for:", options: ["Impossible situations","Scientific facts and general truths","Future plans","Past habits"], answer: 1, points: 10 },
          { type: "mc", q: "Which is a 1st Conditional sentence?", options: ["If I were you, I would study.","If it rains, I will stay home.","If he had studied, he would have passed.","If water reaches 100°C, it boils."], answer: 1, points: 10 },
          { type: "tf", q: "In a table Task 1, you should describe every single number.", answer: false, points: 10 },
          { type: "fitb", q: "In Zero Conditional: If + present simple, + present _______.", answer: "simple", points: 10 },
        ]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 1: The table shows the number of students enrolled in four faculties at a university in 2020 and 2023.\nEngineering: 1,200 → 1,450 | Business: 2,000 → 1,800 | Arts: 900 → 1,100 | Science: 1,500 → 1,750\nSummarise the main features and make comparisons. Write at least 150 words.\nAlso write 4 Zero Conditional and 4 First Conditional sentences on any IELTS topic." }
      },
      {
        id: "4-3", n: 14,
        title: "Writing Task 2 — Discussion Essay | 2nd and 3rd Conditionals",
        tag: "Writing", materials: [],
        quiz: { questions: [
          { type: "mc", q: "A Discussion Essay asks you to:", options: ["Give only your opinion","Discuss both sides and give your view","Describe a problem","Explain a process"], answer: 1, points: 10 },
          { type: "mc", q: "Which is a correct 2nd Conditional?", options: ["If I study hard, I will pass.","If I studied harder, I would pass.","If I had studied, I would have passed.","If I study, I passed."], answer: 1, points: 10 },
          { type: "tf", q: "3rd Conditional refers to an unreal situation in the past.", answer: true, points: 10 },
          { type: "fitb", q: "2nd Conditional = If + past simple, + would + _______ infinitive.", answer: "bare", points: 10 },
        ]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 2: Some people believe that social media has had a positive impact on society, while others think the negative effects outweigh the benefits. Discuss both views and give your own opinion.\nWrite at least 250 words. Include at least one 2nd or 3rd Conditional sentence in your essay." }
      },
      {
        id: "mock-4", n: null,
        title: "MOCK TEST 4",
        tag: "Mock", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which conditional describes an unreal present situation?", options: ["Zero","First","Second","Third"], answer: 2, points: 10 },
          { type: "tf", q: "In Matching Information tasks, you must always read every paragraph.", answer: true, points: 10 },
          { type: "fitb", q: "In Choosing the Title, choose the title that covers the _______ of the text.", answer: "whole", points: 10 },
          { type: "mc", q: "Which sentence is a 3rd Conditional?", options: ["If I study, I will pass.","If I studied, I would pass.","If I had studied, I would have passed.","If I study, I pass."], answer: 2, points: 10 },
          { type: "match", q: "Match the conditional to its meaning", pairs: [["Zero","General truths"],["First","Real future"],["Second","Unreal present"],["Third","Unreal past"]], points: 20 },
          { type: "mc", q: "In a Table Task 1, the most important information to describe is:", options: ["Every number","The most significant trends and differences","Your opinion","Future predictions"], answer: 1, points: 10 },
        ]},
        assignment: { type: "essay", prompt: "MOCK TASK 2: Some people believe that governments should invest more money in public transport, while others think that money is better spent on roads for private vehicles. Discuss both views and give your opinion. Write at least 250 words." }
      },
    ]
  },

  // ──────────────────────────────────────────────
  // MODULE 5: ADVANCED SKILLS & FINAL PREP
  // ──────────────────────────────────────────────
  {
    id: 5, title: "MODULE 5: ADVANCED SKILLS & FINAL PREP", color: "#0a0a0a", bg: "#fafafa",
    lessons: [
      {
        id: "5-1", n: 15,
        title: "Speaking Part 2 & 3 | Other Expressions in Conditionals",
        tag: "Speaking", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which expression can replace 'if' in a conditional?", options: ["Because","Although","Unless","Despite"], answer: 2, points: 10 },
          { type: "mc", q: "Speaking Part 3 involves:", options: ["A prepared monologue","A short personal answer","Abstract discussion with the examiner","Describing a picture"], answer: 2, points: 10 },
          { type: "tf", q: "'Unless' means 'if not'.", answer: true, points: 10 },
          { type: "fitb", q: "'Provided that', 'as long as', and 'supposing' are all alternatives to _______.", answer: "if", points: 10 },
        ]},
        assignment: { type: "speaking", prompt: "Record yourself answering these Part 3 questions (2–3 minutes total):\n1. How do you think technology will change education in the future?\n2. What would happen if schools did not teach languages?\n3. Supposing you could redesign the education system — what changes would you make?\n\nUse at least 3 conditional expressions (unless, provided that, as long as, supposing). Paste a link or write your response." }
      },
      {
        id: "5-2", n: 16,
        title: "Listening — Flow Chart & Diagram Labelling | Grammar Review",
        tag: "Listening", materials: [],
        quiz: { questions: [
          { type: "mc", q: "In Flow Chart Completion, answers typically describe:", options: ["Opinions","Steps in a process","Maps","Prices"], answer: 1, points: 10 },
          { type: "tf", q: "Diagram Labelling requires you to identify parts of an object from the audio.", answer: true, points: 10 },
          { type: "fitb", q: "In Flow Chart tasks, answers usually follow a _______ order.", answer: "sequential", points: 10 },
          { type: "mc", q: "Which grammar structure is often used to describe a process?", options: ["Present Perfect","Passive Voice","Future Continuous","Past Perfect"], answer: 1, points: 10 },
        ]},
        assignment: { type: "writing", prompt: "Describe a simple process you know well (e.g. making tea, recycling paper, filtering water) in 8–10 steps using Passive Voice and sequencing words (First, Then, After that, Finally)." }
      },
      {
        id: "5-3", n: 17,
        title: "Reading — Diagram Completion | Future Perfect",
        tag: "Reading", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which sentence uses Future Perfect correctly?", options: ["By 2030, the population will reach 10 billion.","By 2030, the population will have reached 10 billion.","By 2030, the population reaches 10 billion.","By 2030, the population would reach 10 billion."], answer: 1, points: 10 },
          { type: "mc", q: "In Diagram Completion, labels usually require:", options: ["Long sentences","Single words or short phrases","Paragraphs","Numbers only"], answer: 1, points: 10 },
          { type: "tf", q: "Future Perfect is formed with 'will + have + past participle'.", answer: true, points: 10 },
          { type: "fitb", q: "Future Perfect expresses an action completed _______ a future time.", answer: "before", points: 10 },
        ]},
        assignment: { type: "writing", prompt: "Write 6 Future Perfect sentences about what you will have achieved by the time you take your IELTS exam. Example: 'By test day, I will have practised writing for 60 hours.'\nThen find any scientific diagram online and write 5 labels for its parts." }
      },
      {
        id: "5-4", n: 18,
        title: "Writing Task 1 — Process Diagrams | Direct and Indirect Speech",
        tag: "Writing", materials: [],
        quiz: { questions: [
          { type: "mc", q: "When describing a process diagram, you should:", options: ["Give your opinion","Describe each stage in order","Focus only on the beginning","Compare two processes"], answer: 1, points: 10 },
          { type: "mc", q: "Which is correct Indirect Speech?", options: ["She said 'I am tired.'","She said she was tired.","She said she is tired.","She told 'I am tired.'"], answer: 1, points: 10 },
          { type: "tf", q: "In Direct Speech, the exact words are written inside quotation marks.", answer: true, points: 10 },
          { type: "fitb", q: "In Indirect Speech, the present simple usually shifts to past _______.", answer: "simple", points: 10 },
        ]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 1: The diagram below shows how paper is recycled.\nStages: Collection → Sorting → Pulping → Cleaning → Drying → Rolling → New paper products.\nDescribe the process using Passive Voice. Write at least 150 words.\nAlso rewrite 5 direct speech sentences as indirect speech." }
      },
      {
        id: "5-5", n: 19,
        title: "Writing Task 2 — Double Question Essay | Commas",
        tag: "Writing", materials: [],
        quiz: { questions: [
          { type: "mc", q: "A Double Question Task 2 essay requires you to:", options: ["Answer only one question","Answer both questions separately","Give a general overview","Describe a diagram"], answer: 1, points: 10 },
          { type: "mc", q: "When is a comma NOT needed?", options: ["After an introductory clause","Between two short independent clauses without a conjunction","Before 'but' in a compound sentence","In a list of three items"], answer: 1, points: 10 },
          { type: "tf", q: "Each question in a Double Question essay should have its own paragraph.", answer: true, points: 10 },
          { type: "fitb", q: "Use a comma after introductory words like 'However,' '_______,' and 'Therefore,'.", answer: "Furthermore", points: 10 },
        ]},
        assignment: { type: "essay", prompt: "IELTS Writing Task 2: Why do some people choose to learn a new language as an adult? What difficulties might they face?\nAnswer both questions clearly in separate body paragraphs. Write at least 250 words. Pay careful attention to comma usage throughout." }
      },
      {
        id: "5-6", n: 20,
        title: "Speaking Part 3 — Abstract Topics | Grammar Review",
        tag: "Speaking", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Speaking Part 3 tests your ability to:", options: ["Memorise answers","Discuss abstract ideas fluently","Describe pictures","Read aloud"], answer: 1, points: 10 },
          { type: "tf", q: "Speculating and giving opinions is important in Part 3.", answer: true, points: 10 },
          { type: "fitb", q: "Phrases like 'It seems to me that' and 'I would argue that' show your _______ clearly.", answer: "opinion", points: 10 },
          { type: "mc", q: "Which phrase is best for expressing uncertainty?", options: ["I am absolutely sure that","I have no idea","I suppose it could be argued that","I refuse to answer"], answer: 2, points: 10 },
        ]},
        assignment: { type: "speaking", prompt: "Record yourself answering these Part 3 questions (3–4 minutes):\n1. Do you think governments should make learning a foreign language compulsory at school?\n2. How has globalisation changed the importance of learning English?\n3. What do you think the world will look like linguistically in 50 years?\n\nAim for Band 6–7 language: range of tenses, conditionals, cohesive devices. Paste link or write response." }
      },
      {
        id: "mock-5", n: null,
        title: "MOCK TEST 5 — FULL REVIEW",
        tag: "Mock", materials: [],
        quiz: { questions: [
          { type: "mc", q: "Which sentence is grammatically correct?", options: ["She said she is happy.","She said she was happy.","She told she was happy.","She says she were happy."], answer: 1, points: 10 },
          { type: "mc", q: "Future Perfect is used to describe:", options: ["An action happening now","An action completed before a future point","A past habit","An ongoing action"], answer: 1, points: 10 },
          { type: "tf", q: "In a Double Question essay, you must address both questions.", answer: true, points: 10 },
          { type: "mc", q: "Which task type describes a step-by-step process?", options: ["Bar Chart","Pie Chart","Process Diagram","Line Graph"], answer: 2, points: 10 },
          { type: "match", q: "Match the listening task to its description", pairs: [["Flow Chart","Steps in a process"],["Diagram Labelling","Parts of an object"],["Map Labelling","Directions and locations"],["Form Completion","Personal or factual data"]], points: 20 },
          { type: "fitb", q: "'Unless' = 'if _______'.", answer: "not", points: 10 },
          { type: "mc", q: "In Speaking Part 3, the examiner asks questions that are:", options: ["Personal and simple","Abstract and topic-based","About your family","Read from a cue card"], answer: 1, points: 10 },
          { type: "tf", q: "Comma usage can affect your Writing score in IELTS.", answer: true, points: 10 },
          { type: "fitb", q: "In Process Diagram Task 1, stages are usually described using _______ voice.", answer: "passive", points: 10 },
          { type: "mc", q: "Which phrase would you use to speculate in Speaking Part 3?", options: ["I definitely know that","I would imagine that","I have no clue","That is wrong"], answer: 1, points: 10 },
        ]},
        assignment: { type: "essay", prompt: "FINAL MOCK TASK 2: As technology develops, many traditional skills are being lost. Some people think it is important to preserve these skills, while others believe we should focus on modern skills instead. Discuss both views and give your own opinion.\nWrite at least 250 words. This is your final practice — aim for Band 6.0+." }
      },
    ]
  },
];
// ══════════════════════════════════════════
// QUIZ PAGE
// ══════════════════════════════════════════
// ─── LESSON STEPS: video, presentation, test, assignment ───
const VIDEO_POINTS = 5; // per correct in-video question
const SLIDES_POINTS = 5;
const WORDS_POINTS = 15;
// Courses that students cannot open: only the IELTS course is open to them (the teacher sees everything).
const STUDENT_LOCKED_COURSES = ["real-english", "masterclass"];
const isMock = (lesson) => lesson.tag === "Mock" || lesson.tag === "Final";
// Lesson number as students see it: position in the course, mock tests included (1..25).
// `lesson.n` stays the topic number (1..20) that the workbook, words and decks are keyed by.
const LESSON_NO = Object.fromEntries(INITIAL_MODULES.flatMap(m => m.lessons).map((l, i) => [l.id, i + 1]));
const lessonNo = (l) => (l && (LESSON_NO[l.id] || l.n)) || "";
const hasDeck = (lesson) => /^\d+-\d+$/.test(lesson.id);
const cleanTitle = (s) => (s || "").replace(/\s*[—–]\s*/g, ": ");
// These lessons were rewritten in code, so the code replaces the copy saved in Firestore. Uploaded materials stay.
const CODE_LESSONS = ["1-1"];
const withCodeLessons = (mods) => mods.map(m => ({ ...m, lessons: m.lessons.map(l => {
  const fresh = CODE_LESSONS.includes(l.id) && INITIAL_MODULES.flatMap(x => x.lessons).find(x => x.id === l.id);
  return fresh ? { ...fresh, materials: l.materials } : l;
}) }));
// Three questions spread across the lesson's bank pause the video; the rest make up the test.
function videoQuestions(lesson) {
  if (isMock(lesson)) return [];
  const cand = lesson.quiz.questions.filter(q => q.type === "mc" || q.type === "tf");
  if (!cand.length) return [];
  return [...new Set([0,1,2].map(k => cand[Math.floor(cand.length * (k + 0.5) / 3)]))];
}
function testQuestions(lesson) {
  const inVideo = videoQuestions(lesson);
  return lesson.quiz.questions.filter(q => !inVideo.includes(q));
}
const normAnswer = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
function isCorrect(q, a) {
  if (q.type === "fitb") return [q.answer, ...(q.alt || [])].some(x => normAnswer(a) === normAnswer(x));
  if (q.type === "match") return !!a && q.pairs.every(([k, v]) => a[k] === v);
  return a === q.answer;
}
const isAnswered = (q, a) => q.type === "fitb" ? !!normAnswer(a) : q.type === "match" ? !!a && q.pairs.every(([k]) => a[k]) : a !== undefined;
// Merge one step's result into the student's progress and return the lesson's new progress.
async function saveStep(email, lessonId, key, data, gain = 0) {
  const cur = await FB.getProgress(email);
  const prev = cur[lessonId] || {};
  const updated = { ...prev, steps: { ...(prev.steps || {}), [key]: data }, points: (prev.points || 0) + gain };
  await FB.setProgress(email, { [lessonId]: updated });
  return updated;
}
const assignmentDone = (lesson, lp, submission) => {
  if (lp.assignmentDone) return true;
  if (!submission) return false;
  return lesson.assignment.type === "writing" ? !!submission.text : !!(submission.rubric || submission.ai);
};

// One answer control, shared by the in-video questions and the test.
function QuestionInput({ q, value, onChange, reviewed }) {
  const optStyle = (selected, correct) => {
    if (reviewed && correct) return { border:"2px solid #3F9C5B", background:"#E9F6EC", color:"#1D5E31" };
    if (reviewed && selected) return { border:"2px solid #D65B5B", background:"#FBEAEA", color:"#8A2B2B" };
    return { border:`2px solid ${selected?"#5F4FD9":"#E7E6F0"}`, background:selected?"#F1EFFC":"white", color:"#14123F" };
  };
  const optBase = { padding:"11px 14px", borderRadius:12, cursor:reviewed?"default":"pointer", fontWeight:600, fontSize:14, textAlign:"left", width:"100%", fontFamily:"inherit" };
  if (q.type === "mc") return (
    <div style={{ display:"grid", gap:8 }}>
      {q.options.map((opt, i) => (
        <button key={i} type="button" disabled={reviewed} onClick={() => onChange(i)} style={{ ...optBase, ...optStyle(value===i, i===q.answer) }}>{opt}</button>
      ))}
    </div>
  );
  if (q.type === "tf") return (
    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
      {[true,false].map(v => (
        <button key={String(v)} type="button" disabled={reviewed} onClick={() => onChange(v)} style={{ ...optBase, textAlign:"center", ...optStyle(value===v, v===q.answer) }}>{v?t("True"):t("False")}</button>
      ))}
    </div>
  );
  if (q.type === "fitb") {
    const ok = isCorrect(q, value);
    return (
      <div>
        <input aria-label={t("Your answer")} placeholder={t("Type your answer")} value={value || ""} disabled={reviewed} onChange={e => onChange(e.target.value)}
          style={{ width:"100%", padding:"11px 14px", borderRadius:12, fontSize:14, border:`2px solid ${reviewed?(ok?"#3F9C5B":"#D65B5B"):"#E7E6F0"}`, background:reviewed?(ok?"#E9F6EC":"#FBEAEA"):"white" }} />
        {reviewed && !ok && <div style={{ fontSize:12.5, color:"#1D5E31", fontWeight:700, marginTop:6 }}>Correct answer: {q.answer}</div>}
      </div>
    );
  }
  const choices = [...new Set(q.pairs.map(([,v]) => v))].sort();
  return (
    <div style={{ display:"grid", gap:8 }}>
      {q.pairs.map(([k, correctV]) => {
        const chosen = (value || {})[k] || "";
        const ok = reviewed && chosen === correctV;
        const bad = reviewed && chosen !== correctV;
        return (
          <div key={k} style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))", gap:8, alignItems:"center" }}>
            <div style={{ fontWeight:600, fontSize:14 }}>{k}</div>
            <select aria-label={k} value={chosen} disabled={reviewed} onChange={e => onChange({ ...(value||{}), [k]: e.target.value })}
              style={{ padding:10, borderRadius:10, fontSize:13.5, border:`2px solid ${ok?"#3F9C5B":bad?"#D65B5B":"#E7E6F0"}`, background:ok?"#E9F6EC":bad?"#FBEAEA":"white" }}>
              <option value="">{t("Select")}</option>
              {choices.map(v => <option key={v} value={v}>{v}</option>)}
            </select>
            {bad && <div style={{ fontSize:12, color:"#1D5E31", fontWeight:700 }}>Correct: {correctV}</div>}
          </div>
        );
      })}
    </div>
  );
}

// The separate lesson test: answer everything, then Submit once for a score and a review.
function QuizPage({ lesson, session, setPage, isAdmin }) {
  const qs = testQuestions(lesson);
  const total = qs.reduce((s,q)=>s+(q.points||10),0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [startedAt, setStartedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const submittedRef = useRef(false);
  const remaining = Math.max(0, QUIZ_TIMER_MS - (now - startedAt));
  const lowTime = remaining > 0 && remaining < 5 * 60 * 1000;
  const answeredCount = qs.filter((q,i) => isAnswered(q, answers[i])).length;

  const submit = async (auto = false) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const correct = qs.filter((q,i) => isCorrect(q, answers[i]));
    const score = correct.reduce((s,q)=>s+(q.points||10),0);
    const res = { score, total, correct: correct.length, count: qs.length, timedOut: auto };
    setSaving(true);
    try {
      if (!isAdmin) {
        const cur = await FB.getProgress(session.email);
        const prevStep = (cur[lesson.id]?.steps?.test) || {};
        const best = Math.max(prevStep.best || 0, score);
        // Retakes only earn the points above the previous best.
        await saveStep(session.email, lesson.id, "test", { score, total, correct: correct.length, count: qs.length, best, attempts: (prevStep.attempts||0)+1, at: new Date().toISOString() }, best - (prevStep.best||0));
      }
      setResult(res);
    } catch (e) {
      submittedRef.current = false;
      alert("Could not submit: " + e.message);
    }
    setSaving(false);
  };

  useEffect(() => {
    if (result) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [result]);

  useEffect(() => {
    if (!result && remaining === 0) submit(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining, result]);

  const retake = () => {
    submittedRef.current = false;
    setAnswers({}); setResult(null); setStartedAt(Date.now()); setNow(Date.now());
    window.scrollTo(0, 0);
  };

  return (
    <div style={{ minHeight:"100vh", background:"#F7F7FB" }}>
      <div style={{ position:"sticky", top:0, zIndex:10, background:"white", borderBottom:"1px solid #ECEBF3", padding:"12px 16px", display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={() => setPage("lesson")} style={{ padding:"7px 14px", borderRadius:999, border:"1px solid #E7E6F0", background:"white", cursor:"pointer", fontWeight:700, fontSize:13 }}>{t("← Exit")}</button>
        <div style={{ flex:1, minWidth:0, fontWeight:800, fontSize:14, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>Test: {cleanTitle(lesson.title)}</div>
        {!result && <div style={{ fontSize:13, fontWeight:700, color:"#6E6C8A", flexShrink:0 }}>{answeredCount}/{qs.length}</div>}
        {!result && <div style={{ fontSize:13, fontWeight:800, fontVariantNumeric:"tabular-nums", padding:"5px 12px", borderRadius:999, flexShrink:0, background:lowTime?"#D65B5B":"#14123F", color:"white" }}>{fmtTime(remaining)}</div>}
      </div>
      <div style={{ maxWidth:720, margin:"0 auto", padding:"18px 16px 60px" }}>
        {result && (
          <div style={{ background:"#6A5BD6", color:"white", borderRadius:20, padding:"22px 24px", marginBottom:18 }}>
            <div style={{ fontSize:13, fontWeight:700, opacity:.85 }}>{result.timedOut ? t("Time is up, your test was submitted") : t("Test submitted")}</div>
            <div style={{ fontSize:38, fontWeight:800, margin:"4px 0" }}>{Math.round(result.score/result.total*100)}%</div>
            <div style={{ fontSize:14 }}>{result.correct} of {result.count} correct · {result.score}/{result.total} points</div>
            <div style={{ display:"flex", gap:10, marginTop:14, flexWrap:"wrap" }}>
              <button onClick={() => setPage("lesson")} style={{ padding:"10px 18px", borderRadius:12, border:"none", background:"white", color:"#14123F", fontWeight:800, cursor:"pointer" }}>{t("Back to lesson →")}</button>
              <button onClick={retake} style={{ padding:"10px 18px", borderRadius:12, border:"1px solid rgba(255,255,255,.6)", background:"transparent", color:"white", fontWeight:700, cursor:"pointer" }}>{t("Retake")}</button>
            </div>
          </div>
        )}
        {qs.map((q,i) => (
          <div key={i} style={{ background:"white", borderRadius:16, padding:"16px 18px", marginBottom:12, border:"1px solid #ECEBF3" }}>
            <div style={{ fontSize:12, color:"#8B8AA6", fontWeight:700, marginBottom:6 }}>Question {i+1} · {q.points||10} pts</div>
            {q.img && <QuizImage id={q.img} />}
            <div style={{ fontSize:15.5, fontWeight:700, lineHeight:1.45, marginBottom:12 }}>{q.q}</div>
            <QuestionInput q={q} value={answers[i]} reviewed={!!result} onChange={v => setAnswers(a => ({ ...a, [i]: v }))} />
          </div>
        ))}
        {!result && (
          <button onClick={() => submit(false)} disabled={saving || answeredCount < qs.length}
            style={{ width:"100%", padding:14, borderRadius:14, border:"none", fontWeight:800, fontSize:15, background:answeredCount<qs.length?"#E7E6F0":"#5F4FD9", color:answeredCount<qs.length?"#8B8AA6":"white", cursor:answeredCount<qs.length?"not-allowed":"pointer" }}>
            {saving ? t("Submitting...") : answeredCount < qs.length ? t("Answer all questions to submit ({n} left)", { n: qs.length-answeredCount }) : t("Submit test")}
          </button>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// ASSIGNMENT PAGE
// ══════════════════════════════════════════
function AssignmentPage({ lesson, session, setPage }) {
  const aType = lesson.assignment.type;          // "essay" | "speaking" | "writing"
  const isEssay    = aType === "essay";
  const isSpeaking = aType === "speaking";
  const useTimer   = isEssay;                    // 1h timer only for essay tasks
  const useRubric  = isEssay || isSpeaking;
  const rubricDef  = isSpeaking ? RUBRIC_DEFS.speaking : RUBRIC_DEFS.essay;

  const timerKey = `assign_start_${session.email}_${lesson.id}`;

  const [stage, setStage] = useState(useTimer ? "intro" : "writing"); // intro | writing | rubric | done
  const [text, setText] = useState("");
  const [startedAt, setStartedAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [rubric, setRubric] = useState({});
  const [notes, setNotes] = useState("");
  const [previous, setPrevious] = useState(null);
  const [saving, setSaving] = useState(false);
  const [aiError, setAiError] = useState("");
  const skeleton = skeletonOf(lesson);

  // Load existing submission + restore timer
  useEffect(() => {
    let alive = true;
    FB.getSubmissions(session.email).then(s => {
      if (!alive) return;
      const prior = s[lesson.id];
      if (prior) {
        setPrevious(prior);
        if (prior.ai || prior.rubric || (!useRubric && prior.text)) { setStage("done"); return; }
        if (prior.text) setText(prior.text);
      }
      if (useTimer) {
        const saved = localStorage.getItem(timerKey);
        if (saved) {
          setStartedAt(parseInt(saved, 10));
          setStage("writing");
        }
      }
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  // Tick once per second while writing under timer
  useEffect(() => {
    if (stage !== "writing" || !useTimer || !startedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage, useTimer, startedAt]);

  const startWork = () => {
    const t = Date.now();
    localStorage.setItem(timerKey, String(t));
    setStartedAt(t);
    setStage("writing");
  };

  const wc = wordCountOf(text);
  const minWords = isEssay ? 150 : 50;
  const canSubmitText = wc >= minWords && !saving;

  const submitText = async () => {
    if (!canSubmitText) return;
    setSaving(true);
    try {
      await FB.setSubmission(session.email, lesson.id, {
        text,
        type: aType,
        startedAt: startedAt ? new Date(startedAt).toISOString() : null,
        submittedAt: new Date().toISOString(),
      });
      if (useRubric) {
        // The AI gives the band; if it can't be reached, the student grades themselves instead.
        setStage("checking");
        setAiError("");
        try {
          const ai = await requestAiCheck({ type: aType, prompt: lesson.assignment.prompt, text, skeleton: skeletonOutline(skeleton) });
          const sub = { text, type: aType, startedAt: startedAt ? new Date(startedAt).toISOString() : null, submittedAt: new Date().toISOString(), ai };
          await FB.setSubmission(session.email, lesson.id, sub);
          const existing = await FB.getProgress(session.email);
          const prev = existing[lesson.id] || {};
          await FB.setProgress(session.email, { [lesson.id]: { ...prev, assignmentDone: true, points: (prev.points || 0) + (prev.assignmentDone ? 0 : 20) } });
          if (useTimer) localStorage.removeItem(timerKey);
          setPrevious(sub);
          setStage("done");
        } catch (e) {
          setAiError(e.message);
          setStage("rubric");
        }
      } else {
        const existing = await FB.getProgress(session.email);
        const prev = existing[lesson.id] || {};
        await FB.setProgress(session.email, {
          [lesson.id]: { ...prev, assignmentDone: true, points: (prev.points || 0) + 10 }
        });
        if (useTimer) localStorage.removeItem(timerKey);
        setPrevious({ text, type: aType, submittedAt: new Date().toISOString() });
        setStage("done");
      }
    } finally { setSaving(false); }
  };

  const allBandsPicked = rubricDef.every(d => rubric[d.key]);
  const overall = allBandsPicked
    ? Math.round(rubricDef.reduce((s, d) => s + Number(rubric[d.key]), 0) / rubricDef.length * 2) / 2
    : null;

  const submitRubric = async () => {
    if (!allBandsPicked || saving) return;
    setSaving(true);
    try {
      const sub = {
        text,
        type: aType,
        startedAt: startedAt ? new Date(startedAt).toISOString() : (previous?.startedAt || null),
        submittedAt: new Date().toISOString(),
        rubric: { ...rubric, overall, notes: notes.trim() },
      };
      await FB.setSubmission(session.email, lesson.id, sub);
      const existing = await FB.getProgress(session.email);
      const prev = existing[lesson.id] || {};
      await FB.setProgress(session.email, {
        [lesson.id]: { ...prev, assignmentDone: true, points: (prev.points || 0) + (prev.assignmentDone ? 0 : 20) }
      });
      if (useTimer) localStorage.removeItem(timerKey);
      setPrevious(sub);
      setStage("done");
    } finally { setSaving(false); }
  };

  const restart = () => {
    setStage(useTimer ? "intro" : "writing");
    setText("");
    setStartedAt(null);
    setRubric({});
    setNotes("");
    if (useTimer) localStorage.removeItem(timerKey);
  };

  const remaining = startedAt ? Math.max(0, ASSIGNMENT_TIMER_MS - (now - startedAt)) : ASSIGNMENT_TIMER_MS;
  const timesUp = useTimer && startedAt && remaining === 0;
  const lowTime = useTimer && remaining > 0 && remaining < 5 * 60 * 1000;

  const labels = {
    essay:    { kind: "Your essay",    placeholder: "Write your essay here…" },
    speaking: { kind: "Your response", placeholder: "Type your answer here, or paste a link to your recording…" },
    writing:  { kind: "Your answer",   placeholder: "Type your answer here…" },
  }[aType];

  return (
    <div style={{ minHeight:"100vh", background:"#fafafa", fontFamily:"inherit" }}>
      <div style={{ background:"white", borderBottom:"1px solid #e5e5e5", padding:"10px 14px", display:"flex", alignItems:"center", gap:10, position:"sticky", top:0, zIndex:50 }}>
        <button onClick={() => setPage("lesson")} style={{ padding:"5px 11px", borderRadius:999, border:"1px solid #e5e5e5", background:"white", color:"#0a0a0a", cursor:"pointer", fontWeight:600, fontSize:12, flexShrink:0 }}>← Back</button>
        <div style={{ fontWeight:700, fontSize:13, minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>Assignment · {cleanTitle(lesson.title)}</div>
        {stage === "writing" && useTimer && startedAt && (
          <div style={{ flexShrink:0, padding:"4px 10px", borderRadius:999, background: timesUp ? "#0a0a0a" : (lowTime ? "#0a0a0a" : "#f4f4f4"), color: (timesUp || lowTime) ? "white" : "#0a0a0a", fontWeight:800, fontSize:12, fontVariantNumeric:"tabular-nums", letterSpacing:"0.5px" }}>
            {timesUp ? "TIME'S UP" : fmtTime(remaining)}
          </div>
        )}
      </div>

      <div style={{ maxWidth:700, margin:"0 auto", padding:"14px" }}>
        <div style={{ background:"white", borderRadius:10, padding:"14px 16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
          <div style={{ fontWeight:700, marginBottom:8, fontSize:11, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666" }}>Task</div>
          <div style={{ color:"#0a0a0a", lineHeight:1.6, whiteSpace:"pre-line", fontSize:13.5 }}>{cleanTitle(lesson.assignment.prompt)}</div>
        </div>

        {/* INTRO — start the 1h timer for essays */}
        {stage === "intro" && (
          <div style={{ background:"white", borderRadius:10, padding:"16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
            <div style={{ fontWeight:800, fontSize:14, color:"#0a0a0a", marginBottom:6 }}>Ready to start?</div>
            <div style={{ fontSize:12.5, color:"#666", lineHeight:1.55, marginBottom:12 }}>
              You'll have <b>60 minutes</b> to write your essay (recommended: at least {minWords} words).
              The timer keeps running even if you reload the page. After you submit, AI gives you an estimated
              band and checks your vocabulary.
            </div>
            <button onClick={startWork} style={{ width:"100%", padding:12, borderRadius:8, border:"1px solid #0a0a0a", background:"#0a0a0a", color:"white", fontWeight:700, fontSize:13, cursor:"pointer", letterSpacing:"0.2px" }}>Start · 60:00</button>
          </div>
        )}

        {skeleton && (stage === "intro" || stage === "writing") && (
          <details open style={{ background:"white", borderRadius:10, padding:"12px 16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
            <summary style={{ cursor:"pointer", fontWeight:800, fontSize:13, marginBottom:8 }}>Essay skeleton</summary>
            <SkeletonCard sk={skeleton} />
          </details>
        )}

        {stage === "checking" && (
          <div role="status" style={{ background:"white", borderRadius:10, padding:"30px 16px", marginBottom:12, border:"1px solid #e5e5e5", textAlign:"center", fontWeight:700 }}>
            AI is checking your work. This can take up to a minute.
          </div>
        )}

        {/* WRITING — textarea + word count + submit */}
        {stage === "writing" && (
          <div style={{ background:"white", borderRadius:10, padding:"14px 16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10, gap:10, flexWrap:"wrap" }}>
              <div style={{ fontWeight:700, fontSize:11, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666" }}>{labels.kind}</div>
              <div style={{ fontSize:11, color: wc >= minWords ? "#0a0a0a" : "#888", fontWeight: wc >= minWords ? 700 : 500 }}>
                {wc} / {minWords}+ words
              </div>
            </div>
            <textarea value={text} onChange={e=>setText(e.target.value)} placeholder={labels.placeholder}
              style={{ width:"100%", minHeight:240, padding:12, borderRadius:8, border:"1px solid #e5e5e5", fontSize:13.5, lineHeight:1.6, resize:"vertical", boxSizing:"border-box", fontFamily:"inherit", outline:"none" }} />
            {timesUp && (
              <div style={{ marginTop:10, padding:"8px 12px", borderRadius:8, background:"#f4f4f4", color:"#0a0a0a", fontSize:12 }}>
                Time's up. You can still submit, but in the real exam this would already be marked.
              </div>
            )}
            <div style={{ display:"flex", justifyContent:"flex-end", marginTop:10 }}>
              <button onClick={submitText} disabled={!canSubmitText}
                style={{ padding:"10px 18px", borderRadius:8, border:"1px solid #0a0a0a", background: canSubmitText ? "#0a0a0a" : "#e5e5e5", color: canSubmitText ? "white" : "#888", fontWeight:700, fontSize:13, cursor: canSubmitText ? "pointer" : "not-allowed", borderColor: canSubmitText ? "#0a0a0a" : "#e5e5e5" }}>
                {saving ? "Saving…" : (useRubric ? "Submit for AI check" : "Submit")}
              </button>
            </div>
          </div>
        )}

        {/* RUBRIC — self-assessment */}
        {stage === "rubric" && (
          <div style={{ background:"white", borderRadius:10, padding:"16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
            {aiError && (
              <div style={{ background:"#FDF3E3", color:"#7A5206", borderRadius:8, padding:"10px 12px", fontSize:12.5, lineHeight:1.5, marginBottom:12 }}>
                AI check failed: {aiError}. Your text is saved. Grade yourself below, or <button onClick={submitText} style={{ border:"none", background:"none", padding:0, color:"#5F4FD9", fontWeight:800, cursor:"pointer", fontSize:12.5 }}>try the AI check again</button>.
              </div>
            )}
            <div style={{ fontWeight:800, fontSize:14, color:"#0a0a0a", marginBottom:4 }}>Grade yourself · IELTS bands</div>
            <div style={{ fontSize:12, color:"#666", marginBottom:14, lineHeight:1.5 }}>
              Be honest. Reading the descriptors and scoring yourself trains your eye for what examiners look at.
            </div>

            {rubricDef.map(d => (
              <div key={d.key} style={{ marginBottom:14, paddingBottom:14, borderBottom:"1px solid #f0f0f0" }}>
                <div style={{ fontWeight:700, fontSize:13, color:"#0a0a0a" }}>{d.label}</div>
                <div style={{ fontSize:11.5, color:"#666", marginTop:3, marginBottom:8, lineHeight:1.5 }}>{d.help}</div>
                <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                  {BAND_OPTIONS.map(b => {
                    const active = rubric[d.key] === b;
                    return (
                      <button key={b} onClick={() => setRubric({ ...rubric, [d.key]: b })}
                        style={{ flex:"1 1 45px", minWidth:42, padding:"8px 0", borderRadius:8, border:`1px solid ${active ? "#0a0a0a" : "#e5e5e5"}`, background: active ? "#0a0a0a" : "white", color: active ? "white" : "#0a0a0a", fontWeight:800, fontSize:13, cursor:"pointer" }}>
                        {b}
                      </button>
                    );
                  })}
                </div>
                {rubric[d.key] && (
                  <div style={{ fontSize:11, color:"#888", marginTop:6 }}>
                    Band {rubric[d.key]} · {BAND_HINT[rubric[d.key]]}
                  </div>
                )}
              </div>
            ))}

            <div style={{ marginBottom:14 }}>
              <div style={{ fontWeight:700, fontSize:11, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666", marginBottom:6 }}>What I'll improve next time (optional)</div>
              <textarea value={notes} onChange={e=>setNotes(e.target.value)}
                placeholder="e.g. Use more linkers in body paragraphs; vary sentence openings; check articles."
                style={{ width:"100%", minHeight:70, padding:10, borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, lineHeight:1.5, resize:"vertical", boxSizing:"border-box", fontFamily:"inherit", outline:"none" }} />
            </div>

            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:10, flexWrap:"wrap" }}>
              <div style={{ fontSize:13, color:"#666" }}>
                Overall band: <b style={{ color:"#0a0a0a", fontSize:18 }}>{overall ?? "—"}</b>
              </div>
              <button onClick={submitRubric} disabled={!allBandsPicked || saving}
                style={{ padding:"10px 18px", borderRadius:8, border:"1px solid #0a0a0a", background: allBandsPicked ? "#0a0a0a" : "#e5e5e5", color: allBandsPicked ? "white" : "#888", fontWeight:700, fontSize:13, cursor: allBandsPicked ? "pointer" : "not-allowed", borderColor: allBandsPicked ? "#0a0a0a" : "#e5e5e5" }}>
                {saving ? "Saving…" : "Save self-assessment"}
              </button>
            </div>
          </div>
        )}

        {/* DONE — summary of latest submission */}
        {stage === "done" && previous && (
          <div style={{ background:"white", borderRadius:10, padding:"16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:10, flexWrap:"wrap", marginBottom:12 }}>
              <div style={{ fontWeight:800, fontSize:14, color:"#0a0a0a" }}>Submitted</div>
              <div style={{ fontSize:11, color:"#888" }}>{previous.submittedAt ? new Date(previous.submittedAt).toLocaleString("en-GB") : ""}</div>
            </div>

            {previous.ai && <div style={{ marginBottom:14 }}><AiReport ai={previous.ai} /></div>}

            {previous.rubric && (
              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(78px, 1fr))", gap:8, marginBottom:14 }}>
                <div style={{ background:"#0a0a0a", color:"white", borderRadius:8, padding:"10px 8px", textAlign:"center" }}>
                  <div style={{ fontSize:20, fontWeight:800 }}>{previous.rubric.overall ?? "—"}</div>
                  <div style={{ fontSize:10, opacity:0.8, letterSpacing:"0.3px", textTransform:"uppercase" }}>Overall</div>
                </div>
                {rubricDef.map(d => (
                  <div key={d.key} style={{ background:"#fafafa", border:"1px solid #e5e5e5", borderRadius:8, padding:"10px 8px", textAlign:"center" }}>
                    <div style={{ fontSize:18, fontWeight:800, color:"#0a0a0a" }}>{previous.rubric[d.key] ?? "—"}</div>
                    <div style={{ fontSize:10, color:"#666", letterSpacing:"0.2px" }}>{d.label}</div>
                  </div>
                ))}
              </div>
            )}

            {previous.rubric?.notes && (
              <div style={{ background:"#fafafa", border:"1px solid #e5e5e5", borderRadius:8, padding:"10px 12px", fontSize:12.5, color:"#0a0a0a", lineHeight:1.55, marginBottom:12 }}>
                <div style={{ fontSize:10, color:"#666", letterSpacing:"0.3px", textTransform:"uppercase", marginBottom:4, fontWeight:700 }}>To improve</div>
                {previous.rubric.notes}
              </div>
            )}

            {previous.text && (
              <details style={{ marginBottom:12 }}>
                <summary style={{ fontSize:12, color:"#666", cursor:"pointer", padding:"4px 0" }}>Show submitted text ({wordCountOf(previous.text)} words)</summary>
                <div style={{ marginTop:8, padding:12, background:"#fafafa", border:"1px solid #e5e5e5", borderRadius:8, fontSize:13, lineHeight:1.6, whiteSpace:"pre-wrap", color:"#0a0a0a" }}>
                  {previous.text}
                </div>
              </details>
            )}

            <button onClick={restart} style={{ width:"100%", padding:11, borderRadius:8, border:"1px solid #e5e5e5", background:"white", color:"#0a0a0a", fontWeight:700, fontSize:13, cursor:"pointer" }}>
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// DASHBOARD
// ══════════════════════════════════════════
// Fill-in parts of a skeleton are shown as highlighted chips.
const SkeletonFrame = ({ text }) => text.split(/(\[[^\]]+\])/).map((part, i) => part.startsWith("[")
  ? <span key={i} style={{ background:"#FBF0D6", color:"#7A5206", borderRadius:5, padding:"0 5px", fontWeight:700 }}>{part.slice(1,-1)}</span>
  : <span key={i}>{part}</span>);

function SkeletonCard({ sk }) {
  return (
    <div>
      <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", marginBottom:10 }}>
        <h3 style={{ margin:0, fontSize:17, fontWeight:800 }}>{sk.title} skeleton</h3>
        <span style={{ fontSize:12, fontWeight:700, color:"#4F41B8", background:"#ECE9FB", borderRadius:999, padding:"3px 10px" }}>{sk.task} · {sk.words}</span>
      </div>
      <div style={{ display:"grid", gap:8 }}>
        {sk.paragraphs.map(p => (
          <div key={p.label} style={{ background:"#F7F7FB", borderRadius:12, padding:"11px 14px" }}>
            <div style={{ fontSize:11.5, fontWeight:800, color:"#5F4FD9", textTransform:"uppercase", letterSpacing:".04em", marginBottom:4 }}>{p.label}</div>
            <div style={{ fontSize:14, lineHeight:1.7 }}><SkeletonFrame text={p.frame} /></div>
            {p.example && <div style={{ fontSize:12.5, color:"#6E6C8A", marginTop:5, lineHeight:1.5 }}>{p.example}</div>}
          </div>
        ))}
      </div>
      <div style={{ fontSize:12.5, fontWeight:800, margin:"14px 0 7px" }}>Phrases to use</div>
      <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
        {sk.phrases.map(p => <span key={p} style={{ fontSize:12.5, background:"#F1EFFC", color:"#3D318F", borderRadius:8, padding:"4px 9px" }}>{p}</span>)}
      </div>
      {sk.avoid?.length > 0 && <>
        <div style={{ fontSize:12.5, fontWeight:800, margin:"14px 0 7px" }}>Avoid</div>
        {sk.avoid.map(([bad, good]) => (
          <div key={bad} style={{ fontSize:13, lineHeight:1.55, marginBottom:4 }}><span style={{ color:"#B23A3A" }}>✗ {bad}</span> <span style={{ color:"#2F7D4A" }}>✓ {good}</span></div>
        ))}
      </>}
    </div>
  );
}

const shuffled = (list) => [...list].sort(() => Math.random() - 0.5);

// Reads text aloud with an American voice when the device has one.
function speakAmerican(text) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  const voice = window.speechSynthesis.getVoices().find(v => v.lang === "en-US");
  if (voice) u.voice = voice;
  u.lang = "en-US";
  u.rate = 0.95;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

const HearBtn = ({ text }) => (
  <button aria-label={`Hear: ${text}`} onClick={() => speakAmerican(text)} style={{ width:32, height:32, borderRadius:999, border:"none", background:"#F1EFFC", cursor:"pointer", flexShrink:0, fontSize:14 }}>🔊</button>
);

function DiscussionAnswers({ s, color }) {
  const [level, setLevel] = useState(null);
  const text = level === "b" ? s.b : s.c;
  return (
    <div style={{ marginTop:10 }}>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
        {[["b","Mock answer B1-B2"],["c","Mock answer C1"]].map(([k,l]) => (
          <button key={k} aria-pressed={level===k} onClick={() => setLevel(level===k ? null : k)} style={{ padding:"6px 13px", borderRadius:999, border:"none", cursor:"pointer", fontFamily:"inherit", fontSize:12.5, fontWeight:700, background:level===k?color:"#F4F4F8", color:level===k?"white":"#14123F" }}>{l}</button>
        ))}
      </div>
      {level && (
        <div className="da-pop" style={{ display:"flex", gap:10, alignItems:"flex-start", marginTop:10, background:"#F7F7FB", borderRadius:12, padding:"10px 12px" }}>
          <div style={{ flex:1, fontSize:14, lineHeight:1.6 }}>{text}</div>
          <HearBtn text={text} />
        </div>
      )}
    </div>
  );
}

function IdiomMatchGame({ topic }) {
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [order] = useState(() => shuffled(topic.idioms));
  const done = round >= order.length;
  const current = order[round];
  const [options, setOptions] = useState(() => shuffled(topic.idioms.map(i => i.meaning)));
  const next = () => { setPicked(null); setRound(r => r + 1); setOptions(shuffled(topic.idioms.map(i => i.meaning))); };
  if (done) return <div className="da-pop" style={{ textAlign:"center", padding:"20px 0", fontWeight:800, fontSize:18 }}>🎉 {score} of {order.length}. Nice job!</div>;
  return (
    <div>
      <div style={{ fontSize:12.5, fontWeight:700, color:"#6E6C8A" }}>Round {round+1} of {order.length} · Score {score}</div>
      <div style={{ fontSize:18, fontWeight:800, margin:"6px 0 12px" }}>What does "{current.phrase}" mean?</div>
      {options.map(o => {
        const right = picked && o === current.meaning;
        const wrong = picked === o && o !== current.meaning;
        return <button key={o} disabled={!!picked} onClick={() => { setPicked(o); if (o === current.meaning) setScore(x => x + 1); }} style={{ display:"block", width:"100%", textAlign:"left", padding:"11px 14px", borderRadius:12, marginBottom:8, cursor:picked?"default":"pointer", fontFamily:"inherit", fontSize:14, color:"#14123F", border:`1.5px solid ${right?"#3F9C5B":wrong?"#D9534F":"#ECEBF3"}`, background:right?"#E9F6EC":wrong?"#FDECEA":"white" }}>{o}</button>;
      })}
      {picked && <div className="da-pop" style={{ fontSize:13.5, lineHeight:1.55, margin:"4px 0 10px" }}>"{current.example}"</div>}
      {picked && <SubmitBtn onClick={next}>Next →</SubmitBtn>}
    </div>
  );
}

function SoundAmericanGame({ topic }) {
  const [order] = useState(() => shuffled(topic.phrases).map(p => ({ ...p, options:shuffled([p.textbook, p.american]) })));
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  if (round >= order.length) return <div className="da-pop" style={{ textAlign:"center", padding:"20px 0", fontWeight:800, fontSize:18 }}>🗽 {score} of {order.length}. You sound American!</div>;
  const current = order[round];
  return (
    <div>
      <div style={{ fontSize:12.5, fontWeight:700, color:"#6E6C8A" }}>Round {round+1} of {order.length} · Score {score}</div>
      <div style={{ fontSize:18, fontWeight:800, margin:"6px 0 12px" }}>Which sounds more natural in a chat?</div>
      {current.options.map(o => {
        const right = picked && o === current.american;
        const wrong = picked === o && o !== current.american;
        return <button key={o} disabled={!!picked} onClick={() => { setPicked(o); speakAmerican(current.american); if (o === current.american) setScore(x => x + 1); }} style={{ display:"block", width:"100%", textAlign:"left", padding:"11px 14px", borderRadius:12, marginBottom:8, cursor:picked?"default":"pointer", fontFamily:"inherit", fontSize:14, color:"#14123F", border:`1.5px solid ${right?"#3F9C5B":wrong?"#D9534F":"#ECEBF3"}`, background:right?"#E9F6EC":wrong?"#FDECEA":"white" }}>{o}</button>;
      })}
      {picked && <SubmitBtn onClick={() => { setPicked(null); setRound(r => r + 1); }}>Next →</SubmitBtn>}
    </div>
  );
}

// Speaking game for class: a random question, one idiom to use, and 60 seconds on the clock.
function HotSeatGame({ topic }) {
  const pick = () => ({ q:shuffled(topic.subtopics.flatMap(s => s.questions))[0], idiom:shuffled(topic.idioms)[0] });
  const [card, setCard] = useState(pick);
  const [spin, setSpin] = useState(0);
  const [left, setLeft] = useState(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft(x => x - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <div>
      <div key={spin} className="da-pop" style={{ background:topic.bg, borderRadius:16, padding:"18px 16px", marginBottom:12 }}>
        <div style={{ fontSize:18, fontWeight:800, lineHeight:1.35, color:"#14123F" }}>{card.q}</div>
        <div style={{ fontSize:13.5, marginTop:8, color:"#14123F" }}>Use this idiom: <b>{card.idiom.phrase}</b> ({card.idiom.meaning})</div>
      </div>
      <div style={{ display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
        <SubmitBtn onClick={() => setLeft(60)}>{left === null ? "Start 60 seconds" : "Restart timer"}</SubmitBtn>
        <button onClick={() => { setCard(pick()); setSpin(x => x + 1); setLeft(null); }} style={{ padding:"10px 16px", borderRadius:12, border:"1px solid #E7E6F0", background:"white", cursor:"pointer", fontFamily:"inherit", fontWeight:700, color:"#14123F" }}>🎲 New question</button>
        {left !== null && <span aria-live="polite" style={{ fontWeight:800, fontSize:20, color:left <= 10 ? "#D9534F" : "#14123F" }}>{left > 0 ? `${left}s` : "Time's up!"}</span>}
      </div>
    </div>
  );
}

function DiscussionTopic({ topic, onBack }) {
  const [tab, setTab] = useState("talk");
  const [game, setGame] = useState("hot");
  const pill = (on, color) => ({ padding:"8px 15px", borderRadius:999, border:"none", cursor:"pointer", fontFamily:"inherit", fontSize:13.5, fontWeight:700, background:on?color:"#F4F4F8", color:on?"white":"#14123F" });
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"8px 0 40px" }}>
      <button onClick={onBack} style={{ border:"none", background:"none", color:"#5F4FD9", fontWeight:800, fontSize:14, cursor:"pointer", fontFamily:"inherit", padding:0, marginBottom:12 }}>← All topics</button>
      <div style={{ background:topic.bg, borderRadius:20, padding:"20px", display:"flex", alignItems:"center", gap:16, marginBottom:14 }}>
        <span className="da-float" aria-hidden="true" style={{ fontSize:48 }}>{topic.emoji}</span>
        <h2 style={{ fontSize:24, fontWeight:800, margin:0, color:"#14123F" }}>{topic.title}</h2>
      </div>
      <div style={{ display:"flex", gap:8, marginBottom:16, flexWrap:"wrap" }}>
        {[["talk","Let's talk"],["sound","Sound American"],["games","Games"]].map(([k,l]) => <button key={k} aria-pressed={tab===k} onClick={() => setTab(k)} style={pill(tab===k, topic.color)}>{l}</button>)}
      </div>
      {tab === "talk" && topic.subtopics.map(s => (
        <div key={s.title} style={{ background:"white", border:"1px solid #ECEBF3", borderRadius:16, padding:"15px 18px", marginBottom:12 }}>
          <div style={{ fontWeight:800, fontSize:15.5, marginBottom:8 }}>{s.title}</div>
          {s.questions.map(q => <div key={q} style={{ fontSize:14.5, lineHeight:1.5, marginBottom:4 }}>💬 {q}</div>)}
          <DiscussionAnswers s={s} color={topic.color} />
        </div>
      ))}
      {tab === "sound" && (
        <>
          <h3 style={{ fontSize:17, fontWeight:800, margin:"0 0 10px" }}>C1 idioms</h3>
          {topic.idioms.map(i => (
            <div key={i.phrase} style={{ display:"flex", gap:10, alignItems:"flex-start", background:"white", border:"1px solid #ECEBF3", borderRadius:14, padding:"12px 14px", marginBottom:10 }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontWeight:800, fontSize:14.5 }}>{i.phrase}</div>
                <div style={{ fontSize:13, color:"#6E6C8A", margin:"2px 0 4px" }}>{i.meaning}</div>
                <div style={{ fontSize:14, lineHeight:1.5 }}>"{i.example}"</div>
              </div>
              <HearBtn text={i.example} />
            </div>
          ))}
          <h3 style={{ fontSize:17, fontWeight:800, margin:"18px 0 10px" }}>Textbook vs. everyday American</h3>
          {topic.phrases.map(p => (
            <div key={p.american} style={{ display:"flex", gap:10, alignItems:"center", background:"white", border:"1px solid #ECEBF3", borderRadius:14, padding:"12px 14px", marginBottom:10 }}>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, color:"#6E6C8A" }}>{p.textbook}</div>
                <div style={{ fontWeight:800, fontSize:14.5, marginTop:2 }}>{p.american}</div>
              </div>
              <HearBtn text={p.american} />
            </div>
          ))}
        </>
      )}
      {tab === "games" && (
        <>
          <div style={{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap" }}>
            {[["hot","🔥 Hot seat"],["idiom","🧩 Idiom match"],["sound","🗽 Sound American"]].map(([k,l]) => <button key={k} aria-pressed={game===k} onClick={() => setGame(k)} style={pill(game===k, topic.color)}>{l}</button>)}
          </div>
          <div style={{ background:"white", border:"1px solid #ECEBF3", borderRadius:16, padding:16 }}>
            {game === "hot" && <HotSeatGame topic={topic} />}
            {game === "idiom" && <IdiomMatchGame topic={topic} />}
            {game === "sound" && <SoundAmericanGame topic={topic} />}
          </div>
        </>
      )}
    </div>
  );
}

function DiscussionPage() {
  const [topicId, setTopicId] = useState(null);
  useEffect(() => () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }, []);
  const topic = DISCUSSION_TOPICS.find(t => t.id === topicId);
  return (
    <>
      <style>{"@keyframes daFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}@keyframes daPop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}.da-float{display:inline-block;animation:daFloat 3s ease-in-out infinite}.da-pop{animation:daPop .3s ease-out}.da-card{transition:transform .15s}.da-card:hover{transform:translateY(-3px)}@media (prefers-reduced-motion:reduce){.da-float,.da-pop{animation:none}.da-card{transition:none}}"}</style>
      {topic ? <DiscussionTopic key={topic.id} topic={topic} onBack={() => setTopicId(null)} /> : (
        <div style={{ maxWidth:860, margin:"0 auto", padding:"8px 0 40px" }}>
          <div style={{ background:"#14123F", color:"white", borderRadius:20, padding:"22px 20px", marginBottom:16 }}>
            <h2 style={{ fontSize:26, fontWeight:800, margin:"0 0 6px" }}>Discussion American Style 🗽</h2>
            <p style={{ margin:0, fontSize:14.5, lineHeight:1.55, opacity:.9 }}>Pick a topic, talk it through, and learn to sound natural. Levels B1-B2, with C1 idioms.</p>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:12 }}>
            {DISCUSSION_TOPICS.map(t => (
              <button key={t.id} className="da-card" onClick={() => { setTopicId(t.id); window.scrollTo(0,0); }} style={{ background:t.bg, border:"none", borderRadius:18, padding:"18px 14px", cursor:"pointer", fontFamily:"inherit", textAlign:"left", color:"#14123F" }}>
                <span className="da-float" aria-hidden="true" style={{ fontSize:34 }}>{t.emoji}</span>
                <span style={{ display:"block", fontWeight:800, fontSize:14.5, marginTop:8, lineHeight:1.3 }}>{t.title}</span>
                <span style={{ display:"block", fontSize:12, color:"#55536F", marginTop:3 }}>{t.subtopics.length} discussions</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

const SPEAK_SECONDS = (n) => n >= 60 ? `${Math.floor(n/60)}:${String(n%60).padStart(2,"0")}` : `${n}s`;

function MasterclassPhraseGame({ onDone }) {
  const [rounds] = useState(() => shuffled(MC_GAME.flatMap(g => g.rounds.map(([prompt, answer]) => ({
    ask:g.ask, prompt, answer, options:shuffled([answer, ...shuffled(g.rounds.map(r => r[1]).filter(x => x !== answer)).slice(0,2)]),
  })))));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const r = rounds[i];
  const next = () => {
    if (i + 1 === rounds.length) { onDone(Math.round(score / rounds.length * 100)); return; }
    setPicked(null); setI(i + 1);
  };
  return (
    <div style={{ background:"white", borderRadius:20, padding:18 }}>
      <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, fontWeight:700, color:"#5D5A8C" }}><span>Round {i+1} of {rounds.length}</span><span>⭐ {score}</span></div>
      <div style={{ height:6, borderRadius:6, background:"#F1EFFC", margin:"8px 0 14px" }}><div style={{ height:"100%", width:`${(i+1)/rounds.length*100}%`, borderRadius:6, background:"#C9973A", transition:"width .2s" }} /></div>
      <div className="da-pop" key={i}>
        <div style={{ fontSize:13, fontWeight:700, color:"#5D5A8C" }}>{r.ask}</div>
        <div style={{ fontSize:20, fontWeight:800, color:"#15225A", margin:"2px 0 14px" }}>{r.prompt}</div>
        {r.options.map(o => {
          const right = picked && o === r.answer;
          const wrong = picked === o && o !== r.answer;
          return <button key={o} disabled={!!picked} onClick={() => { setPicked(o); if (o === r.answer) { setScore(x => x + 1); speakAmerican(o); } }} style={{ display:"block", width:"100%", textAlign:"left", padding:"12px 14px", borderRadius:12, marginBottom:8, cursor:picked?"default":"pointer", fontFamily:"inherit", fontSize:14.5, fontWeight:600, color:"#15225A", border:`1.5px solid ${right?"#3F9C5B":wrong?"#D9534F":"#E4E1F8"}`, background:right?"#E9F6EC":wrong?"#FDECEA":"white" }}>{o}</button>;
        })}
      </div>
      {picked && <SubmitBtn onClick={next}>{i + 1 === rounds.length ? "Finish" : "Next →"}</SubmitBtn>}
    </div>
  );
}

function MasterclassSpeaking({ onDone }) {
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(null);
  const [preparing, setPreparing] = useState(false);
  const q = MC_SPEAKING[i];
  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft(x => x - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const start = () => { setPreparing(false); setLeft(q.seconds); };
  const next = () => {
    if (i + 1 === MC_SPEAKING.length) { onDone(100); return; }
    setLeft(null); setPreparing(false); setI(i + 1);
  };
  return (
    <div style={{ background:"white", borderRadius:20, padding:18 }}>
      <div style={{ fontSize:13, fontWeight:800, color:"#8A6414" }}>{q.part} · Question {i+1} of {MC_SPEAKING.length}</div>
      <div className="da-pop" key={i} style={{ fontSize:18, fontWeight:800, lineHeight:1.4, color:"#15225A", margin:"6px 0 10px", whiteSpace:"pre-line" }}>{q.q}</div>
      <div style={{ background:"#FBF5E6", color:"#6F5010", borderRadius:12, padding:"9px 13px", fontSize:13.5, marginBottom:14 }}>Try this phrase: <b>{q.tip}</b></div>
      <div style={{ display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
        {q.prep && left === null && <SubmitBtn onClick={() => { setPreparing(true); setLeft(q.prep); }}>Prepare for 1 minute</SubmitBtn>}
        <SubmitBtn onClick={start}>{`Speak for ${SPEAK_SECONDS(q.seconds)}`}</SubmitBtn>
        <button onClick={next} style={{ padding:"10px 16px", borderRadius:12, border:"1px solid #E4E1F8", background:"white", cursor:"pointer", fontFamily:"inherit", fontWeight:700, color:"#15225A" }}>{i + 1 === MC_SPEAKING.length ? "Finish" : "Next question →"}</button>
        {left !== null && <span aria-live="polite" style={{ fontWeight:800, fontSize:20, color:left <= 10 ? "#D9534F" : "#15225A" }}>{left > 0 ? `${preparing ? "Prepare: " : ""}${SPEAK_SECONDS(left)}` : "Time's up!"}</span>}
      </div>
    </div>
  );
}

const MasterclassPie = () => {
  let from = 0;
  const stops = MC_PIE.map(([, pct, color]) => { const stop = `${color} ${from}% ${from + pct}%`; from += pct; return stop; }).join(",");
  return (
    <div style={{ display:"flex", alignItems:"center", gap:18, flexWrap:"wrap", margin:"14px 0" }}>
      <div role="img" aria-label={MC_PIE.map(([n, pct]) => `${n} ${pct}%`).join(", ")} style={{ width:150, height:150, borderRadius:"50%", flexShrink:0, background:`conic-gradient(${stops})` }} />
      <div>{MC_PIE.map(([n, pct, color]) => <div key={n} style={{ display:"flex", alignItems:"center", gap:8, fontSize:13.5, marginBottom:4 }}><span style={{ width:12, height:12, borderRadius:3, background:color }} />{n}: <b>{pct}%</b></div>)}</div>
    </div>
  );
};

const MASTERCLASS_LEVELS = [
  { key:"deck", icon:"📊", title:"Presentation: B1 to C1 phrases", sub:"Go through the slides together" },
  { key:"game", icon:"🎮", title:"Phrase game", sub:"19 rounds: upgrade your words and idioms" },
  { key:"listening", icon:"🎧", title:"Mock: Listening Part 1", sub:"10 questions, form completion" },
  { key:"reading", icon:"📖", title:"Mock: Reading Part 1", sub:"10 questions, one passage" },
  { key:"speaking", icon:"🎤", title:"Mock: Speaking", sub:"Parts 1, 2 and 3 with a timer" },
  { key:"writing", icon:"🥧", title:"Writing: pie chart skeleton", sub:"Complete the report using the skeleton" },
];

function MasterclassPage({ session, onBack, logout }) {
  const [level, setLevel] = useState(null);
  const [done, setDone] = useState({});
  useEffect(() => {
    FB.getProgress(session.email).then(p => setDone(p.masterclass || {})).catch(() => {});
    return () => { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); };
  }, [session.email]);
  const finish = (key, pct) => {
    const best = Math.max(pct, done[key] || 0);
    setDone(d => ({ ...d, [key]: best }));
    FB.setProgress(session.email, { masterclass: { [key]: best } }).catch(() => {});
  };
  const backToMap = () => { setLevel(null); window.scrollTo(0,0); };
  const finishAndBack = (key) => (pct) => { finish(key, pct); backToMap(); };
  const stars = (pct) => pct >= 80 ? "⭐⭐⭐" : pct >= 50 ? "⭐⭐" : "⭐";
  const css = "@keyframes daFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}@keyframes daPop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}.da-float{display:inline-block;animation:daFloat 3s ease-in-out infinite}.da-pop{animation:daPop .3s ease-out}@media (prefers-reduced-motion:reduce){.da-float,.da-pop{animation:none}}";

  if (level === "listening") return <HomeworkPage practice={{ ...PRACTICE["1-1"][0], label:"Mock" }} onExit={backToMap} onDone={(pct) => finish("listening", pct)} />;
  if (level === "reading") return <HomeworkPage practice={MC_READING} onExit={backToMap} onDone={(pct) => finish("reading", pct)} />;
  if (level === "writing") return <HomeworkPage practice={{ ...MC_WRITING, figure:<><SkeletonCard sk={SKELETONS.pie} /><MasterclassPie /></> }} onExit={backToMap} onDone={(pct) => finish("writing", pct)} />;

  const shell = (children) => (
    <div style={{ minHeight:"100vh", background:"#15225A", padding:"16px 16px 50px" }}>
      <style>{css}</style>
      <div style={{ maxWidth:760, margin:"0 auto" }}>{children}</div>
    </div>
  );
  const backBtn = (label, onClick) => <button onClick={onClick} style={{ border:"none", background:"none", color:"#E4BF6C", fontWeight:800, fontSize:14, cursor:"pointer", fontFamily:"inherit", padding:0, marginBottom:12 }}>← {label}</button>;

  if (level === "deck") return shell(<>
    {backBtn("Back to the map", backToMap)}
    <iframe title={MC_DECK.title} src={`/decks/extra/${MC_DECK.file}.html`} allowFullScreen frameBorder="0" style={{ width:"100%", aspectRatio:"16 / 10", display:"block", borderRadius:16, background:"#100E35", marginBottom:14 }} />
    <SubmitBtn onClick={() => finishAndBack("deck")(100)}>I finished the presentation</SubmitBtn>
  </>);
  if (level === "game") return shell(<>{backBtn("Back to the map", backToMap)}<MasterclassPhraseGame onDone={finishAndBack("game")} /></>);
  if (level === "speaking") return shell(<>{backBtn("Back to the map", backToMap)}<MasterclassSpeaking onDone={finishAndBack("speaking")} /></>);

  const count = MASTERCLASS_LEVELS.filter(l => done[l.key] != null).length;
  return shell(<>
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:12 }}>
      {onBack ? backBtn("My Courses", onBack) : <span />}
      {!onBack && <button onClick={logout} style={{ border:"none", background:"none", color:"#E4BF6C", fontWeight:700, fontSize:13, cursor:"pointer", fontFamily:"inherit" }}>Logout</button>}
    </div>
    <div style={{ color:"white", marginBottom:16 }}>
      <span className="da-float" aria-hidden="true" style={{ fontSize:40 }}>🏆</span>
      <h1 style={{ fontSize:28, fontWeight:800, margin:"4px 0" }}>IELTS<span style={{ color:"#E4BF6C" }}>8</span> Masterclass</h1>
      <div style={{ fontSize:14, opacity:.85 }}>{count === MASTERCLASS_LEVELS.length ? "🎉 All levels complete. Well done!" : `${count} of ${MASTERCLASS_LEVELS.length} levels complete`}</div>
      <div style={{ height:8, borderRadius:8, background:"rgba(255,255,255,.15)", marginTop:10 }}><div style={{ height:"100%", width:`${count/MASTERCLASS_LEVELS.length*100}%`, borderRadius:8, background:"#C9973A", transition:"width .3s" }} /></div>
    </div>
    {MASTERCLASS_LEVELS.map((l, i) => (
      <button key={l.key} onClick={() => { setLevel(l.key); window.scrollTo(0,0); }} style={{ display:"flex", alignItems:"center", gap:14, width:"100%", textAlign:"left", background:"white", border:"none", borderRadius:16, padding:"13px 16px", marginBottom:10, cursor:"pointer", fontFamily:"inherit", color:"#15225A" }}>
        <span aria-hidden="true" style={{ width:44, height:44, borderRadius:14, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", fontSize:22, background:done[l.key]!=null?"#FBF5E6":"#F1EFFC" }}>{l.icon}</span>
        <span style={{ flex:1, minWidth:0 }}>
          <span style={{ display:"block", fontWeight:800, fontSize:14.5 }}>Level {i+1}: {l.title}</span>
          <span style={{ display:"block", fontSize:12.5, color:"#5D5A8C", marginTop:2 }}>{l.sub}{done[l.key]!=null ? ` · Best ${done[l.key]}%` : ""}</span>
        </span>
        <span style={{ flexShrink:0, fontSize:13 }}>{done[l.key]!=null ? stars(done[l.key]) : <span aria-hidden="true" style={{ color:"#5F4FD9", fontSize:18 }}>›</span>}</span>
      </button>
    ))}
  </>);
}

function SkeletonsPage() {
  const [task, setTask] = useState("Task 1");
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"8px 0 40px" }}>
      <h2 style={{ fontSize:24, fontWeight:800, margin:"0 0 12px" }}>{t("Essay Skeletons")}</h2>
      <div style={{ display:"flex", gap:8, marginBottom:16 }}>
        {["Task 1","Task 2"].map(t => <button key={t} aria-pressed={task===t} onClick={() => setTask(t)} style={{ padding:"7px 16px", borderRadius:999, border:"none", cursor:"pointer", fontWeight:700, fontSize:13, background:task===t?"#5F4FD9":"#F1EFFC", color:task===t?"white":"#3D318F" }}>{t}</button>)}
      </div>
      {Object.values(SKELETONS).filter(s => s.task === task).map(sk => (
        <div key={sk.title} style={{ border:"1px solid #ECEBF3", borderRadius:18, padding:16, marginBottom:14 }}><SkeletonCard sk={sk} /></div>
      ))}
    </div>
  );
}

const skeletonOf = (lesson) => SKELETONS[LESSON_SKELETON[lesson.id]];
const skeletonOutline = (sk) => sk ? sk.paragraphs.map(p => `${p.label}: ${p.frame}`).join("\n") : "";

async function requestAiCheck({ type, prompt, text, skeleton }) {
  const res = await fetch("/api/check-writing", {
    method:"POST",
    headers:{ "Content-Type":"application/json", Authorization:`Bearer ${await auth.currentUser.getIdToken()}` },
    body:JSON.stringify({ type, prompt, text, skeleton }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "The AI check is not available");
  return data;
}

// The band, criteria and vocabulary check returned by the AI.
function AiReport({ ai }) {
  const v = ai.vocabulary || {};
  const head = { fontSize:13, fontWeight:800, margin:"16px 0 7px" };
  return (
    <div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(112px,1fr))", gap:8 }}>
        <div style={{ background:"#6A5BD6", color:"white", borderRadius:14, padding:"12px 10px", textAlign:"center" }}>
          <div style={{ fontSize:28, fontWeight:800, lineHeight:1.1 }}>{Number(ai.overall).toFixed(1)}</div>
          <div style={{ fontSize:11.5, fontWeight:600 }}>{t("Estimated band")}</div>
        </div>
        {ai.criteria.map(c => (
          <div key={c.key} style={{ background:"#F7F7FB", borderRadius:14, padding:"12px 10px", textAlign:"center" }}>
            <div style={{ fontSize:22, fontWeight:800, lineHeight:1.1 }}>{Number(c.band).toFixed(1)}</div>
            <div style={{ fontSize:11, color:"#6E6C8A", fontWeight:600, marginTop:2 }}>{c.label}</div>
          </div>
        ))}
      </div>
      <div style={{ fontSize:11.5, color:"#8B8AA6", marginTop:6 }}>{t("AI estimate for practice, not an official IELTS score.")}</div>
      <ul style={{ margin:"10px 0 0", paddingLeft:18, fontSize:13.5, lineHeight:1.6 }}>{ai.criteria.map(c => <li key={c.key}><b>{c.label}:</b> {c.note}</li>)}</ul>
      <div style={head}>{t("Skeleton check")}</div>
      <div style={{ fontSize:13.5, lineHeight:1.6 }}>{ai.skeleton_check}</div>
      {ai.top_fixes?.length > 0 && <>
        <div style={head}>{t("Fix these first")}</div>
        {ai.top_fixes.map((f,i) => (
          <div key={i} style={{ background:"#F7F7FB", borderRadius:12, padding:"9px 12px", marginBottom:6, fontSize:13.5, lineHeight:1.5 }}>
            <div style={{ color:"#B23A3A" }}>✗ {f.original}</div><div style={{ color:"#2F7D4A" }}>✓ {f.better}</div><div style={{ color:"#6E6C8A", fontSize:12.5 }}>{f.why}</div>
          </div>
        ))}
      </>}
      <div style={head}>Vocabulary check {v.level && <span style={{ fontSize:12, color:"#4F41B8", background:"#ECE9FB", borderRadius:999, padding:"2px 9px", marginLeft:4 }}>{v.level}</span>}</div>
      {v.wrong_words?.map((w,i) => <div key={i} style={{ fontSize:13.5, marginBottom:3 }}><span style={{ color:"#B23A3A" }}>✗ {w.original}</span> <span style={{ color:"#2F7D4A" }}>✓ {w.correct}</span></div>)}
      {v.upgrades?.map((u,i) => <div key={i} style={{ fontSize:13.5, marginBottom:3 }}>{u.original} <span aria-hidden="true">→</span> <b style={{ color:"#4F41B8" }}>{u.better}</b></div>)}
      {v.repeated?.map((r,i) => <div key={i} style={{ fontSize:13.5, marginBottom:3 }}>{t("Repeated:")} <b>{r.word}</b>. {t("Try")} {r.alternatives.join(", ")}.</div>)}
      {ai.strengths?.length > 0 && <>
        <div style={head}>{t("What you did well")}</div>
        <ul style={{ margin:0, paddingLeft:18, fontSize:13.5, lineHeight:1.6 }}>{ai.strengths.map((s,i) => <li key={i}>{s}</li>)}</ul>
      </>}
    </div>
  );
}

// Listening and Reading homework: answer the questions, Submit once, then see the score and review.
function HomeworkPage({ lesson, session, setPage, isAdmin, practice, onExit, onDone }) {
  const hw = practice || HOMEWORK[lesson.id];
  const label = practice ? (practice.label || "Practice") : "Homework";
  const exit = onExit || (() => setPage("lesson"));
  const script = hw.lines ? hw.lines.join(" ") : hw.script;
  const qs = hw.questions;
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [plays, setPlays] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
  useEffect(() => () => { if (canSpeak) window.speechSynthesis.cancel(); }, [canSpeak]);

  const play = () => {
    const voices = window.speechSynthesis.getVoices().filter(v => v.lang.startsWith("en"));
    voices.sort((x, y) => (y.lang === "en-GB") - (x.lang === "en-GB"));
    const parts = hw.lines || [hw.script];
    window.speechSynthesis.cancel();
    parts.forEach((line, i) => {
      const u = new SpeechSynthesisUtterance(line);
      const voice = voices[i % 2] || voices[0];
      if (voice) u.voice = voice;
      u.lang = voice?.lang || "en-GB";
      u.rate = 0.92;
      // With only one English voice, a lower pitch marks the second speaker.
      if (i % 2 && voices.length < 2) u.pitch = 0.7;
      if (i === parts.length - 1) u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
    });
    setSpeaking(true); setPlays(p => p + 1);
  };

  const answered = qs.filter((q,i) => isAnswered(q, answers[i])).length;
  const submit = async () => {
    const correct = qs.filter((q,i) => isCorrect(q, answers[i]));
    const score = correct.reduce((s,q) => s + (q.points||10), 0);
    const total = qs.reduce((s,q) => s + (q.points||10), 0);
    setSaving(true);
    try {
      if (!isAdmin && !practice) {
        await FB.setSubmission(session.email, lesson.id, { type:hw.kind, score, total, correct:correct.length, count:qs.length, submittedAt:new Date().toISOString() });
        const cur = await FB.getProgress(session.email);
        const prev = cur[lesson.id] || {};
        await FB.setProgress(session.email, { [lesson.id]: { ...prev, assignmentDone:true, points:(prev.points||0) + (prev.assignmentDone ? 0 : 20) } });
      }
      setResult({ score, total, correct:correct.length });
      if (onDone) onDone(Math.round(score / total * 100));
      if (canSpeak) window.speechSynthesis.cancel();
      window.scrollTo(0,0);
    } catch (e) { alert("Could not submit: " + e.message); }
    setSaving(false);
  };
  const retake = () => { setAnswers({}); setResult(null); setPlays(0); window.scrollTo(0,0); };
  const showScript = hw.kind === "listening" && (result || !canSpeak);

  return (
    <div style={{ minHeight:"100vh", background:"#F7F7FB" }}>
      <div style={{ position:"sticky", top:0, zIndex:10, background:"white", borderBottom:"1px solid #ECEBF3", padding:"12px 16px", display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={exit} style={{ padding:"7px 14px", borderRadius:999, border:"1px solid #E7E6F0", background:"white", cursor:"pointer", fontWeight:700, fontSize:13 }}>{t("← Exit")}</button>
        <div style={{ flex:1, minWidth:0, fontWeight:800, fontSize:14, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{label}: {hw.title}</div>
        {!result && <div style={{ fontSize:13, fontWeight:700, color:"#6E6C8A", flexShrink:0 }}>{answered}/{qs.length}</div>}
      </div>
      <div style={{ maxWidth:720, margin:"0 auto", padding:"18px 16px 60px" }}>
        {result && (
          <div style={{ background:"#6A5BD6", color:"white", borderRadius:20, padding:"20px 24px", marginBottom:14 }}>
            <div style={{ fontSize:13, fontWeight:700, opacity:.9 }}>{label} submitted</div>
            <div style={{ fontSize:36, fontWeight:800, margin:"2px 0" }}>{Math.round(result.score/result.total*100)}%</div>
            <div style={{ fontSize:14 }}>{result.correct} of {qs.length} correct</div>
            <div style={{ display:"flex", gap:10, marginTop:12, flexWrap:"wrap" }}>
              <button onClick={exit} style={{ padding:"10px 18px", borderRadius:12, border:"none", background:"white", color:"#14123F", fontWeight:800, cursor:"pointer" }}>{onExit ? t("Back to the map") : t("Back to lesson")} →</button>
              <button onClick={retake} style={{ padding:"10px 18px", borderRadius:12, border:"1px solid rgba(255,255,255,.6)", background:"transparent", color:"white", fontWeight:700, cursor:"pointer" }}>{t("Try again")}</button>
            </div>
          </div>
        )}
        <div style={{ background:"white", borderRadius:16, border:"1px solid #ECEBF3", padding:"16px 18px", marginBottom:12 }}>
          <div style={{ fontSize:12, fontWeight:800, color:"#5F4FD9", textTransform:"uppercase", letterSpacing:".04em", marginBottom:4 }}>{hw.kind}</div>
          <div style={{ fontSize:14, lineHeight:1.55, marginBottom:10 }}>{hw.intro}</div>
          {hw.figure && <div style={{ marginBottom:10 }}>{hw.figure}</div>}
          {hw.passage && <div style={{ fontSize:14.5, lineHeight:1.75, whiteSpace:"pre-line" }}>{hw.passage}</div>}
          {hw.kind === "listening" && canSpeak && !result && (
            <div style={{ display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
              <SubmitBtn disabled={speaking || plays >= 2} onClick={play}>{speaking ? t("Playing...") : plays === 0 ? t("▶ Play the recording") : plays === 1 ? t("▶ Play again") : t("No plays left")}</SubmitBtn>
              <span style={{ fontSize:12.5, color:"#6E6C8A" }}>{2 - plays} of 2 plays left. The real test plays once.</span>
            </div>
          )}
          {showScript && <div style={{ fontSize:13.5, lineHeight:1.7, color:"#55536F", background:"#F7F7FB", borderRadius:12, padding:"10px 14px", marginTop:6 }}><b>{t("Script:")}</b> {script}</div>}
        </div>
        {qs.map((q,i) => (
          <div key={i} style={{ background:"white", borderRadius:16, padding:"15px 18px", marginBottom:10, border:"1px solid #ECEBF3" }}>
            <div style={{ fontSize:14.5, fontWeight:700, lineHeight:1.45, marginBottom:10 }}>{i+1}. {q.q}</div>
            <QuestionInput q={q} value={answers[i]} reviewed={!!result} onChange={v => setAnswers(a => ({ ...a, [i]: v }))} />
          </div>
        ))}
        {!result && <button onClick={submit} disabled={saving || answered < qs.length} style={{ width:"100%", padding:14, borderRadius:14, border:"none", fontWeight:800, fontSize:15, background:answered<qs.length?"#E7E6F0":"#5F4FD9", color:answered<qs.length?"#8B8AA6":"white", cursor:answered<qs.length?"not-allowed":"pointer" }}>
          {saving ? t("Submitting...") : answered < qs.length ? t("Answer all questions to submit ({n} left)", { n: qs.length-answered }) : t("Submit")}
        </button>}
      </div>
    </div>
  );
}

// One row per lesson with the result of each submitted step. Used on Grades and in the admin panel.
function ResultsTable({ modules, progress, submissions }) {
  const cell = { padding:"10px 8px", fontSize:12.5, borderTop:"1px solid #F0EFF6", textAlign:"center", whiteSpace:"nowrap" };
  const yes = <span style={{ color:"#3F9C5B", fontWeight:800 }}>✓</span>;
  const none = <span style={{ color:"#C9C8D8" }}>·</span>;
  return (modules||[]).map(m => (
    <div key={m.id} style={{ background:"white", borderRadius:16, border:"1px solid #ECEBF3", marginBottom:12, overflowX:"auto" }}>
      <div style={{ fontWeight:800, fontSize:13.5, padding:"12px 14px" }}>{m.title}</div>
      <table style={{ width:"100%", borderCollapse:"collapse", minWidth:580 }}>
        <thead><tr style={{ color:"#8B8AA6", fontSize:11, textTransform:"uppercase", letterSpacing:".04em" }}>
          <th style={{ textAlign:"left", padding:"0 14px 8px", fontWeight:700 }}>{t("Lesson")}</th>
          {["Video","Slides","Test","Task","Words","Points"].map(h => <th key={h} style={{ padding:"0 8px 8px", fontWeight:700 }}>{t(h)}</th>)}
        </tr></thead>
        <tbody>
          {m.lessons.map(l => {
            const lp = progress[l.id] || {};
            const st = lp.steps || {};
            const sub = (submissions||{})[l.id];
            return (
              <tr key={l.id}>
                <td style={{ ...cell, textAlign:"left", padding:"10px 14px", whiteSpace:"normal", fontWeight:600 }}>{lp.quizDone && <span style={{ color:"#3F9C5B" }}>✓ </span>}{cleanTitle(l.title)}</td>
                <td style={cell}>{st.video ? (st.video.count ? `${st.video.correct}/${st.video.count}` : yes) : none}</td>
                <td style={cell}>{st.slides ? yes : none}</td>
                <td style={cell}>{st.test ? <b>{Math.round(st.test.best/st.test.total*100)}%</b> : lp.quizScore!=null ? `${lp.quizScore} pts` : none}</td>
                <td style={cell}>{sub?.ai ? <b>Band {sub.ai.overall}</b> : sub?.score != null ? <b>{Math.round(sub.score/sub.total*100)}%</b> : sub?.rubric?.overall != null ? <b>Band {sub.rubric.overall}</b> : (sub || lp.assignmentDone) ? yes : none}</td>
                <td style={cell}>{st.words ? <b>{Math.round((st.words.match + st.words.type + st.words.gaps) / 3)}%</b> : none}</td>
                <td style={{ ...cell, fontWeight:700 }}>{lp.points || 0}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  ));
}

function Dashboard({ session, modules }) {
  const [myP, setMyP] = useState({});
  const [subs, setSubs] = useState({});
  useEffect(() => {
    FB.getProgress(session.email).then(setMyP);
    FB.getSubmissions(session.email).then(setSubs);
  }, [session.email]);
  const allLessons = (modules||[]).flatMap(m=>m.lessons);
  const totalPts = allLessons.reduce((s,l)=>s+(myP[l.id]?.points||0),0);
  const done = allLessons.filter(l=>myP[l.id]?.quizDone).length;
  const tests = allLessons.map(l=>myP[l.id]?.steps?.test).filter(Boolean);
  const avg = tests.length ? Math.round(tests.reduce((s,t)=>s+t.best/t.total,0)/tests.length*100) : null;
  return (
    <div style={{ maxWidth:980, margin:"0 auto", padding:"8px 0 40px" }}>
      <h2 style={{ fontSize:24, fontWeight:800, margin:"0 0 14px" }}>{t("Grades")}</h2>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(140px, 1fr))", gap:12, marginBottom:18 }}>
        {[["Points",totalPts],["Lessons done",`${done}/${allLessons.length}`],["Average test",avg==null?t("None yet"):`${avg}%`]].map(([l,v])=>(
          <div key={l} style={{ background:"#F7F7FB", borderRadius:16, padding:"14px 16px" }}>
            <div style={{ fontSize:12, color:"#6E6C8A", fontWeight:600 }}>{t(l)}</div>
            <div style={{ fontSize:22, fontWeight:800, marginTop:2 }}>{v}</div>
          </div>
        ))}
      </div>
      <ResultsTable modules={modules} progress={myP} submissions={subs} />
    </div>
  );
}

// Every written and speaking task of the course in one list.
function AssignmentsPage({ session, modules, setPage, setCurrentLesson }) {
  const [myP, setMyP] = useState({});
  const [subs, setSubs] = useState({});
  useEffect(() => {
    FB.getProgress(session.email).then(setMyP);
    FB.getSubmissions(session.email).then(setSubs);
  }, [session.email]);
  const list = (modules||[]).flatMap(m=>m.lessons).filter(l=>l.assignment);
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"8px 0 40px" }}>
      <h2 style={{ fontSize:24, fontWeight:800, margin:"0 0 14px" }}>{t("Assignments")}</h2>
      {list.map(l => {
        const d = assignmentDone(l, myP[l.id]||{}, subs[l.id]);
        const band = subs[l.id]?.ai?.overall ?? subs[l.id]?.rubric?.overall;
        return (
          <button key={l.id} onClick={() => { setCurrentLesson(l); setPage("assignment"); }}
            style={{ display:"flex", alignItems:"center", gap:12, width:"100%", textAlign:"left", background:"#F7F7FB", border:"none", borderRadius:16, padding:"13px 16px", marginBottom:10, cursor:"pointer", fontFamily:"inherit", color:"inherit" }}>
            <span style={{ width:36, height:36, borderRadius:12, flexShrink:0, display:"flex", alignItems:"center", justifyContent:"center", background:d?"#E2F2E6":"white", color:d?"#3F9C5B":"#8B8AA6", fontWeight:800 }}>{d?"✓":"✎"}</span>
            <span style={{ flex:1, minWidth:0 }}>
              <span style={{ display:"block", fontWeight:700, fontSize:14 }}>{cleanTitle(l.title)}</span>
              <span style={{ display:"block", fontSize:12, color:"#8B8AA6", marginTop:2, textTransform:"capitalize" }}>{HOMEWORK[l.id]?.kind || l.assignment.type}{d?` · ${t("submitted")}`:` · ${t("not submitted")}`}{band!=null?` · Band ${band}`:""}{subs[l.id]?.score!=null?` · ${Math.round(subs[l.id].score/subs[l.id].total*100)}%`:""}</span>
            </span>
            <span aria-hidden="true" style={{ color:"#8B8AA6", fontSize:18 }}>›</span>
          </button>
        );
      })}
    </div>
  );
}

// ══════════════════════════════════════════
// LEADERBOARD
// ══════════════════════════════════════════
// Repeating diagonal IELTS8 watermark overlay (non-interactive).
function Watermark() {
  return (
    <div aria-hidden="true" style={{ position:"absolute", inset:0, pointerEvents:"none", overflow:"hidden", display:"flex", flexWrap:"wrap", alignContent:"center", justifyContent:"center", transform:"rotate(-26deg) scale(1.45)", opacity:0.16 }}>
      {Array.from({length:80}).map((_,i)=>(
        <span key={i} style={{ fontSize:20, fontWeight:900, color:"#0d2540", margin:"10px 16px", whiteSpace:"nowrap", letterSpacing:"3px" }}>IELTS8</span>
      ))}
    </div>
  );
}

// Shared certificate viewer (works for data-URL images/PDFs that browsers block in a new tab).
// canDownload → teacher only; students get view-only.
function CertModal({ cert, onClose, canDownload }) {
  if (!cert) return null;
  const isImg = cert.startsWith("data:image") || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(cert);
  const isPdf = cert.startsWith("data:application/pdf") || /\.pdf(\?|$)/i.test(cert);
  const blockSave = (e) => { if (!canDownload) e.preventDefault(); };
  return (
    <div onClick={onClose} style={{ position:"fixed", inset:0, background:"rgba(0,0,0,.72)", zIndex:500, display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
      <div onClick={e=>e.stopPropagation()} style={{ background:"white", borderRadius:16, padding:14, maxWidth:"92vw", maxHeight:"90vh", overflow:"auto", boxShadow:"0 20px 60px rgba(0,0,0,.4)" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:10 }}>
          <div style={{ fontWeight:800, fontSize:14, color:"#0a0a0a" }}>{t("🎓 IELTS certificate")}</div>
          <div style={{ display:"flex", gap:8 }}>
            {canDownload && <a href={cert} download="ielts-certificate" style={{ fontSize:12, fontWeight:700, color:"#5F4FD9", textDecoration:"none", padding:"6px 10px", border:"1px solid #dbe6f3", borderRadius:8 }}>Скачать</a>}
            <button onClick={onClose} style={{ fontSize:12, fontWeight:700, color:"#666", border:"1px solid #e5e5e5", borderRadius:8, background:"white", padding:"6px 12px", cursor:"pointer" }}>Закрыть ✕</button>
          </div>
        </div>
        <div style={{ position:"relative", display:"inline-block", lineHeight:0 }}>
          {isImg
            ? <img src={cert} alt="certificate" onContextMenu={blockSave} draggable={false} style={{ maxWidth:"88vw", maxHeight:"78vh", display:"block", borderRadius:8, userSelect:"none" }} />
            : isPdf
              ? <iframe src={cert} title="certificate" style={{ width:"80vw", height:"78vh", border:"none", borderRadius:8, display:"block" }} />
              : <a href={cert} target="_blank" rel="noreferrer" style={{ fontSize:14, color:"#5F4FD9", fontWeight:700, lineHeight:1.4 }}>Открыть сертификат ↗</a>}
          {(isImg || isPdf) && <Watermark />}
        </div>
      </div>
    </div>
  );
}

function Leaderboard({ session, setPage }) {
  const [rankings, setRankings] = useState([]);
  const [certView, setCertView] = useState(null);
  const openCert = (cert) => {
    if (!cert) return;
    if (cert.startsWith("data:")) setCertView(cert);   // data URLs can't open in a new tab
    else window.open(cert, "_blank", "noreferrer");
  };
  useEffect(() => {
    const load = async () => {
      const [students, allProgress] = await Promise.all([FB.getStudents(), FB.getAllProgress()]);
      const r = Object.entries(students).map(([email,info])=>({
        email, name:info.name,
        band: (info.ielts && info.ielts.band != null) ? info.ielts.band : null,
        cert: (info.ielts && info.ielts.cert) ? info.ielts.cert : "",
        pts: Object.values(allProgress[email]||{}).reduce((s,v)=>s+(v.points||0),0),
        done: Object.values(allProgress[email]||{}).filter(v=>v.quizDone).length
      })).sort((a,b)=> (b.band||0)-(a.band||0) || b.pts-a.pts);
      setRankings(r);
    };
    load();
  }, []);

  const medals = ["🥇","🥈","🥉"];
  return (
    <div style={{ minHeight:"100vh", background:"#fafafa", fontFamily:"inherit" }}>
      <div style={{ background:"white", borderBottom:"1px solid #e5e5e5", padding:"10px 16px", display:"flex", gap:10, alignItems:"center" }}>
        <button onClick={() => setPage("course")} style={{ padding:"5px 11px", borderRadius:999, border:"1px solid #e5e5e5", background:"white", color:"#0a0a0a", cursor:"pointer", fontWeight:600, fontSize:12 }}>{t("← Back")}</button>
        <div style={{ fontWeight:700, fontSize:14 }}>{t("Leaderboard")}</div>
      </div>
      <div style={{ maxWidth:560, margin:"0 auto", padding:"16px 14px" }}>
        <div style={{ background:"#0a0a0a", borderRadius:12, padding:"14px 16px", color:"white", marginBottom:14 }}>
          <div style={{ fontSize:14, fontWeight:700, letterSpacing:"0.2px" }}>{t("Top Students")}</div>
          <div style={{ fontSize:11, opacity:0.7, marginTop:2 }}>{t("Ranked by IELTS result, then points")}</div>
        </div>
        {rankings.map((r,i)=>{
          const isMe = r.email===session.email;
          return (
            <div key={r.email} style={{ display:"flex", alignItems:"center", gap:12, background:"white", borderRadius:10, padding:"10px 14px", marginBottom:6, border:`1px solid ${isMe?"#0a0a0a":"#e5e5e5"}` }}>
              <div style={{ fontSize:i<3?20:13, fontWeight:700, width:28, textAlign:"center", color:"#0a0a0a" }}>{medals[i]||`#${i+1}`}</div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontWeight:600, fontSize:13 }}>{r.name}{isMe?" · You":""}</div>
                <div style={{ fontSize:11, color:"#888", display:"flex", alignItems:"center", gap:6 }}>
                  <span>{r.done} lessons · {r.pts} pts</span>
                  {r.cert && (
                    (r.cert.startsWith("data:image") || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(r.cert))
                      ? <img src={r.cert} alt="cert" onClick={()=>openCert(r.cert)} style={{ height:26, width:34, objectFit:"cover", borderRadius:5, border:"1px solid #dbe6f3", cursor:"pointer" }} />
                      : <button onClick={()=>openCert(r.cert)} style={{ color:"#5F4FD9", fontWeight:700, background:"none", border:"none", cursor:"pointer", fontSize:11, padding:0 }}>🎓 cert</button>
                  )}
                </div>
              </div>
              <div style={{ textAlign:"right", minWidth:52 }}>
                {r.band != null
                  ? <><div style={{ fontSize:18, fontWeight:800, color:"#1E7A4F" }}>{fmtBand(r.band)}</div><div style={{ fontSize:9, color:"#888", letterSpacing:"0.3px", textTransform:"uppercase" }}>IELTS</div></>
                  : <><div style={{ fontSize:16, fontWeight:800, color:"#0a0a0a" }}>{r.pts}</div><div style={{ fontSize:10, color:"#888" }}>{t("pts")}</div></>}
              </div>
            </div>
          );
        })}
        <CertModal cert={certView} onClose={()=>setCertView(null)} canDownload={session.email === ADMIN_EMAIL} />
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// COURSE SCHEDULE / TRACKER
// ══════════════════════════════════════════
const COURSE_TOTAL = 25; // 20 lessons + 5 mock tests; default lesson count (overridable per student via cfg.total)
// weekday chips (label, JS getDay value: Sun=0..Sat=6)
const WEEKDAYS = [["Пн",1],["Вт",2],["Ср",3],["Чт",4],["Пт",5],["Сб",6],["Вс",0]];
// quick frequency presets → weekday sets
const FREQ_PRESETS = { 2:[2,4], 3:[1,3,5], 5:[1,2,3,4,5] };
const matchesPreset = (days, p) => {
  const a = [...(days||[])].sort((x,y)=>x-y), b = [...FREQ_PRESETS[p]].sort((x,y)=>x-y);
  return a.length===b.length && a.every((x,i)=>x===b[i]);
};
const MONTH_RU = ["Янв","Фев","Мар","Апр","Май","Июн","Июл","Авг","Сен","Окт","Ноя","Дек"];
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const parseISO = (iso) => new Date(iso + "T00:00:00");
const fmtDay = (iso) => parseISO(iso).toLocaleDateString("ru-RU", { day:"numeric", month:"short", year:"numeric" });

// Generate the lesson dates (25 by default) from a schedule config, skipping cancelled days
// (so the course simply shifts later — no lesson is lost).
function courseSchedule(cfg) {
  if (!cfg || !cfg.courseStart || !Array.isArray(cfg.days) || !cfg.days.length) return null;
  const total = Math.max(1, Math.min(200, cfg.total || COURSE_TOTAL));
  const cancelled = new Set(cfg.cancellations || []);
  const lessons = [];
  const d = parseISO(cfg.courseStart);
  let guard = 0;
  while (lessons.length < total && guard < 4000) {
    guard++;
    if (cfg.days.includes(d.getDay())) {
      const iso = isoDate(d);
      if (!cancelled.has(iso)) lessons.push({ n: lessons.length + 1, date: iso });
    }
    d.setDate(d.getDate() + 1);
  }
  return {
    total,
    startISO: cfg.courseStart,
    endISO: lessons.length ? lessons[lessons.length - 1].date : cfg.courseStart,
    lessons,
    cancelledDates: [...cancelled],
    perWeek: cfg.perWeek,
    days: cfg.days,
  };
}

// Calendar view of the course. editable → teacher can click future lessons to cancel.
function CourseTracker({ cfg, editable, onToggleCancel }) {
  const sch = courseSchedule(cfg);
  if (!sch) return <div style={{ fontSize:12, color:"#888" }}>Расписание не задано.</div>;
  const today = isoDate(new Date());
  const lessonByDate = {}; sch.lessons.forEach(l => { lessonByDate[l.date] = l; });
  const cancelled = new Set(sch.cancelledDates);
  const freeLeft = Math.max(0, 3 - sch.cancelledDates.length);

  const start = parseISO(sch.startISO), end = parseISO(sch.endISO);
  const months = [];
  let c = new Date(start.getFullYear(), start.getMonth(), 1);
  const last = new Date(end.getFullYear(), end.getMonth(), 1);
  let g = 0;
  while (c <= last && g < 36) { months.push(new Date(c)); c.setMonth(c.getMonth() + 1); g++; }
  const chip = { fontSize:11.5, fontWeight:700, padding:"3px 10px", borderRadius:999, background:"#f0f3f8", color:"#0d2540" };

  return (
    <div>
      <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:8 }}>
        <span style={chip}>📅 {fmtDay(sch.startISO)} → {fmtDay(sch.endISO)}</span>
        <span style={chip}>{sch.total} уроков</span>
        <span style={chip}>{cfg.perWeek}×/нед</span>
        <span style={{ ...chip, background: freeLeft>0?"#e8f3ec":"#fdecec", color: freeLeft>0?"#1E7A4F":"#b3261e" }}>Бесплатных отмен: {freeLeft}/3</span>
      </div>
      <div style={{ fontSize:12, color:"#1E7A4F", marginBottom:12 }}>Вы можете без потерь отменить 3 дня — уроки не теряются, курс просто сдвигается на более поздний срок.</div>
      <div style={{ display:"flex", gap:16, flexWrap:"wrap" }}>
        {months.map((m, mi) => {
          const year = m.getFullYear(), mon = m.getMonth();
          const firstDow = (new Date(year, mon, 1).getDay() + 6) % 7; // Monday-first
          const daysIn = new Date(year, mon + 1, 0).getDate();
          const cells = [];
          for (let i = 0; i < firstDow; i++) cells.push(null);
          for (let d = 1; d <= daysIn; d++) cells.push(d);
          return (
            <div key={mi} style={{ width:206 }}>
              <div style={{ fontWeight:800, fontSize:12.5, marginBottom:6, color:"#0a0a0a" }}>{MONTH_RU[mon]} {year}</div>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:2 }}>
                {["Пн","Вт","Ср","Чт","Пт","Сб","Вс"].map(dn => <div key={dn} style={{ fontSize:9, color:"#aaa", textAlign:"center", fontWeight:700 }}>{dn}</div>)}
                {cells.map((d, ci) => {
                  if (d === null) return <div key={ci} />;
                  const iso = isoDate(new Date(year, mon, d));
                  const lesson = lessonByDate[iso];
                  const isCancelled = cancelled.has(iso);
                  const isToday = iso === today;
                  const isPast = iso < today;
                  let bg = "transparent", col = "#c7c7c7", deco = "none", weight = 500, title = "";
                  if (isCancelled) { bg = "#f3f4f6"; col = "#b0b0b0"; deco = "line-through"; title = "Отменён — можно вернуть"; }
                  else if (lesson) {
                    if (isToday) { bg = "#0a0a0a"; col = "white"; weight = 800; title = `${t("Lesson")} ${lesson.n} · ${t("today")}`; }
                    else if (isPast) { bg = "#e8f3ec"; col = "#1E7A4F"; weight = 800; title = `${t("Lesson")} ${lesson.n} · ${t("done")}`; }
                    else { bg = "#eaf2fb"; col = "#5F4FD9"; weight = 800; title = `${t("Lesson")} ${lesson.n}`; }
                  }
                  const canCancel = editable && lesson && !isPast && !isCancelled && freeLeft > 0;
                  const canRestore = editable && isCancelled;
                  const clickable = canCancel || canRestore;
                  return (
                    <div key={ci} title={title}
                      onClick={() => clickable && onToggleCancel(iso)}
                      style={{ height:24, borderRadius:6, background:bg, color:col, fontSize:11, fontWeight:weight, textDecoration:deco, display:"flex", alignItems:"center", justifyContent:"center", cursor: clickable ? "pointer" : "default" }}>
                      {d}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {editable && <div style={{ fontSize:11, color:"#888", marginTop:10 }}>Клик по будущему уроку — отменить (осталось {freeLeft}). Клик по отменённому — вернуть.</div>}
    </div>
  );
}

// Teacher panel to set / edit a student's schedule and cancel days.
function SchedulePanel({ email, info, refresh }) {
  const existing = info.schedule || null;
  const [editing, setEditing] = useState(!existing);
  const [start, setStart] = useState((existing && existing.courseStart) || isoDate(new Date()));
  const [days, setDays] = useState((existing && existing.days) || [1,3,5]);
  const [total, setTotal] = useState((existing && existing.total) || COURSE_TOTAL);
  const [saving, setSaving] = useState(false);

  const applyPreset = (p) => setDays(FREQ_PRESETS[p]);
  const toggleDay = (wd) => setDays(ds => ds.includes(wd) ? ds.filter(x => x !== wd) : [...ds, wd]);

  const save = async () => {
    if (!start || !days.length) { alert("Укажите дату старта и хотя бы один день."); return; }
    const t = Math.max(1, Math.min(200, parseInt(total, 10) || COURSE_TOTAL));
    setSaving(true);
    const schedule = { courseStart: start, perWeek: days.length, total: t, days: [...days].sort((a,b)=>a-b), cancellations: (existing && existing.cancellations) || [] };
    await FB.updateStudent(email, { schedule });
    setSaving(false); setEditing(false); refresh();
  };

  const toggleCancel = async (iso) => {
    const cfg = info.schedule; if (!cfg) return;
    const list = cfg.cancellations || [];
    let next;
    if (list.includes(iso)) next = list.filter(x => x !== iso);
    else { if (list.length >= 3) { alert("Достигнут лимит: 3 бесплатные отмены."); return; } next = [...list, iso]; }
    await FB.updateStudent(email, { schedule: { ...cfg, cancellations: next } });
    refresh();
  };

  const fld = { padding:"8px 10px", borderRadius:8, border:"1px solid #dbe0e8", fontSize:13, outline:"none" };

  if (editing || !existing) {
    return (
      <div>
        <div style={{ display:"flex", gap:14, flexWrap:"wrap", alignItems:"flex-end", marginBottom:12 }}>
          <label style={{ fontSize:11, fontWeight:700, color:"#555" }}>Начало курса<br/>
            <input type="date" value={start} onChange={e=>setStart(e.target.value)} style={{ ...fld, marginTop:4 }} />
          </label>
          <label style={{ fontSize:11, fontWeight:700, color:"#555" }}>Всего уроков<br/>
            <input type="number" min="1" max="200" value={total} onChange={e=>setTotal(e.target.value)} style={{ ...fld, marginTop:4, width:80 }} />
          </label>
          <div>
            <div style={{ fontSize:11, fontWeight:700, color:"#555", marginBottom:4 }}>Частота (пресет)</div>
            <div style={{ display:"inline-flex", border:"1px solid #dbe0e8", borderRadius:8, overflow:"hidden" }}>
              {[2,3,5].map(p => {
                const on = matchesPreset(days, p);
                return <button key={p} onClick={()=>applyPreset(p)} style={{ padding:"8px 14px", border:"none", borderRight:"1px solid #eef1f6", cursor:"pointer", fontWeight:800, fontSize:13, background:on?"#5F4FD9":"white", color:on?"white":"#555" }}>{p}×</button>;
              })}
              <span style={{ padding:"8px 14px", fontWeight:800, fontSize:13, background: (!matchesPreset(days,2)&&!matchesPreset(days,3)&&!matchesPreset(days,5))?"#5F4FD9":"white", color:(!matchesPreset(days,2)&&!matchesPreset(days,3)&&!matchesPreset(days,5))?"white":"#999" }}>Свой</span>
            </div>
          </div>
        </div>
        <div style={{ fontSize:11, fontWeight:700, color:"#555", marginBottom:6 }}>Дни занятий — выбери любые ({days.length}×/нед)</div>
        <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:12 }}>
          {WEEKDAYS.map(([lbl, wd]) => {
            const on = days.includes(wd);
            return <button key={wd} onClick={()=>toggleDay(wd)} style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${on?"#5F4FD9":"#dbe6f3"}`, background:on?"#5F4FD9":"white", color:on?"white":"#0d2540", fontWeight:700, fontSize:12.5, cursor:"pointer" }}>{lbl}</button>;
          })}
        </div>
        <div style={{ display:"flex", gap:8 }}>
          <button onClick={save} disabled={saving} style={{ padding:"9px 18px", borderRadius:9, border:"none", background:"#0a0a0a", color:"white", fontWeight:800, fontSize:13, cursor:"pointer", opacity:saving?0.6:1 }}>{saving?"Сохранение…":"Сохранить расписание"}</button>
          {existing && <button onClick={()=>setEditing(false)} style={{ padding:"9px 16px", borderRadius:9, border:"1px solid #dbe0e8", background:"white", color:"#555", fontWeight:700, fontSize:13, cursor:"pointer" }}>Отмена</button>}
        </div>
      </div>
    );
  }

  return (
    <div>
      <CourseTracker cfg={info.schedule} editable onToggleCancel={toggleCancel} />
      <button onClick={()=>setEditing(true)} style={{ marginTop:12, padding:"7px 14px", borderRadius:9, border:"1px solid #dbe0e8", background:"white", color:"#0a0a0a", fontWeight:700, fontSize:12.5, cursor:"pointer" }}>✎ Изменить расписание</button>
    </div>
  );
}

// Teacher panel to set a student's final IELTS band and attach a certificate.
function ResultPanel({ email, info, refresh }) {
  const cur = info.ielts || null;
  const [band, setBand] = useState((cur && cur.band) || 7);
  const [cert, setCert] = useState((cur && cur.cert) || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (f.size > 900 * 1024) { setErr("Файл больше 900 КБ — вставьте ссылку (Google Drive) вместо загрузки."); return; }
    const reader = new FileReader();
    reader.onload = () => { setCert(String(reader.result)); setErr(""); };
    reader.readAsDataURL(f);
  };

  const save = async () => {
    setSaving(true);
    await FB.updateStudent(email, { ielts: { band, cert: cert || "", at: new Date().toISOString() } });
    setSaving(false); refresh();
  };
  const clear = async () => {
    if (!window.confirm("Убрать балл и сертификат у студента?")) return;
    await FB.updateStudent(email, { ielts: null });
    setBand(7); setCert(""); refresh();
  };

  const isImg = cert && (cert.startsWith("data:image") || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(cert));

  return (
    <div>
      <div style={{ fontSize:11, fontWeight:700, color:"#555", marginBottom:6 }}>Балл IELTS</div>
      <div style={{ display:"flex", gap:5, flexWrap:"wrap", marginBottom:12 }}>
        {BAND_OPTS.map(b => (
          <button key={b} onClick={()=>setBand(b)} style={{ padding:"7px 11px", borderRadius:8, border:`2px solid ${band===b?"#1E7A4F":"#dbe6f3"}`, background:band===b?"#1E7A4F":"white", color:band===b?"white":"#0a0a0a", fontWeight:800, fontSize:13, cursor:"pointer" }}>{fmtBand(b)}</button>
        ))}
      </div>
      <div style={{ fontSize:11, fontWeight:700, color:"#555", marginBottom:6 }}>Сертификат — файл (до 900 КБ) или ссылка</div>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"center", marginBottom:8 }}>
        <input type="file" accept="image/*,application/pdf" onChange={onFile} style={{ fontSize:12 }} />
        <span style={{ fontSize:11, color:"#999" }}>или</span>
        <input placeholder="https://… ссылка на сертификат" value={cert.startsWith("data:")?"":cert} onChange={e=>setCert(e.target.value)}
          style={{ flex:1, minWidth:180, padding:"8px 10px", borderRadius:8, border:"1px solid #dbe0e8", fontSize:13, outline:"none" }} />
      </div>
      {err && <div style={{ fontSize:11, color:"#b3261e", marginBottom:8 }}>{err}</div>}
      {cert && (
        <div style={{ marginBottom:10 }}>
          {isImg
            ? <img src={cert} alt="certificate" style={{ maxWidth:220, maxHeight:150, borderRadius:8, border:"1px solid #e5e5e5" }} />
            : <a href={cert} target="_blank" rel="noreferrer" style={{ fontSize:12.5, color:"#5F4FD9", fontWeight:700 }}>📄 Открыть сертификат ↗</a>}
        </div>
      )}
      <div style={{ display:"flex", gap:8 }}>
        <button onClick={save} disabled={saving} style={{ padding:"9px 18px", borderRadius:9, border:"none", background:"#1E7A4F", color:"white", fontWeight:800, fontSize:13, cursor:"pointer", opacity:saving?0.6:1 }}>{saving?"Сохранение…":"Сохранить результат"}</button>
        {cur && <button onClick={clear} style={{ padding:"9px 14px", borderRadius:9, border:"1px solid #f0c9c9", background:"white", color:"#b3261e", fontWeight:700, fontSize:13, cursor:"pointer" }}>Убрать</button>}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// ADMIN PANEL
// ══════════════════════════════════════════
function AdminPanel({ session, logout, setPage, modules }) {
  const [students, setStudents] = useState({});
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState("");
  const [allProgress, setAllProgress] = useState({});
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [modulesFor, setModulesFor] = useState(null); // email whose module panel is open
  const [scheduleFor, setScheduleFor] = useState(null); // email whose schedule panel is open
  const [resultFor, setResultFor] = useState(null); // email whose IELTS-result panel is open
  const [lessonsFor, setLessonsFor] = useState(null); // email whose lesson results are open
  const [lessonsSubs, setLessonsSubs] = useState({});
  const [workbookFor, setWorkbookFor] = useState(null); // email whose workbook is open
  const [workbookData, setWorkbookData] = useState(null);
  const [mocksFor, setMocksFor] = useState(null); // email whose mock test results are open
  const [mocksData, setMocksData] = useState(null);
  const [topicsFor, setTopicsFor] = useState(null); // email whose Topics progress is open
  const [topicsData, setTopicsData] = useState(undefined);
  const [reFor, setReFor] = useState(null); // email whose Real English progress is open
  const [reData, setReData] = useState(undefined);
  const [essaysFor, setEssaysFor] = useState(null); // email whose checked essays are open
  const [essaysData, setEssaysData] = useState(null);
  const [newStart, setNewStart] = useState(isoDate(new Date()));
  const [newDays, setNewDays] = useState([1,3,5]);
  const [newTotal, setNewTotal] = useState(COURSE_TOTAL);
  const mods = modules || [];

  const refresh = async () => {
    const [s, p] = await Promise.all([FB.getStudents(), FB.getAllProgress()]);
    setStudents(s); setAllProgress(p); setLoadingStudents(false);
  };

  useEffect(() => { refresh(); }, []);

  const applyAddPreset = (p) => setNewDays(FREQ_PRESETS[p]);
  const toggleAddDay = (wd) => setNewDays(ds => ds.includes(wd) ? ds.filter(x => x !== wd) : [...ds, wd]);

  const add = async () => {
    const e = newEmail.trim().toLowerCase(), n = newName.trim();
    if (!e||!n) { setMsg("⚠️ Fill both fields"); return; }
    if (!newStart || !newDays.length) { setMsg("⚠️ Set start date and lesson days"); return; }
    const existing = await FB.getStudent(e);
    if (existing) { setMsg("⚠️ Already exists"); return; }
    const t = Math.max(1, Math.min(200, parseInt(newTotal, 10) || COURSE_TOTAL));
    const schedule = { courseStart: newStart, perWeek: newDays.length, total: t, days: [...newDays].sort((a,b)=>a-b), cancellations: [] };
    await FB.setStudent(e, { name:n, status:"active", added:new Date().toISOString(), lastLogin:null, schedule });
    setNewEmail(""); setNewName(""); setMsg(`✅ ${n} added!`); refresh();
  };

  const toggle = async (email, status) => {
    await FB.updateStudent(email, { status: status==="active"?"revoked":"active" });
    refresh();
  };

  const toggleMasterclass = async (email, on) => {
    await FB.updateStudent(email, { plan: on ? null : "masterclass" });
    refresh();
  };

  const toggleSpeaking = async (email, on) => {
    await FB.updateStudent(email, { speaking: !on });
    refresh();
  };

  // Manually open/close a single module for a lagging student
  const toggleModule = async (email, moduleId, current) => {
    const list = Array.isArray(current) ? current : [];
    const next = list.includes(moduleId) ? list.filter(id => id !== moduleId) : [...list, moduleId];
    await FB.updateStudent(email, { unlockedModules: next });
    refresh();
  };

  const toggleLessons = async (email) => {
    if (lessonsFor === email) { setLessonsFor(null); return; }
    setLessonsSubs({}); setLessonsFor(email);
    setLessonsSubs(await FB.getSubmissions(email));
  };

  const toggleMocks = async (email) => {
    if (mocksFor === email) { setMocksFor(null); return; }
    setMocksData(null); setMocksFor(email);
    setMocksData(await FB.getMocks(email).catch(() => []));
  };

  const toggleEssays = async (email) => {
    if (essaysFor === email) { setEssaysFor(null); return; }
    setEssaysData(null); setEssaysFor(email);
    setEssaysData(await FB.getEssays(email).catch(() => []));
  };

  const toggleTopics = async (email) => {
    if (topicsFor === email) { setTopicsFor(null); return; }
    setTopicsData(undefined); setTopicsFor(email);
    setTopicsData(await FB.getTopics(email).catch(() => ({})));
  };

  const toggleRealEnglish = async (email) => {
    if (reFor === email) { setReFor(null); return; }
    setReData(undefined); setReFor(email);
    setReData(await FB.getRealEnglish(email).catch(() => null));
  };

  const toggleWorkbook = async (email) => {
    if (workbookFor === email) { setWorkbookFor(null); return; }
    setWorkbookData(null); setWorkbookFor(email);
    setWorkbookData((await FB.getWorkbook(email)) || { answers: "" });
  };

  const remove = async (email) => {
    if (!window.confirm(`Remove ${email}?`)) return;
    await FB.deleteStudent(email); refresh();
  };

  const list = Object.entries(students);

  return (
    <div style={{ minHeight:"100vh", background:"#fafafa", fontFamily:"inherit" }}>
      <div style={{ background:"white", borderBottom:"1px solid #e5e5e5", padding:"10px 14px", display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
        <Brand size={22} />
        <span style={{ fontSize:10, padding:"2px 8px", borderRadius:999, background:"#0a0a0a", color:"white", fontWeight:700, letterSpacing:"0.4px", textTransform:"uppercase" }}>Admin</span>
        <div style={{ flex:1 }} />
        <button onClick={()=>setPage("course")} style={nb("white","#0a0a0a")}>Course</button>
        <button onClick={()=>setPage("leaderboard")} style={nb("white","#0a0a0a")}>Board</button>
        <button onClick={logout} style={nb("white","#666")}>Logout</button>
      </div>
      <div style={{ maxWidth:720, margin:"0 auto", padding:"14px" }}>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit, minmax(110px, 1fr))", gap:10, marginBottom:14 }}>
          {[["Total",list.length],["Active",list.filter(([,v])=>v.status==="active").length],["🎓 Certified",list.filter(([,v])=>v.ielts && v.ielts.band!=null).length],["🎤 Speaking",list.filter(([,v])=>v.speaking).length]].map(([l,v])=>(
            <div key={l} style={{ background:"white", border:"1px solid #e5e5e5", borderRadius:10, padding:"12px 14px" }}>
              <div style={{ fontSize:11, color:"#888", letterSpacing:"0.3px", textTransform:"uppercase" }}>{l}</div>
              <div style={{ fontSize:20, fontWeight:800, color:"#0a0a0a", marginTop:2 }}>{v}</div>
            </div>
          ))}
        </div>

        <div style={{ background:"white", borderRadius:10, padding:"14px 16px", marginBottom:12, border:"1px solid #e5e5e5" }}>
          <div style={{ fontWeight:700, marginBottom:10, fontSize:12, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666" }}>Add Student</div>
          <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
            <input placeholder="Full name" value={newName} onChange={e=>setNewName(e.target.value)}
              style={{ flex:1, minWidth:130, padding:"9px 11px", borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, outline:"none" }} />
            <input placeholder="email@example.com" value={newEmail} onChange={e=>setNewEmail(e.target.value)} onKeyDown={e=>e.key==="Enter"&&add()}
              style={{ flex:2, minWidth:180, padding:"9px 11px", borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, outline:"none" }} />
          </div>

          {/* schedule for the new student */}
          <div style={{ display:"flex", gap:16, flexWrap:"wrap", alignItems:"flex-end", marginTop:10 }}>
            <label style={{ fontSize:11, fontWeight:700, color:"#666" }}>Начало курса<br/>
              <input type="date" value={newStart} onChange={e=>setNewStart(e.target.value)} style={{ marginTop:4, padding:"8px 10px", borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, outline:"none" }} />
            </label>
            <label style={{ fontSize:11, fontWeight:700, color:"#666" }}>Всего уроков<br/>
              <input type="number" min="1" max="200" value={newTotal} onChange={e=>setNewTotal(e.target.value)} style={{ marginTop:4, padding:"8px 10px", borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, outline:"none", width:78 }} />
            </label>
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:"#666", marginBottom:4 }}>Частота</div>
              <div style={{ display:"inline-flex", border:"1px solid #e5e5e5", borderRadius:8, overflow:"hidden" }}>
                {[2,3,5].map(p => { const on = matchesPreset(newDays,p); return <button key={p} onClick={()=>applyAddPreset(p)} style={{ padding:"8px 13px", border:"none", borderRight:"1px solid #eef1f6", cursor:"pointer", fontWeight:800, fontSize:13, background:on?"#5F4FD9":"white", color:on?"white":"#555" }}>{p}×</button>; })}
                <span style={{ padding:"8px 13px", fontWeight:800, fontSize:13, background:(!matchesPreset(newDays,2)&&!matchesPreset(newDays,3)&&!matchesPreset(newDays,5))?"#5F4FD9":"white", color:(!matchesPreset(newDays,2)&&!matchesPreset(newDays,3)&&!matchesPreset(newDays,5))?"white":"#999" }}>Свой</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize:11, fontWeight:700, color:"#666", marginBottom:4 }}>Дни ({newDays.length}×/нед)</div>
              <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                {WEEKDAYS.map(([lbl, wd]) => {
                  const on = newDays.includes(wd);
                  return <button key={wd} onClick={()=>toggleAddDay(wd)} style={{ padding:"7px 10px", borderRadius:8, border:`1.5px solid ${on?"#5F4FD9":"#dbe6f3"}`, background:on?"#5F4FD9":"white", color:on?"white":"#0d2540", fontWeight:700, fontSize:12, cursor:"pointer" }}>{lbl}</button>;
                })}
              </div>
            </div>
            <button onClick={add} style={{ padding:"9px 18px", borderRadius:8, border:"1px solid #0a0a0a", background:"#0a0a0a", color:"white", fontWeight:700, fontSize:13, cursor:"pointer" }}>Add student</button>
          </div>
          {msg && <div style={{ marginTop:8, fontSize:12, color:"#0a0a0a" }}>{msg}</div>}
        </div>

        <LessonVideosPanel modules={mods} />

        <div style={{ background:"white", borderRadius:10, border:"1px solid #e5e5e5", overflow:"hidden" }}>
          <div style={{ padding:"10px 14px", borderBottom:"1px solid #e5e5e5", fontWeight:700, fontSize:12, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666" }}>Students ({list.length})</div>
          {loadingStudents && <div style={{ padding:24, textAlign:"center", color:"#888", fontSize:13 }}>Loading…</div>}
          {!loadingStudents && list.length===0 && <div style={{ padding:24, textAlign:"center", color:"#888", fontSize:13 }}>No students yet.</div>}
          {list.map(([email,info])=>{
            const pts = Object.values(allProgress[email]||{}).reduce((s,v)=>s+(v.points||0),0);
            const done = Object.values(allProgress[email]||{}).filter(v=>v.quizDone).length;
            const active = info.status==="active";
            const unlocked = info.unlockedModules || [];
            const panelOpen = modulesFor === email;
            const scheduleOpen = scheduleFor === email;
            const resultOpen = resultFor === email;
            const hasSchedule = !!info.schedule;
            const ieltsBand = info.ielts && info.ielts.band;
            return (
              <div key={email} style={{ borderBottom:"1px solid #f0f0f0" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, padding:"10px 14px", flexWrap:"wrap" }}>
                <div style={{ flex:1, minWidth:130 }}>
                  <div style={{ fontWeight:600, fontSize:13, color:"#0a0a0a" }}>{info.name}</div>
                  <div style={{ fontSize:11, color:"#666" }}>{email}</div>
                  <div style={{ fontSize:10, color:"#888", marginTop:1 }}>{done} lessons · {pts} pts {info.lastLogin?`· ${new Date(info.lastLogin).toLocaleDateString("ru-RU")}`:"· never logged in"}</div>
                </div>
                <span style={{ fontSize:10, padding:"2px 9px", borderRadius:999, fontWeight:700, background: active ? "#0a0a0a":"#f0f0f0", color: active ? "white":"#666", letterSpacing:"0.3px", textTransform:"uppercase" }}>
                  {active?"Active":"Revoked"}
                </span>
                {ieltsBand != null && <span title="IELTS band" style={{ fontSize:11, padding:"2px 9px", borderRadius:999, fontWeight:800, background:"#e8f3ec", color:"#155e37" }}>🎓 {fmtBand(ieltsBand)}</span>}
                <button onClick={()=>toggleLessons(email)} title="Submitted steps and test scores" style={{ padding:"5px 10px", borderRadius:999, border:"1px solid #e5e5e5", cursor:"pointer", fontSize:11, fontWeight:600, background:lessonsFor===email?"#5F4FD9":"white", color:lessonsFor===email?"white":"#0a0a0a" }}>
                  📊 Lessons {lessonsFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>setResultFor(resultOpen?null:email)} title="Set IELTS band & upload certificate" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${ieltsBand!=null?"#1E7A4F":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:700, background:ieltsBand!=null?"#e8f3ec":"white", color:ieltsBand!=null?"#155e37":"#666" }}>
                  🎓 Result {resultOpen?"▲":"▼"}
                </button>
                <button onClick={()=>toggleWorkbook(email)} title="Writing Workbook answers and progress" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${workbookFor===email?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  📓 Workbook {workbookFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>toggleMocks(email)} title="Mock test results" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${mocksFor===email?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  ⏱ Mocks {mocksFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>toggleTopics(email)} title="Topics: presentation, discussion, test and mock" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${topicsFor===email?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  📚 Topics {topicsFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>toggleRealEnglish(email)} title="Real English course progress" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${reFor===email?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  💬 Real English {reFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>toggleEssays(email)} title="Essays checked in the Essay Checker" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${essaysFor===email?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  ✍️ Essays {essaysFor===email?"▲":"▼"}
                </button>
                <button onClick={()=>setScheduleFor(scheduleOpen?null:email)} title="Course schedule & cancellations" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${hasSchedule?"#1E7A4F":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:700, background:hasSchedule?"#e8f3ec":"white", color:hasSchedule?"#155e37":"#666" }}>
                  📅 Schedule {scheduleOpen?"▲":"▼"}
                </button>
                <button onClick={()=>setModulesFor(panelOpen?null:email)} title="Open individual modules for this student" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${unlocked.length?"#5F4FD9":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:700, background:unlocked.length?"#e8f0fb":"white", color:unlocked.length?"#154a86":"#666" }}>
                  🔓 Modules{unlocked.length?` (${unlocked.length})`:""} {panelOpen?"▲":"▼"}
                </button>
                <button onClick={()=>toggleSpeaking(email, !!info.speaking)} title="Paid Speaking World access" style={{ padding:"5px 10px", borderRadius:999, border:`1px solid ${info.speaking?"#B8860B":"#e5e5e5"}`, cursor:"pointer", fontSize:11, fontWeight:700, background:info.speaking?"#fff7e0":"white", color:info.speaking?"#8a5a12":"#666" }}>
                  {info.speaking?"🎤 Speaking ✓":"🎤 Open"}
                </button>
                <button aria-pressed={info.plan==="masterclass"} onClick={()=>toggleMasterclass(email, info.plan==="masterclass")} title="Give this student access to the Masterclass only" style={{ padding:"5px 11px", borderRadius:999, border:"none", cursor:"pointer", fontSize:11, fontWeight:700, background:info.plan==="masterclass"?"#C9973A":"#F1EFFC", color:info.plan==="masterclass"?"#15225A":"#2A2680" }}>
                  {info.plan==="masterclass"?"✓ Masterclass only":"Masterclass only"}
                </button>
                <button onClick={()=>toggle(email,info.status)} style={{ padding:"5px 11px", borderRadius:999, border:"1px solid #e5e5e5", cursor:"pointer", fontSize:11, fontWeight:600, background:"white", color:"#0a0a0a" }}>
                  {active?"Revoke":"Restore"}
                </button>
                <button onClick={()=>remove(email)} aria-label="Delete" style={{ padding:"5px 9px", borderRadius:999, border:"1px solid #e5e5e5", background:"white", color:"#666", cursor:"pointer", fontSize:11 }}>×</button>
              </div>
              {lessonsFor===email && (
                <div style={{ padding:"10px 14px 6px", background:"#F7F7FB" }}>
                  <ResultsTable modules={mods} progress={allProgress[email]||{}} submissions={lessonsSubs} />
                </div>
              )}
              {mocksFor===email && (
                <div style={{ padding:"12px 14px 16px", background:"#F7F7FB", fontSize:13 }}>
                  {mocksData === null ? <div style={{ fontSize:12, color:"#888" }}>Loading...</div>
                    : mocksData.length === 0 ? <div style={{ color:"#666" }}>{info.name} has not finished a mock test yet. Results appear after the student opens Mock Tests or the dashboard.</div>
                    : <table style={{ borderCollapse:"collapse", width:"100%" }}><tbody>
                        {mocksData.map(r => (
                          <tr key={`${r.id}-${r.run}`} style={{ borderTop:"1px solid #ECEAF8" }}>
                            <td style={{ padding:"6px 8px", fontWeight:700 }}>{(MOCKS.find(m => m.id === r.id) || {}).title || r.id}</td>
                            <td style={{ padding:"6px 8px", color:"#5D5A8C" }}>{r.raw != null ? `${r.raw}/${r.total}` : r.answered != null ? `${r.answered}/${r.total} recorded` : ""}{r.minutes ? ` · ${r.minutes} min` : ""}</td>
                            <td style={{ padding:"6px 8px", fontWeight:800, color:"#2A2680" }}>{r.band != null ? `Band ${r.band}${r.self ? " (self)" : ""}` : "-"}</td>
                            <td style={{ padding:"6px 8px", color:"#888" }}>{new Date(r.at).toLocaleString("ru-RU",{ dateStyle:"short", timeStyle:"short" })}</td>
                          </tr>
                        ))}
                      </tbody></table>}
                </div>
              )}
              {essaysFor===email && (
                <div style={{ padding:"12px 14px 16px", background:"#F7F7FB" }}>
                  {essaysData === null ? <div style={{ fontSize:12, color:"#888" }}>Loading...</div> : <EssaysReport list={essaysData} name={info.name} Report={AiReport} />}
                </div>
              )}
              {topicsFor===email && (
                <div style={{ padding:"12px 14px 16px", background:"#F7F7FB" }}>
                  {topicsData === undefined ? <div style={{ fontSize:12, color:"#888" }}>Loading...</div> : <TopicsReport data={topicsData} name={info.name} />}
                </div>
              )}
              {reFor===email && (
                <div style={{ padding:"12px 14px 16px", background:"#F7F7FB" }}>
                  {reData === undefined ? <div style={{ fontSize:12, color:"#888" }}>Loading...</div> : <RealEnglishReport data={reData} name={info.name} />}
                </div>
              )}
              {workbookFor===email && (
                <div style={{ padding:"12px 14px 16px", background:"#F7F7FB" }}>
                  {workbookData === null
                    ? <div style={{ fontSize:12, color:"#888" }}>Loading...</div>
                    : !workbookData.answers
                      ? <div style={{ fontSize:13, color:"#666" }}>{info.name} has not started the workbook yet.</div>
                      : <WorkbookPage key={email} readOnly email={email} name={info.name} initial={workbookData} />}
                </div>
              )}
              {resultOpen && (
                <div style={{ padding:"10px 14px 16px", background:"#f6fbf8" }}>
                  <div style={{ fontSize:11, color:"#666", margin:"4px 0 10px" }}>Итоговый балл IELTS и сертификат для <b>{info.name}</b> — попадёт в лидерборд и в кабинет студента:</div>
                  <ResultPanel email={email} info={info} refresh={refresh} />
                </div>
              )}
              {scheduleOpen && (
                <div style={{ padding:"8px 14px 16px", background:"#f7fbf8" }}>
                  <SchedulePanel email={email} info={info} refresh={refresh} />
                </div>
              )}
              {panelOpen && (
                <div style={{ padding:"4px 14px 14px", background:"#f7f9fc" }}>
                  <div style={{ fontSize:11, color:"#666", margin:"6px 0 8px" }}>Открой модули для <b>{info.name}</b> — они станут доступны сразу, минуя прохождение предыдущих:</div>
                  {mods.length===0 && <div style={{ fontSize:12, color:"#888" }}>Модули ещё не загружены.</div>}
                  <div style={{ display:"flex", flexWrap:"wrap", gap:7 }}>
                    {mods.map((m,i)=>{
                      const on = unlocked.includes(m.id);
                      return (
                        <button key={m.id} onClick={()=>toggleModule(email, m.id, unlocked)} style={{ padding:"7px 12px", borderRadius:9, border:`1.5px solid ${on?"#5F4FD9":"#dbe6f3"}`, background:on?"#5F4FD9":"white", color:on?"white":"#0d2540", fontWeight:700, fontSize:12, cursor:"pointer", textAlign:"left", maxWidth:260 }}>
                          {on?"✓ ":"＋ "}{i+1}. {m.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// LOGIN
// ══════════════════════════════════════════
function Login({ authError }) {
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const go = async () => {
    setErr(""); setLoading(true);
    try {
      // On success, App's onAuthStateChanged listener verifies access
      // and either opens the course or reports authError back here.
      await signInWithPopup(auth, googleProvider);
    } catch (e) {
      if (e.code === "auth/popup-closed-by-user" || e.code === "auth/cancelled-popup-request") {
        setLoading(false); return;
      }
      // The app added to the iPhone Home Screen can block the Google popup: sign in on a full page instead.
      if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
        try { await signInWithRedirect(auth, googleProvider); return; } catch (e2) { /* falls through to the error */ }
      }
      setErr(t("Sign-in failed. Please try again."));
      setLoading(false);
    }
  };

  const shown = err || authError;

  return (
    <LoginScene>
      <div className="ls-card">
        <div style={{ display:"flex", justifyContent:"center", marginBottom:12 }}><LangSwitch dark /></div>
        {shown && <p className="ls-err" role="alert">{shown}</p>}
        <button className="ls-google" onClick={go} disabled={loading}>
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
          </svg>
          {loading ? t("Signing in…") : t("Continue with Google")}
        </button>
        <p className="ls-note">{t("Sign in with the Google account your teacher added to the course.")}</p>
      </div>
    </LoginScene>
  );
}

// ══════════════════════════════════════════
// NAV
// ══════════════════════════════════════════
const nb = (bg,c) => ({ padding:"5px 11px", borderRadius:999, border:"1px solid #e5e5e5", background:bg, color:c, cursor:"pointer", fontSize:12, fontWeight:600, letterSpacing:"0.2px" });

const ICONS = {
  home:<path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z"/>,
  courses:<><path d="M12 4L2 9l10 5 10-5z"/><path d="M6 11.5V17c3 2.5 9 2.5 12 0v-5.5"/></>,
  tasks:<><path d="M5 4h4v16H5zM11 4h3v16h-3z"/><path d="M16.5 4.5l3-.7 3 15.7-3 .6z"/></>,
  grades:<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>,
  board:<><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0z"/><path d="M7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3"/></>,
  mic:<><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></>,
  globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></>,
  leaf:<path d="M5 19C4 10 10 4 20 4c0 10-6 16-15 15zM5 19l8-8"/>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  pen:<path d="M4 20l1-5L16 4l4 4L9 19z"/>,
  check:<><circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/></>,
  timer:<><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/></>,
  admin:<><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/></>,
  logout:<path d="M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M15 8l4 4-4 4M19 12H9"/>,
  search:<><circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/></>,
  menu:<path d="M4 7h16M4 12h16M4 17h16"/>,
  layers:<><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></>,
  play:<><rect x="6" y="3" width="12" height="18" rx="3"/><path d="M10.5 9.5v5l4-2.5z"/></>,
};
const Icon = ({ name, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink:0 }}>{ICONS[name]}</svg>
);

// The sidebar and top bar around every page except the full-screen test and assignment.
function AppShell({ session, page, setPage, logout, isAdmin, modules, setCurrentLesson, children }) {
  const [pts, setPts] = useState(0);
  const [streak, setStreak] = useState(() => streakOf({}));
  const [levelUp, setLevelUp] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    const load = () => FB.getProgress(session.email).then(p => {
      const total = totalPoints(p);
      setPts(total);
      setStreak(streakOf(p));
      // The level-up screen shows once per new level; the first visit only records the current level.
      const n = levelFor(total).n, seen = seenLevel(session.email);
      if (!seen) setSeenLevel(session.email, n);
      else if (n > seen) { setSeenLevel(session.email, n); setLevelUp(true); }
    }).catch(() => {});
    load();
    window.addEventListener("ielts8:progress", load);
    return () => window.removeEventListener("ielts8:progress", load);
  }, [session.email, page]);
  const go = (p) => { setPage(p); setOpen(false); setQuery(""); window.scrollTo(0, 0); };
  const q = query.trim().toLowerCase();
  const hits = q ? (modules||[]).flatMap(m=>m.lessons).filter(l => l.title.toLowerCase().includes(q)).slice(0,6) : [];
  const active = page === "lesson" || page === "realenglish" ? "courses" : page;
  const item = (id, label, icon) => (
    <button key={id} className={"lms-item" + (active===id ? " on" : "")} aria-current={active===id ? "page" : undefined} onClick={() => go(id)}><Icon name={icon} />{t(label)}</button>
  );
  const link = (href, label, icon) => (
    <a key={href} className="lms-item" href={href} target="_blank" rel="noreferrer"><Icon name={icon} />{t(label)}</a>
  );
  return (
    <div className="lms-shell">
      {open && <div className="lms-scrim" onClick={() => setOpen(false)} />}
      <aside className={"lms-side" + (open ? " open" : "")}>
        <button className="lms-logo" onClick={() => go("course")}>IELTS<span>8</span></button>
        <div className="lms-group">{t("Main menu")}</div>
        {item("course","Dashboard","home")}
        {item("daily","Daily English","sun")}
        {item("courses","My Courses","courses")}
        {item("topics","Topics","layers")}
        {item("reels","Reels","play")}
        {item("mocks","Mock Tests","timer")}
        {item("assignments","Assignments","tasks")}
        {item("dashboard","Grades","grades")}
        {item("leaderboard","Leaderboard","board")}
        <div className="lms-group">{t("Practice")}</div>
        {item("skeletons","Essay Skeletons","pen")}
        {item("workbook","Writing Workbook","pen")}
        {item("discussion","Discussion American Style","mic")}
        {item("speaking","Speaking","mic")}
        {item("pronounce","Pronunciation 🍋","mic")}
        {link("/skyielts-writing.html","Writing Bands","pen")}
        {item("essays","Essay Checker","check")}
        {item("psych","Mindset","leaf")}
        {item("admissions","Universities","globe")}
        <div style={{ flex:1, minHeight:16 }} />
        <div className="lms-group">{t("Settings")}</div>
        {isAdmin && item("admin","Admin","admin")}
        <button className="lms-item" onClick={logout}><Icon name="logout" />{t("Logout")}</button>
      </aside>
      <div className="lms-main">
        <div className="lms-top">
          <button className="lms-burger" aria-label={t("Open menu")} onClick={() => setOpen(true)}><Icon name="menu" size={22} /></button>
          <div className="lms-search">
            <Icon name="search" size={18} />
            <input aria-label={t("Search lessons")} placeholder={t("Search lessons")} value={query} onChange={e => setQuery(e.target.value)} />
            {q && (
              <div className="lms-hits">
                {hits.length === 0 && <div style={{ padding:"10px 14px", fontSize:13, color:"#8B8AA6" }}>{t("No lessons found")}</div>}
                {hits.map(l => <button key={l.id} onClick={() => { setCurrentLesson(l); go("lesson"); }}>{cleanTitle(l.title)}</button>)}
              </div>
            )}
          </div>
          <div style={{ flex:1 }} />
          <LangSwitch />
          <GameBadge points={pts} streak={streak} onClick={() => go("course")} />
          <div className="lms-avatar" title={session.name}>{(session.name||"?").trim().charAt(0).toUpperCase()}</div>
        </div>
        <div className="lms-content"><InstallHint />{children}</div>
        {levelUp && <LevelUp points={pts} onClose={() => setLevelUp(false)} />}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// COURSE PAGE
// ══════════════════════════════════════════
const fmtBand = (b) => Number.isInteger(Number(b)) ? Number(b).toFixed(1) : String(b);
const BAND_OPTS = [4,4.5,5,5.5,6,6.5,7,7.5,8,8.5,9];

const Donut = ({ pct, color }) => (
  <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true" style={{ flexShrink:0 }}>
    <circle cx="28" cy="28" r="21" fill="none" stroke={color} strokeOpacity=".16" strokeWidth="7"/>
    <circle cx="28" cy="28" r="21" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.max(pct*100, 1)} 100`} transform="rotate(-90 28 28)"/>
  </svg>
);

function CoursePage({ session, setPage, setCurrentLesson, isAdmin, modules, view = "dashboard" }) {
  const [myProgress, setMyProgress] = useState({});
  const [myUnlocked, setMyUnlocked] = useState([]); // modules the teacher opened manually
  const [mySchedule, setMySchedule] = useState(null);
  const [schedOpen, setSchedOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalSel, setGoalSel] = useState(7);
  const [reflectMod, setReflectMod] = useState(null);
  const [rBand, setRBand] = useState(6.5);
  const [rReview, setRReview] = useState("");
  const [rewardOpen, setRewardOpen] = useState(false);
  const [certBand, setCertBand] = useState(7);
  const [certFile, setCertFile] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    FB.getProgress(session.email).then(p => {
      const prog = p || {};
      setMyProgress(prog);
      if (!(prog.__meta && prog.__meta.goal)) setGoalOpen(true);
      else { setGoalSel(prog.__meta.goal); setCertBand(prog.__meta.goal); }
    });
    FB.getStudent(session.email).then(s => { setMyUnlocked((s && s.unlockedModules) || []); setMySchedule((s && s.schedule) || null); }).catch(() => { setMyUnlocked([]); setMySchedule(null); });
  }, [session.email]);

  const meta = myProgress.__meta || {};
  const reflections = meta.reflections || {};
  const mods = modules || [];
  const allLessons = mods.flatMap(m => m.lessons);
  const doneCount = allLessons.filter(l => myProgress[l.id]?.quizDone).length;

  const moduleComplete = (m) => m.lessons.length > 0 && m.lessons.every(l => myProgress[l.id]?.quizDone);
  const hasReflection = (m) => !!reflections[m.id];
  const fullAccess = isAdmin || hasFullAccess(session.email);
  const isUnlocked = (i) => fullAccess || i === 0 || myUnlocked.includes(mods[i].id) || (moduleComplete(mods[i-1]) && hasReflection(mods[i-1]));
  const allDone = mods.length > 0 && moduleComplete(mods[mods.length-1]) && hasReflection(mods[mods.length-1]);
  const cert = meta.certificate;

  const writeMeta = async (patch) => {
    setSaving(true);
    const cur = await FB.getProgress(session.email);
    const merged = { ...(cur.__meta || {}), ...patch };
    await FB.setProgress(session.email, { __meta: merged });
    setMyProgress(prev => ({ ...prev, __meta: merged }));
    setSaving(false);
    return merged;
  };

  const submitGoal = async () => { await writeMeta({ goal: goalSel }); setGoalOpen(false); };

  const submitReflection = async () => {
    if (!rReview.trim() || !reflectMod) return;
    const cur = await FB.getProgress(session.email);
    const newRef = { ...((cur.__meta||{}).reflections || {}), [reflectMod.id]: { band: rBand, review: rReview.trim(), at: new Date().toISOString() } };
    await writeMeta({ reflections: newRef });
    setReflectMod(null); setRReview(""); setRBand(6.5);
  };

  const submitCert = async () => {
    await writeMeta({ certificate: { band: certBand, file: certFile || "(file attached)", at: new Date().toISOString() } });
  };

  const cloudShadow = "0 10px 26px rgba(20,18,63,.08)";

  return (
    <div>
      <div style={{ maxWidth: view === "dashboard" ? 1240 : 860, margin:"0 auto", paddingBottom:40 }}>

        {view === "dashboard" && mySchedule && (() => {
          const sch = courseSchedule(mySchedule);
          if (!sch) return null;
          const freeLeft = Math.max(0, 3 - ((mySchedule.cancellations||[]).length));
          const today = isoDate(new Date());
          const next = sch.lessons.find(l => l.date >= today);
          return (
            <div style={{ background:"white", borderRadius:16, padding:"14px 16px", marginBottom:18, border:"1px solid #e5edf7", boxShadow:cloudShadow }}>
              <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
                <span style={{ fontSize:20 }}>📅</span>
                <div style={{ flex:1, minWidth:150 }}>
                  <div style={{ fontWeight:800, fontSize:14.5, color:"#0d2540" }}>{t("Your course schedule")}</div>
                  <div style={{ fontSize:12, color:"#64748b", marginTop:1 }}>{fmtDay(sch.startISO)} → {fmtDay(sch.endISO)} · {t("{n} lessons · {w}× a week", { n: sch.total, w: mySchedule.perWeek })}</div>
                </div>
                <button onClick={()=>setSchedOpen(o=>!o)} style={{ padding:"6px 12px", borderRadius:999, border:"1px solid #dbe6f3", background:"white", color:"#5F4FD9", fontWeight:700, fontSize:12, cursor:"pointer" }}>{schedOpen?t("Hide calendar"):t("Show calendar")}</button>
              </div>
              {next && <div style={{ fontSize:12.5, color:"#5F4FD9", fontWeight:700, marginTop:8 }}>{t("Next lesson {n}: {d}", { n: next.n, d: fmtDay(next.date) })}</div>}
              <div style={{ fontSize:12, color:"#1E7A4F", marginTop:6 }}>{t("You can cancel 3 days without losing lessons: {n} left. To cancel, message your teacher.", { n: freeLeft })}</div>
              {schedOpen && <div style={{ marginTop:14 }}><CourseTracker cfg={mySchedule} editable={false} /></div>}
            </div>
          );
        })()}

        {view === "dashboard" && (() => {
          const left = allLessons.length - doneCount;
          const count = (ls, test) => ls.filter(test).length;
          const testDone = (l) => !!myProgress[l.id]?.steps?.test || myProgress[l.id]?.quizScore != null;
          const taskDone = (l) => !!myProgress[l.id]?.assignmentDone;
          const mocks = allLessons.filter(isMock);
          const tasks = allLessons.filter(l => l.assignment);
          const nextUp = mods.flatMap((m,i) => isUnlocked(i) ? m.lessons : []).filter(l => !myProgress[l.id]?.quizDone).slice(0,3);
          const STEP_NAMES = { video:"the video", slides:"the presentation", test:"the test", assignment:"the assignment", words:"the words", kahoot:"Kahoot" };
          const activity = allLessons.flatMap(l => {
            const lp = myProgress[l.id] || {};
            const rows = Object.entries(lp.steps||{}).map(([k,v]) => ({ at:v.at, what:t("You submitted {step}", { step: t(STEP_NAMES[k]||k) }), l }));
            if (lp.completedAt) rows.push({ at:lp.completedAt, what:t("Lesson finished"), l });
            return rows;
          }).filter(a => a.at).sort((a,b) => b.at.localeCompare(a.at)).slice(0,3);
          const sectionHead = (title, action) => (
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", margin:"0 0 12px" }}>
              <h3 style={{ margin:0, fontSize:20, fontWeight:800 }}>{t(title)}</h3>
              {action}
            </div>
          );
          const viewAll = (to) => <button onClick={() => setPage(to)} style={{ border:"none", background:"none", color:"#8B8AA6", fontWeight:700, fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>{t("View all ›")}</button>;
          const openLesson = (l) => { setCurrentLesson(l); setPage("lesson"); };
          return (
            <>
              <div className="lms-hero-grid">
                <div className="lms-hero">
                  <div style={{ position:"relative", zIndex:1, maxWidth:"62%" }}>
                    <h2 style={{ margin:0, fontSize:26, fontWeight:800, lineHeight:1.3 }}>{t("Hello {name}, nice to have you come back!", { name: session.name })}</h2>
                    <p style={{ margin:"12px 0 16px", fontSize:15, lineHeight:1.55 }}>
                      {left > 0 ? t("You have {n} lessons left on your way to Band 8. So let's start.", { n: left }) : t("You have finished every lesson. Well done!")}
                    </p>
                    <button onClick={() => setPage("courses")} style={{ border:"none", background:"none", color:"white", fontWeight:800, fontSize:15, cursor:"pointer", padding:0, fontFamily:"inherit" }}>{t("View all ›")}</button>
                  </div>
                  <svg className="lms-hero-art" viewBox="0 0 300 240" aria-hidden="true">
                    <circle cx="165" cy="125" r="88" fill="#4F41B8"/>
                    <circle cx="165" cy="125" r="112" fill="none" stroke="#C9C2F6" strokeWidth="2" opacity=".7"/>
                    <circle cx="165" cy="125" r="130" fill="none" stroke="#E4BF6C" strokeWidth="2" strokeDasharray="4 10"/>
                    <circle cx="165" cy="100" r="26" fill="none" stroke="#E4BF6C" strokeWidth="9"/>
                    <circle cx="165" cy="154" r="30" fill="none" stroke="#FFFFFF" strokeWidth="9"/>
                    {[["🎧",66,42],["📖",236,44],["✍️",40,142],["🎤",258,150]].map(([e,x,y]) => (
                      <g key={e}><rect x={x-20} y={y-20} width="40" height="40" rx="12" fill="white"/><text x={x} y={y+7} textAnchor="middle" fontSize="20">{e}</text></g>
                    ))}
                  </svg>
                </div>
                <div>
                  {sectionHead("Total Contents", <span style={{ fontSize:12, fontWeight:700, color:"#8B8AA6" }}>{allLessons.length} {t("LESSONS")}</span>)}
                  <div className="lms-donuts">
                    {[
                      ["Lessons", doneCount, allLessons.length, "#6A5BD6"],
                      ["Tests", count(allLessons,testDone), allLessons.length, "#E8743B"],
                      ["Tasks", count(tasks,taskDone), tasks.length, "#EDAE3E"],
                      ["Mocks", count(mocks,l=>myProgress[l.id]?.quizDone), mocks.length, "#4FAE6A"],
                    ].map(([label,d,tot,c]) => (
                      <div key={label} style={{ background:"#F7F7FB", borderRadius:18, padding:"14px 14px 14px 18px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8 }}>
                        <div style={{ fontWeight:800, fontSize:14, lineHeight:1.5 }}>{d}/{tot}<br/>{t(label)}</div>
                        <Donut pct={tot ? d/tot : 0} color={c} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ margin:"22px 0 0" }}>
                {(() => {
                  const today = new Date().toDateString();
                  const mockToday = readLocalMocks(session.email).some(r => r.at && new Date(r.at).toDateString() === today);
                  return <GamePanel points={totalPoints(myProgress)} streak={streakOf(myProgress)} quests={questsOf(myProgress, { mockToday })} onGo={(to) => setPage(to)} />;
                })()}
              </div>

              <div style={{ margin:"26px 0 0" }}>
                {sectionHead("My Courses", viewAll("courses"))}
                <CourseCatalog email={session.email} store={{ load: () => FB.getRealEnglish(session.email), save: (p) => FB.setRealEnglish(session.email, p) }}
                  ielts={{ done: doneCount, total: allLessons.length }} locked={isAdmin ? [] : STUDENT_LOCKED_COURSES} onOpen={(id) => setPage(id === "ielts" ? "courses" : id === "real-english" ? "realenglish" : "masterclass")} />
              </div>

              <div style={{ margin:"26px 0 0" }}>
                {sectionHead("Today", viewAll("daily"))}
                <DailyStrip onOpen={() => setPage("daily")} />
              </div>

              <div style={{ margin:"26px 0 0" }}>
                {sectionHead("Mock Tests", viewAll("mocks"))}
                <MockStrip email={session.email} store={{ load: () => FB.getMocks(session.email), save: (m) => FB.setMocks(session.email, m) }} />
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(320px,1fr))", gap:26, marginTop:26 }}>
                <div>
                  {sectionHead("Continue Learning", viewAll("courses"))}
                  {nextUp.length === 0 && <div className="lms-row" style={{ color:"#8B8AA6", fontSize:14 }}>{left > 0 ? t("Open the next module in My Courses.") : t("All lessons are finished.")}</div>}
                  {nextUp.map(l => (
                    <button key={l.id} className="lms-row" onClick={() => openLesson(l)}>
                      <span className="lms-tile" style={{ color:TC[l.tag]||"#6A5BD6" }}>{(l.tag||"?").charAt(0)}</span>
                      <span style={{ flex:1, minWidth:0 }}>
                        <span style={{ display:"block", fontWeight:700, fontSize:14, lineHeight:1.3 }}>{cleanTitle(l.title)}</span>
                        <span style={{ display:"block", fontSize:12, color:"#8B8AA6", marginTop:3 }}>{l.tag}</span>
                      </span>
                      <span className="lms-chev" aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>
                <div>
                  {sectionHead("Recent Activity", viewAll("dashboard"))}
                  {activity.length === 0 && <div className="lms-row" style={{ color:"#8B8AA6", fontSize:14 }}>{t("Your submitted steps will appear here.")}</div>}
                  {activity.map((a,i) => (
                    <button key={i} className="lms-row" onClick={() => openLesson(a.l)}>
                      <span className="lms-tile" style={{ background:"#E2F2E6", color:"#3F9C5B" }}>✓</span>
                      <span style={{ flex:1, minWidth:0 }}>
                        <span style={{ display:"block", fontSize:13.5, lineHeight:1.35 }}>{a.what} · <b>{cleanTitle(a.l.title)}</b></span>
                        <span style={{ display:"block", fontSize:12, color:"#8B8AA6", marginTop:3 }}>{new Date(a.at).toLocaleString("ru-RU",{ dateStyle:"short", timeStyle:"short" })}</span>
                      </span>
                      <span className="lms-chev" aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ background:"#F7F7FB", borderRadius:18, padding:"14px 18px", marginTop:26, display:"flex", gap:12, alignItems:"center", flexWrap:"wrap" }}>
                <div style={{ flex:1, minWidth:180, display:"flex", gap:7, flexWrap:"wrap" }}>
                  {[
                    { e:"🛫", t:"Takeoff", on: doneCount>=1 },
                    { e:"📚", t:"Bookworm", on: doneCount>=5 },
                    { e:"🏅", t:"Module", on: mods.some(moduleComplete) },
                    { e:"🎯", t:"Goal set", on: !!meta.goal },
                    { e:"🎓", t:"Certified", on: !!cert },
                  ].map(a => (
                    <span key={a.t} style={{ fontSize:12, fontWeight:700, padding:"5px 10px", borderRadius:999, background:a.on?"#ECE9FB":"white", color:a.on?"#4F41B8":"#9B9AB2", filter:a.on?"none":"grayscale(1)" }}>{a.on?a.e:"🔒"} {t(a.t)}</span>
                  ))}
                </div>
                <button onClick={() => setGoalOpen(true)} style={{ border:"none", borderRadius:12, padding:"9px 14px", background:"white", fontWeight:800, fontSize:13, cursor:"pointer", color:"#14123F" }}>🎯 {t("Target")}: {meta.goal ? `Band ${fmtBand(meta.goal)}` : t("set")}</button>
              </div>
            </>
          );
        })()}

        {view === "courses" && (
        <div>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:14 }}>
            <h2 style={{ margin:0, fontSize:24, fontWeight:800, color:"#15225A" }}>{t("My Courses")}</h2>
            <div style={{ fontSize:13, fontWeight:700, color:"#2A2680" }}>{doneCount}/{allLessons.length} {t("lessons")}</div>
          </div>

          <div style={{ marginBottom:22 }}>
            <CourseCatalog email={session.email} store={{ load: () => FB.getRealEnglish(session.email), save: (p) => FB.setRealEnglish(session.email, p) }}
              ielts={{ done: doneCount, total: allLessons.length }} locked={isAdmin ? [] : STUDENT_LOCKED_COURSES}
              onOpen={(id) => id === "ielts" ? document.getElementById("ielts-modules")?.scrollIntoView({ behavior:"smooth" }) : setPage(id === "real-english" ? "realenglish" : "masterclass")} />
          </div>
          <h3 id="ielts-modules" style={{ margin:"0 0 12px", fontSize:18, fontWeight:800, color:"#15225A", scrollMarginTop:80 }}>IELTS Course · B2 → Band 8</h3>

          <div>
        {mods.map((m, i) => {
          const unlocked = isUnlocked(i);
          const complete = moduleComplete(m);
          const reflected = hasReflection(m);
          const lessonsDone = m.lessons.filter(l => myProgress[l.id]?.quizDone).length;
          const prev = i > 0 ? mods[i-1] : null;
          const canUnlockHere = !unlocked && prev && moduleComplete(prev) && !hasReflection(prev);
          const accent = complete ? "#C9973A" : unlocked ? "#2A2680" : "#A9A3DA";
          return (
            <div key={m.id} style={{ background:"white", border:"1px solid #E4E1F8", borderRadius:12, overflow:"hidden", marginBottom:12, boxShadow:"0 1px 2px rgba(0,0,0,.04)", opacity: unlocked?1:0.9 }}>
              {/* unit header */}
              <div style={{ display:"flex", alignItems:"center", gap:12, padding:"13px 16px", borderLeft:`4px solid ${accent}`, background:"#F1EFFC" }}>
                <div style={{ width:30, height:30, borderRadius:8, background:accent, color:complete?"#15225A":"white", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:800, fontSize:13, flexShrink:0 }}>{complete?"✓":unlocked?(i+1):"🔒"}</div>
                <div style={{ flex:1, minWidth:0 }}>
                  <div style={{ fontWeight:800, fontSize:14, color:"#15225A", lineHeight:1.3 }}>{m.title}</div>
                  <div style={{ fontSize:11.5, color: complete?"#8A6414":"#5D5A8C", marginTop:2, fontWeight:600 }}>
                    {unlocked ? t("{d}/{n} completed", { d: lessonsDone, n: m.lessons.length })
                      : canUnlockHere ? t("🔓 Unlock it with the mock test of the previous module")
                      : t("🔒 Locked")}
                    {reflected ? ` · Mock Band ${fmtBand(reflections[m.id].band)}` : ""}
                  </div>
                </div>
              </div>

              {/* lessons */}
              {unlocked && m.lessons.map(l => {
                const lp = myProgress[l.id] || {};
                const ld = !!lp.quizDone;
                return (
                  <div key={l.id} onClick={() => { setCurrentLesson(l); setPage("lesson"); }}
                    style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 16px 11px 18px", borderTop:"1px solid #E4E1F8", cursor:"pointer" }}>
                    <span style={{ fontSize:16, flexShrink:0, width:20, textAlign:"center", color: ld?"#C9973A":"#A9A3DA" }}>{ld ? "✓" : "📄"}</span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontWeight:600, fontSize:13.5, color:"#15225A", lineHeight:1.35 }}>{`${t("Lesson")} ${lessonNo(l)}: `}{cleanTitle(l.title)}</div>
                      <div style={{ fontSize:11, color: ld?"#8A6414":"#5D5A8C", marginTop:2, fontWeight: ld?600:400 }}>{ld ? t("Completed") : t("Not started")}{lp.points?` · ${lp.points} ${t("pts")}`:""}</div>
                    </div>
                    <span style={{ fontSize:10, padding:"3px 9px", borderRadius:999, background:l.tag==="Mock"||l.tag==="Final"?"#C9973A":"#2A2680", color:l.tag==="Mock"||l.tag==="Final"?"#15225A":"white", fontWeight:700, flexShrink:0 }}>{l.tag}</span>
                  </div>
                );
              })}

              {/* unlock CTA for the next module */}
              {!unlocked && canUnlockHere && (
                <div style={{ padding:"12px 16px", borderTop:"1px solid #E4E1F8" }}>
                  <button onClick={() => { setReflectMod(prev); setRBand(reflections[prev.id]?.band || 6.5); }}
                    style={{ padding:"9px 16px", borderRadius:9, border:"none", background:"#C9973A", color:"#15225A", fontWeight:700, fontSize:13, cursor:"pointer" }}>{t("✍️ Take the mock test and unlock")}</button>
                </div>
              )}

              {/* reflection gate */}
              {unlocked && complete && !reflected && (
                <div style={{ padding:"12px 16px", borderTop:"1px solid #E4E1F8", background:"#FBF5E6" }}>
                  <div style={{ fontSize:12.5, color:"#6F5010", fontWeight:600, marginBottom:8 }}>{t("🛬 Module complete! Add your mock score and a short review to open the next one.")}</div>
                  <button onClick={() => { setReflectMod(m); setRBand(reflections[m.id]?.band || 6.5); }}
                    style={{ padding:"9px 16px", borderRadius:9, border:"none", background:"#C9973A", color:"#15225A", fontWeight:700, fontSize:13, cursor:"pointer" }}>{t("✍️ Add score and review")}</button>
                </div>
              )}
            </div>
          );
        })}

        {/* ── FINISH / REWARD cloud ── */}
        <div style={{ display:"flex", gap:14, alignItems:"stretch" }}>
          <div style={{ width:42, display:"flex", justifyContent:"center" }}>
            <div style={{ width:42, height:42, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:20, background: allDone?"#C9973A":"#A9A3DA", boxShadow:`0 4px 12px ${(allDone?"#C9973A":"#A9A3DA")}55`, border:"3px solid white" }}>🏆</div>
          </div>
          <div onClick={() => allDone && setRewardOpen(true)}
            style={{ flex:1, borderRadius:22, padding:"16px 18px", cursor: allDone?"pointer":"default",
              background: allDone ? "linear-gradient(135deg,#2A2680,#15225A)" : "#F1EFFC", color: allDone?"white":"#5D5A8C",
              boxShadow: allDone?cloudShadow:"none", border: allDone?"none":"1px dashed #B6AFF0" }}>
            <div style={{ fontWeight:800, fontSize:15 }}>{cert ? t("🎓 Certificate received!") : t("🏆 Finish line: your reward")}</div>
            <div style={{ fontSize:12, opacity:0.85, marginTop:4 }}>
              {cert ? t("Your IELTS: Band {b} · target was Band {g}. Tap to see admissions →", { b: fmtBand(cert.band), g: fmtBand(meta.goal) })
                    : allDone ? t("All modules done! Tap to upload your IELTS certificate and claim your reward.")
                    : t("Complete every module + reflection to unlock. Then upload your IELTS certificate.")}
            </div>
          </div>
        </div>
          </div>
        </div>
        )}
      </div>

      {/* ═══ GOAL MODAL ═══ */}
      {goalOpen && (
        <Overlay>
          <div style={{ fontSize:34, textAlign:"center" }}>🎯</div>
          <h3 style={{ margin:"8px 0 4px", textAlign:"center", fontSize:18 }}>{t("Set your target IELTS band")}</h3>
          <p style={{ margin:"0 0 14px", textAlign:"center", fontSize:12.5, color:"#64748b" }}>{t("This is your goal at the start of the journey. We'll compare it to your certificate at the finish.")}</p>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, justifyContent:"center", marginBottom:18 }}>
            {BAND_OPTS.map(b => (
              <button key={b} onClick={() => setGoalSel(b)} style={{ padding:"9px 14px", borderRadius:10, border:`2px solid ${goalSel===b?"#5F4FD9":"#e5e5e5"}`, background:goalSel===b?"#5F4FD9":"white", color:goalSel===b?"white":"#0a0a0a", fontWeight:700, cursor:"pointer" }}>{fmtBand(b)}</button>
            ))}
          </div>
          <button onClick={submitGoal} disabled={saving} style={btnPrimary}>{saving?t("Saving…"):t("Start the journey ✈️")}</button>
        </Overlay>
      )}

      {/* ═══ REFLECTION MODAL ═══ */}
      {reflectMod && (
        <Overlay onClose={() => setReflectMod(null)}>
          <div style={{ fontSize:32, textAlign:"center" }}>🛬</div>
          <h3 style={{ margin:"6px 0 2px", textAlign:"center", fontSize:17 }}>{t("Module reflection")}</h3>
          <p style={{ margin:"0 0 12px", textAlign:"center", fontSize:12, color:"#64748b" }}>{reflectMod.title}</p>
          <label style={lblStyle}>{t("Your mock-test IELTS score")}</label>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:12 }}>
            {BAND_OPTS.map(b => (
              <button key={b} onClick={() => setRBand(b)} style={{ padding:"7px 11px", borderRadius:8, border:`2px solid ${rBand===b?"#B8620A":"#e5e5e5"}`, background:rBand===b?"#B8620A":"white", color:rBand===b?"white":"#0a0a0a", fontWeight:700, fontSize:13, cursor:"pointer" }}>{fmtBand(b)}</button>
            ))}
          </div>
          <label style={lblStyle}>{t("Short review (required)")}</label>
          <textarea value={rReview} onChange={e=>setRReview(e.target.value)} rows={4} placeholder={t("What did you learn? What was hard? How do you feel about your mock result?")}
            style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"2px solid #e5e5e5", fontSize:13, boxSizing:"border-box", resize:"vertical", marginBottom:14, fontFamily:"inherit" }} />
          <button onClick={submitReflection} disabled={saving || !rReview.trim()} style={{ ...btnPrimary, background: rReview.trim()?"#B8620A":"#e5e5e5", color: rReview.trim()?"white":"#999" }}>{saving?t("Saving…"):t("Save & unlock next module →")}</button>
        </Overlay>
      )}

      {/* ═══ REWARD MODAL ═══ */}
      {rewardOpen && (
        <Overlay onClose={() => setRewardOpen(false)}>
          <div style={{ fontSize:42, textAlign:"center" }}>🏆</div>
          <h3 style={{ margin:"6px 0 2px", textAlign:"center", fontSize:19 }}>{t("Congratulations, {name}!", { name: session.name })}</h3>
          <p style={{ margin:"0 0 14px", textAlign:"center", fontSize:12.5, color:"#64748b" }}>{t("You reached the finish line. Upload your real IELTS certificate to claim your reward.")}</p>
          {!cert ? (
            <>
              <label style={lblStyle}>{t("Upload IELTS certificate (PDF / image)")}</label>
              <input type="file" accept="image/*,.pdf" onChange={e=>setCertFile(e.target.files?.[0]?.name || "")}
                style={{ width:"100%", marginBottom:12, fontSize:12 }} />
              <label style={lblStyle}>{t("Your actual overall band")}</label>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:14 }}>
                {BAND_OPTS.map(b => (
                  <button key={b} onClick={() => setCertBand(b)} style={{ padding:"7px 11px", borderRadius:8, border:`2px solid ${certBand===b?"#5F4FD9":"#e5e5e5"}`, background:certBand===b?"#5F4FD9":"white", color:certBand===b?"white":"#0a0a0a", fontWeight:700, fontSize:13, cursor:"pointer" }}>{fmtBand(b)}</button>
                ))}
              </div>
              <button onClick={submitCert} disabled={saving} style={btnPrimary}>{saving?t("Saving…"):t("🎁 Claim reward")}</button>
            </>
          ) : (
            <>
              <div style={{ display:"flex", gap:10, justifyContent:"center", margin:"4px 0 14px" }}>
                <div style={{ background:"#eef4fd", borderRadius:12, padding:"12px 18px", textAlign:"center" }}><div style={{ fontSize:11, color:"#64748b" }}>{t("Target")}</div><div style={{ fontSize:22, fontWeight:800, color:"#5F4FD9" }}>{fmtBand(meta.goal)}</div></div>
                <div style={{ background: cert.band>=meta.goal?"#e2ece5":"#fdf0e0", borderRadius:12, padding:"12px 18px", textAlign:"center" }}><div style={{ fontSize:11, color:"#64748b" }}>{t("Achieved")}</div><div style={{ fontSize:22, fontWeight:800, color: cert.band>=meta.goal?"#1E7A4F":"#B8620A" }}>{fmtBand(cert.band)}</div></div>
              </div>
              <p style={{ textAlign:"center", fontSize:13, color:"#0a0a0a", margin:"0 0 14px", fontWeight:600 }}>
                {cert.band>=meta.goal ? t("🌟 Goal achieved! Outstanding work.") : t("Great effort, you're close. Keep pushing!")}
              </p>
              <button onClick={() => { setRewardOpen(false); setPage("admissions"); }} style={btnPrimary}>{t("✈️ Open Admissions Alley →")}</button>
            </>
          )}
        </Overlay>
      )}
    </div>
  );
}

// shared modal shell + small style helpers
function Overlay({ children, onClose }) {
  return (
    <div onClick={onClose ? (e => { if (e.target === e.currentTarget) onClose(); }) : undefined}
      style={{ position:"fixed", inset:0, background:"rgba(13,37,64,0.45)", backdropFilter:"blur(2px)", display:"flex", alignItems:"center", justifyContent:"center", padding:16, zIndex:200 }}>
      <div style={{ background:"white", borderRadius:20, padding:"24px 22px", maxWidth:440, width:"100%", boxShadow:"0 20px 60px rgba(0,0,0,0.3)", maxHeight:"90vh", overflowY:"auto" }}>{children}</div>
    </div>
  );
}
const btnPrimary = { width:"100%", padding:"12px", borderRadius:10, border:"none", background:"#5F4FD9", color:"white", fontWeight:700, fontSize:14, cursor:"pointer" };
const lblStyle = { display:"block", fontSize:11, fontWeight:700, letterSpacing:"0.3px", textTransform:"uppercase", color:"#94a3b8", marginBottom:6 };

// ══════════════════════════════════════════
// LESSON PAGE
// ══════════════════════════════════════════
const OPEN_POINTS = 5;
const MOTIVATION = [
  "Small steps every day take you to Band 8.",
  "You don't have to be perfect — just keep going.",
  "Every expert was once a beginner.",
  "Believe you can, and you're halfway there.",
  "Progress, not perfection.",
  "Your future self will thank you for today.",
  "Mistakes are proof that you are trying.",
  "One page a day becomes fluency.",
];
const pickMotivation = (id) => { let h=0; const s=String(id); for (let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))>>>0; return t(MOTIVATION[h % MOTIVATION.length]); };

// Turn a Slides/PDF/Doc/Office URL into an embeddable preview src.
function embedSrc(url) {
  if (!url) return null;
  const u = url.trim();
  const slides = u.match(/presentation\/d\/([\w-]+)/);
  if (slides) return `https://docs.google.com/presentation/d/${slides[1]}/embed?start=false&loop=false`;
  const drive = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;
  const doc = u.match(/document\/d\/([\w-]+)/);
  if (doc) return `https://docs.google.com/document/d/${doc[1]}/preview`;
  if (u.includes("canva.com/design")) return u.split("?")[0].replace(/\/edit$/, "/view") + "?embed";
  if (/\.(pptx?|docx?|xlsx?)(\?|$)/i.test(u)) return "https://view.officeapps.live.com/op/embed.aspx?src=" + encodeURIComponent(u);
  return u; // direct PDF or any framable page
}

// Teacher tool: one row per lesson for its video link. A lesson's first video is step 1 on the platform.
function LessonVideosPanel({ modules }) {
  const lessons = (modules || []).flatMap(m => m.lessons).filter(l => !isMock(l));
  const initial = (l) => ((l.materials || []).find(m => m.type === "video") || {}).url || "";
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState({});
  const [stored, setStored] = useState({});
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState({});
  const current = (l) => stored[l.id] ?? initial(l);
  const shown = (l) => edits[l.id] ?? current(l);
  const withVideo = lessons.filter(l => current(l)).length;

  const save = async (l) => {
    const url = shown(l).trim();
    if (url && !/^https?:\/\//i.test(url)) { setNote(n => ({ ...n, [l.id]: "Paste the full link, starting with https://" })); return; }
    setBusy(l.id);
    try {
      const mats = (await FB.getLessonMaterials(l.id)) || [];
      const i = mats.findIndex(m => m.type === "video");
      const old = i >= 0 ? mats[i] : null;
      let next;
      if (!url) next = mats.filter((_, k) => k !== i);
      else if (old) next = mats.map((m, k) => { if (k !== i) return m; const { storagePath, ...rest } = m; return { ...rest, url }; });
      else next = [{ type:"video", section:"topic", url, title:"Lesson video", text:"", id:Date.now() }, ...mats];
      await FB.setLessonMaterials(l.id, next);
      if (old && old.storagePath) await FB.deleteLessonFile(old.storagePath).catch(() => {});
      setStored(st => ({ ...st, [l.id]: url }));
      setEdits(ed => { const { [l.id]: gone, ...rest } = ed; return rest; });
      setNote(n => ({ ...n, [l.id]: !url ? "Removed." : youtubeId(url) ? "Saved. YouTube video." : "Saved. This is not a YouTube link, so the questions will show under the video." }));
    } catch (e) { setNote(n => ({ ...n, [l.id]: "Could not save: " + e.message })); }
    setBusy(null);
  };

  return (
    <div style={{ background:"white", borderRadius:10, border:"1px solid #e5e5e5", overflow:"hidden", marginBottom:14 }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ display:"flex", width:"100%", alignItems:"center", gap:10, padding:"12px 14px", border:"none", background:"white", cursor:"pointer", fontFamily:"inherit", textAlign:"left" }}>
        <span style={{ fontWeight:700, fontSize:12, letterSpacing:"0.3px", textTransform:"uppercase", color:"#666", flex:1 }}>🎬 Lesson videos</span>
        <span style={{ fontSize:12, fontWeight:700, color:withVideo === lessons.length && lessons.length ? "#1E7A4F" : "#666" }}>{withVideo} of {lessons.length} lessons</span>
        <span aria-hidden="true" style={{ color:"#888" }}>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div style={{ padding:"0 14px 14px", borderTop:"1px solid #e5e5e5" }}>
          <p style={{ fontSize:12.5, color:"#666", lineHeight:1.5, margin:"10px 0 12px" }}>Paste the YouTube link for each lesson. The video becomes step 1, and it stops for three questions. In YouTube Studio set the video to <b>Unlisted</b> or <b>Public</b> and keep <b>Allow embedding</b> turned on. Clear the box and press Save to remove a video.</p>
          {lessons.map(l => {
            const has = !!current(l);
            const dirty = shown(l).trim() !== current(l);
            return (
              <div key={l.id} style={{ padding:"8px 0", borderTop:"1px solid #f1f3f5" }}>
                <div style={{ fontSize:13, fontWeight:700, color:"#111827", marginBottom:5 }}>
                  <span aria-hidden="true" style={{ color:has ? "#1E7A4F" : "#c0c7d0" }}>{has ? "✓ " : "○ "}</span>
                  Lesson {lessonNo(l)}: {cleanTitle(l.title)}
                </div>
                <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
                  <input value={shown(l)} onChange={e => setEdits(ed => ({ ...ed, [l.id]: e.target.value }))} placeholder="https://youtu.be/..." aria-label={`Video link for lesson ${lessonNo(l)}`}
                    style={{ flex:1, minWidth:200, padding:"8px 10px", borderRadius:8, border:"1px solid #e5e5e5", fontSize:13, outline:"none" }} />
                  <button onClick={() => save(l)} disabled={busy === l.id || !dirty} style={{ padding:"8px 16px", borderRadius:8, border:"none", fontWeight:700, fontSize:13, background:dirty ? "#5F4FD9" : "#E7E6F0", color:dirty ? "white" : "#8B8AA6", cursor:dirty ? "pointer" : "default" }}>{busy === l.id ? "Saving..." : "Save"}</button>
                </div>
                {note[l.id] && <div style={{ fontSize:12, color:note[l.id].startsWith("Could not") || note[l.id].startsWith("Paste") ? "#B3261E" : "#1E7A4F", marginTop:4 }}>{note[l.id]}</div>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const YT_API = { promise: null };
function loadYouTubeApi() {
  if (YT_API.promise) return YT_API.promise;
  YT_API.promise = new Promise(resolve => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return YT_API.promise;
}
const youtubeId = (url) => { const m = (url||"").match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/); return m ? m[1] : null; };
const isVideoFile = (mat) => !!mat.storagePath || /\.(mp4|webm|mov|m4v|ogv)(\?|$)/i.test(mat.url || "");

// Video step. Uploaded files and YouTube pause at each question; other hosts (Drive, Vimeo)
// cannot be controlled from here, so their questions sit under the player.
function VideoStep({ mat, questions, saved, canSubmit, onSubmit }) {
  const yt = youtubeId(mat.url);
  const file = isVideoFile(mat);
  // A YouTube video that cannot be embedded (private, embedding turned off, removed) must not trap the student:
  // its questions then sit under the player, like those of other hosts.
  const [ytFailed, setYtFailed] = useState(false);
  const controllable = !!((yt && !ytFailed) || file);
  const [answers, setAnswers] = useState({});
  const [pending, setPending] = useState(null);
  const [saving, setSaving] = useState(false);
  const videoRef = useRef(null);
  const ytBox = useRef(null);
  const player = useRef(null);
  const stateRef = useRef({});
  stateRef.current = { answers, pending };

  useEffect(() => {
    let dead = false;
    if (file) {
      player.current = {
        time: () => videoRef.current?.currentTime || 0,
        duration: () => videoRef.current?.duration || 0,
        ended: () => !!videoRef.current?.ended,
        pause: () => videoRef.current?.pause(),
        play: () => videoRef.current?.play().catch(() => {}),
        seek: (t) => { if (videoRef.current) videoRef.current.currentTime = t; },
      };
    } else if (yt && !ytFailed) {
      loadYouTubeApi().then(YT => {
        if (dead || !ytBox.current) return;
        // playsinline keeps the video on the page on iPhone, so the questions can still appear over it.
        const p = new YT.Player(ytBox.current, {
          videoId: yt, width:"100%", height:"100%",
          playerVars:{ rel:0, fs:0, modestbranding:1, playsinline:1 },
          events:{ onError: (e) => { if (!dead && [2, 100, 101, 150, 153].includes(e.data)) setYtFailed(true); } },
        });
        player.current = {
          time: () => p.getCurrentTime?.() || 0,
          duration: () => p.getDuration?.() || 0,
          ended: () => p.getPlayerState?.() === 0,
          pause: () => p.pauseVideo?.(),
          play: () => p.playVideo?.(),
          seek: (t) => p.seekTo?.(t, true),
        };
      });
    }
    return () => { dead = true; player.current = null; };
  }, [file, yt, ytFailed]);

  // Questions sit at even points through the video; skipping ahead returns to the first unanswered one.
  useEffect(() => {
    if (!controllable || saved || !questions.length) return;
    const id = setInterval(() => {
      const p = player.current;
      const { answers: a, pending: open } = stateRef.current;
      if (!p || open !== null) return;
      const d = p.duration();
      if (!d && !p.ended()) return;
      const next = questions.findIndex((_, i) => a[i] === undefined);
      if (next < 0) return;
      const at = d * (next + 1) / (questions.length + 1);
      // Some files don't report a duration, so their remaining questions come at the end.
      if (p.ended() || p.time() >= at) { p.pause(); if (Number.isFinite(at)) p.seek(at); setPending(next); }
    }, 400);
    return () => clearInterval(id);
  }, [controllable, saved, questions]);

  const allAnswered = questions.every((_, i) => answers[i] !== undefined);
  const correct = questions.filter((q,i) => isCorrect(q, answers[i])).length;
  const submit = async () => { setSaving(true); await onSubmit(correct, questions.length); setSaving(false); };
  const resume = () => { setPending(null); player.current?.play(); };

  const open = pending !== null ? questions[pending] : null;
  return (
    <div>
      <div style={{ position:"relative", aspectRatio:"16 / 9", background:"#100E35", borderRadius:16, overflow:"hidden" }}>
        {file && <video ref={videoRef} src={mat.url} controls controlsList="nofullscreen nodownload" playsInline style={{ width:"100%", height:"100%", display:"block" }} />}
        {yt && !ytFailed && <div style={{ width:"100%", height:"100%" }}><div ref={ytBox} /></div>}
        {yt && ytFailed && (
          <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:12, padding:20, textAlign:"center", color:"white" }}>
            <div style={{ fontSize:15, fontWeight:700 }}>{t("This video cannot play on this page.")}</div>
            <a href={`https://www.youtube.com/watch?v=${yt}`} target="_blank" rel="noreferrer" style={{ background:"#C9973A", color:"#15225A", padding:"10px 18px", borderRadius:12, fontWeight:800, textDecoration:"none" }}>{t("Watch on YouTube")}</a>
            <div style={{ fontSize:13, opacity:.85 }}>{t("Then answer the questions below.")}</div>
          </div>
        )}
        {!controllable && !yt && <iframe title={mat.title||"Lesson video"} src={embedSrc(mat.url)} allowFullScreen frameBorder="0" style={{ width:"100%", height:"100%", display:"block" }} />}
        {open && (
          <div style={{ position:"absolute", inset:0, background:"rgba(16,14,53,.88)", display:"flex", alignItems:"center", justifyContent:"center", padding:14, overflowY:"auto" }}>
            <div style={{ background:"white", borderRadius:16, padding:"16px 18px", width:"100%", maxWidth:520, margin:"auto" }}>
              <div style={{ fontSize:12, fontWeight:800, color:"#5F4FD9", marginBottom:6 }}>Question {pending+1} of {questions.length}</div>
              <div style={{ fontSize:15, fontWeight:700, lineHeight:1.4, marginBottom:10 }}>{open.q}</div>
              <QuestionInput q={open} value={answers[pending]} reviewed={answers[pending] !== undefined} onChange={v => setAnswers(a => ({ ...a, [pending]: v }))} />
              {answers[pending] !== undefined && (
                <button onClick={resume} style={{ marginTop:12, width:"100%", padding:11, borderRadius:12, border:"none", background:"#5F4FD9", color:"white", fontWeight:800, cursor:"pointer" }}>
                  {isCorrect(open, answers[pending]) ? t("Correct! Continue the video") : t("Not quite. Continue the video")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!saved && !controllable && questions.map((q,i) => (
        <div key={i} style={{ background:"#F7F7FB", borderRadius:14, padding:"14px 16px", marginTop:12 }}>
          <div style={{ fontSize:14.5, fontWeight:700, marginBottom:10 }}>{i+1}. {q.q}</div>
          <QuestionInput q={q} value={answers[i]} reviewed={answers[i] !== undefined} onChange={v => setAnswers(a => ({ ...a, [i]: v }))} />
        </div>
      ))}

      <div style={{ display:"flex", alignItems:"center", gap:12, marginTop:14, flexWrap:"wrap" }}>
        <div style={{ flex:1, minWidth:180, fontSize:13, color:"#6E6C8A", lineHeight:1.45 }}>
          {saved ? (saved.count ? t("Submitted: {c} of {n} correct.", { c: saved.correct, n: saved.count }) : t("Submitted."))
            : !questions.length ? t("Watch the video, then submit this step.")
            : controllable ? t("The video stops {n} times for a question. Answered: {a} of {n}.", { n: questions.length, a: Object.keys(answers).length })
            : t("Answer the questions while you watch. Answered: {a} of {n}.", { n: questions.length, a: Object.keys(answers).length })}
        </div>
        {!saved && canSubmit && <SubmitBtn disabled={!allAnswered || saving} onClick={submit}>{saving ? t("Submitting...") : t("Submit video")}</SubmitBtn>}
      </div>
    </div>
  );
}

// Presentation step: the deck reports the current slide, and Submit opens on the last one.
function DeckStep({ lesson, saved, canSubmit, onSubmit }) {
  const frame = useRef(null);
  const [slide, setSlide] = useState({ slide:1, total:0 });
  const [reachedEnd, setReachedEnd] = useState(false);
  const [saving, setSaving] = useState(false);
  const src = `/decks/${lesson.id}.html`;
  useEffect(() => {
    const onMsg = (e) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== "ielts8-deck") return;
      setSlide(e.data);
      if (e.data.slide >= e.data.total) setReachedEnd(true);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);
  const submit = async () => { setSaving(true); await onSubmit(); setSaving(false); };
  return (
    <div>
      <iframe ref={frame} title={`Presentation: ${cleanTitle(lesson.title)}`} src={src} allowFullScreen frameBorder="0"
        style={{ width:"100%", aspectRatio:"16 / 10", display:"block", borderRadius:16, background:"#100E35" }} />
      <div style={{ display:"flex", alignItems:"center", gap:12, marginTop:14, flexWrap:"wrap" }}>
        <div style={{ flex:1, minWidth:180, fontSize:13, color:"#6E6C8A", lineHeight:1.45 }}>
          {saved ? t("Submitted.") : reachedEnd ? t("You reached the last slide.") : `${t("Go through all the slides to submit.")}${slide.total ? ` ${t("Slide {a} of {n}.", { a: slide.slide, n: slide.total })}` : ""}`}{" "}
          <a href={src} target="_blank" rel="noreferrer" style={{ color:"#5F4FD9", fontWeight:700 }}>{t("Open in a new tab")}</a>
        </div>
        {!saved && canSubmit && <SubmitBtn disabled={!reachedEnd || saving} onClick={submit}>{saving ? t("Submitting...") : t("Submit presentation")}</SubmitBtn>}
      </div>
    </div>
  );
}

// The author's own decks, shown next to a lesson's main deck. They are optional and do not count towards the step.
const EXTRA_DECKS = {
  "1-1": [{ file:"b1-c1-idioms-sentences", title:"B1 to C1: idioms and sentences" }],
  "1-4": [{ file:"writing-5-to-6", title:"5.0 to 6.0: Task 2 grammar, vocabulary and topics" }],
  "1-5": [{ file:"b1-c1-phrases-idioms", title:"B1 to C1: phrases, idioms and speaking grammar" }],
  "3-2": [{ file:"describing-a-person", title:"Describing a person" }],
};

// Extra topics added to a lesson from code (files in public/course/...): a full lesson video,
// short vertical clips and the essay skeleton for the topic. Shown under the lesson steps.
const EXTRA_TOPICS = {
  "5-1": [{
    title:"IELTS Writing Task 1: Maps",
    video:{ src:"/course/maps/maps-lesson.mp4", title:"Writing Task 1 Maps: full lesson", time:"12 min" },
    clips:[
      { src:"/course/maps/maps-1-introduction.mp4", title:"1 of 3: Introduction" },
      { src:"/course/maps/maps-2-overview.mp4", title:"2 of 3: Overview" },
      { src:"/course/maps/maps-3-details.mp4", title:"3 of 3: Details" },
    ],
    skeleton:"map",
  }],
};

function ExtraTopics({ topics }) {
  return topics.map(tp => {
    const sk = SKELETONS[tp.skeleton];
    return (
      <div key={tp.title} style={{ background:"white", border:"1px solid #ECEBF3", borderRadius:20, padding:16, marginBottom:20 }}>
        <div style={{ display:"inline-block", background:"#FFF4DF", color:"#8A6414", borderRadius:999, padding:"4px 11px", fontSize:12, fontWeight:800, marginBottom:8 }}>{t("Extra topic")}</div>
        <h3 style={{ margin:"0 0 12px", fontSize:19, fontWeight:800 }}>{tp.title}</h3>
        {tp.video && (
          <>
            <video src={tp.video.src} controls playsInline preload="metadata" style={{ width:"100%", aspectRatio:"16 / 9", display:"block", borderRadius:16, background:"#100E35" }} />
            <div style={{ fontSize:13, color:"#6E6C8A", margin:"6px 0 14px" }}>{tp.video.title} · {tp.video.time}</div>
          </>
        )}
        {tp.clips && tp.clips.length > 0 && (
          <>
            <div style={{ fontWeight:800, fontSize:15, marginBottom:8 }}>{t("Short version in 3 parts")}</div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))", gap:12, marginBottom:14 }}>
              {tp.clips.map(c => (
                <div key={c.src}>
                  <video src={c.src} controls playsInline preload="metadata" style={{ width:"100%", aspectRatio:"9 / 16", display:"block", borderRadius:14, background:"#100E35", objectFit:"cover" }} />
                  <div style={{ fontSize:12.5, fontWeight:700, marginTop:5 }}>{c.title}</div>
                </div>
              ))}
            </div>
          </>
        )}
        {sk && (
          <details style={{ background:"#F7F7FB", borderRadius:14, padding:"10px 14px" }}>
            <summary style={{ cursor:"pointer", fontWeight:800, fontSize:14 }}>{t("Essay skeleton")}: {sk.title} · {sk.words}</summary>
            {sk.paragraphs.map(pg => (
              <div key={pg.label} style={{ marginTop:10 }}>
                <div style={{ fontSize:11.5, fontWeight:800, letterSpacing:".06em", textTransform:"uppercase", color:"#5F4FD9" }}>{pg.label}</div>
                <div style={{ fontSize:14, lineHeight:1.55 }}>{pg.frame}</div>
              </div>
            ))}
            {sk.phrases && <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginTop:10 }}>{sk.phrases.map(ph => <span key={ph} style={{ background:"white", borderRadius:8, padding:"3px 9px", fontSize:12.5, fontWeight:600 }}>{ph}</span>)}</div>}
          </details>
        )}
      </div>
    );
  });
}

function ExtraDecks({ decks }) {
  const [open, setOpen] = useState(null);
  return (
    <div style={{ marginTop:18, borderTop:"1px solid #ECEBF3", paddingTop:14 }}>
      <div style={{ fontWeight:800, fontSize:15, marginBottom:8 }}>{t("Extra presentations")}</div>
      <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
        {decks.map(d => (
          <button key={d.file} aria-pressed={open===d.file} onClick={() => setOpen(open===d.file ? null : d.file)} style={{ padding:"8px 14px", borderRadius:999, border:"none", cursor:"pointer", fontFamily:"inherit", fontSize:13, fontWeight:700, background:open===d.file?"#5F4FD9":"#F1EFFC", color:open===d.file?"white":"#14123F" }}>{d.title}</button>
        ))}
      </div>
      {open && (
        <div style={{ marginTop:12 }}>
          <iframe key={open} title={decks.find(d => d.file===open).title} src={`/decks/extra/${open}.html`} allowFullScreen frameBorder="0" style={{ width:"100%", aspectRatio:"16 / 10", display:"block", borderRadius:16, background:"#100E35" }} />
          <a href={`/decks/extra/${open}.html`} target="_blank" rel="noreferrer" style={{ display:"inline-block", marginTop:8, fontSize:13, color:"#5F4FD9", fontWeight:700 }}>{t("Open in a new tab")}</a>
        </div>
      )}
    </div>
  );
}

const SubmitBtn = ({ disabled, onClick, children }) => (
  <button onClick={onClick} disabled={disabled} style={{ padding:"11px 22px", borderRadius:12, border:"none", fontWeight:800, fontSize:14, background:disabled?"#E7E6F0":"#5F4FD9", color:disabled?"#8B8AA6":"white", cursor:disabled?"not-allowed":"pointer" }}>{children}</button>
);

function LessonPage({ lesson, session, setPage, isAdmin, openLesson, openPractice }) {
  const [addType, setAddType] = useState("video");
  const [addSection, setAddSection] = useState("topic"); // topic | discussion | hometask
  const [addUrl, setAddUrl] = useState("");
  const [addFile, setAddFile] = useState(null);
  const [uploadPct, setUploadPct] = useState(null);
  const [addTitle, setAddTitle] = useState("");
  const [addText, setAddText] = useState("");
  const [myProgress, setMyProgress] = useState({});
  const [saving, setSaving] = useState(false);
  const [materials, setMaterials] = useState(lesson.materials || []);
  const [submission, setSubmission] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [activeStep, setActiveStep] = useState(null);
  const [kahootLinks, setKahootLinks] = useState({});
  const finishing = useRef(false);

  useEffect(() => { FB.getKahootLinks().then(setKahootLinks).catch(() => {}); }, []);

  useEffect(() => {
    setLoaded(false); setActiveStep(null); finishing.current = false;
    Promise.all([
      FB.getLessonMaterials(lesson.id).then(mats => setMaterials(mats || [])),
      FB.getProgress(session.email).then(setMyProgress),
      FB.getSubmissions(session.email).then(s => setSubmission(s[lesson.id] || null)),
    ]).finally(() => setLoaded(true));
  }, [lesson.id, session.email]);

  const lp = myProgress[lesson.id] || {};
  const stepsDone = lp.steps || {};
  const lessonVideo = materials.find(m => m.type === "video");
  const vQuestions = videoQuestions(lesson);
  const hasAssignment = !!lesson.assignment;

  // A step without content (no video uploaded yet, no deck for mock tests) is left out.
  const steps = [
    lessonVideo && { key:"video", label:"Video", done:!!stepsDone.video },
    hasDeck(lesson) && { key:"slides", label:"Presentation", done:!!stepsDone.slides },
    { key:"test", label:"Test", done:!!stepsDone.test || lp.quizScore != null },
    hasAssignment && { key:"assignment", label:"Assignment", done:assignmentDone(lesson, lp, submission) },
    LESSON_WORDS[lesson.id] && { key:"words", label:"Words", done:!!stepsDone.words, optional:true },
    LESSON_EXTRAS[lesson.id] && { key:"kahoot", label:"Kahoot", done:!!stepsDone.kahoot, optional:true },
    { key:"results", label:"Results", done:false, optional:true },
  ].filter(Boolean);
  // The Words step is optional, so it never holds back the lesson or the next module.
  const firstOpen = steps.findIndex(s => !s.done && !s.optional);
  const free = isAdmin || !!lp.quizDone;
  // Optional steps (Words) are open to everyone from the start.
  const isLocked = (i) => !free && !steps[i].optional && firstOpen !== -1 && i > firstOpen;
  // A finished lesson opens on its Results summary.
  const current = activeStep || (firstOpen === -1 ? "results" : steps[firstOpen].key);
  const currentIdx = steps.findIndex(s => s.key === current);
  const allStepsDone = firstOpen === -1;

  const [openToast, setOpenToast] = useState("");
  const [party, setParty] = useState(null); // { gain, big } while confetti plays
  const toast = (msg) => { setOpenToast(msg); setTimeout(() => setOpenToast(""), 2600); };

  // Finishing every step completes the lesson, which is what unlocks the next module.
  const DONE_POINTS = 30;
  useEffect(() => {
    if (!loaded || isAdmin || lp.quizDone || !allStepsDone || finishing.current) return;
    finishing.current = true;
    (async () => {
      const cur = await FB.getProgress(session.email);
      const lpc = cur[lesson.id] || {};
      if (lpc.quizDone) return;
      const updated = { ...lpc, quizDone:true, points:(lpc.points||0)+DONE_POINTS, completedAt:new Date().toISOString() };
      await FB.setProgress(session.email, { [lesson.id]: updated });
      setMyProgress(prev => ({ ...prev, [lesson.id]: updated }));
      toast(`+${DONE_POINTS} ${t("pts")} · ${t("lesson completed!")}`);
    })().catch(() => { finishing.current = false; });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, allStepsDone, lp.quizDone, isAdmin, lesson.id, session.email]);

  const submitStep = async (key, data, gain) => {
    try {
      const updated = await saveStep(session.email, lesson.id, key, { ...data, at:new Date().toISOString() }, gain);
      const finished = !!updated?.quizDone && !lp.quizDone;
      setMyProgress(prev => ({ ...prev, [lesson.id]: updated }));
      if (gain || finished) { setParty({ gain, big: finished, id: Date.now() }); setTimeout(() => setParty(null), 3800); }
      window.dispatchEvent(new Event("ielts8:progress"));
      // Other steps move on to the next open one. The optional Words step stays put so the student sees the saved result.
      setActiveStep(key === "words" || key === "kahoot" ? key : null);
      toast(gain ? `${t("Submitted")} · +${gain} ${t("pts")}` : t("Submitted"));
    } catch (e) { alert("Could not submit: " + e.message); }
  };

  const saveMaterial = async () => {
    if (!addTitle || (!addUrl && !addFile)) return;
    setSaving(true);
    try {
      let url = addUrl.trim(), storagePath = null;
      if (addFile) {
        const up = await FB.uploadLessonFile(lesson.id, addFile, setUploadPct);
        url = up.url; storagePath = up.path;
      }
      const current = await FB.getLessonMaterials(lesson.id);
      const newMat = { type: addType, section: addSection, url, title: addTitle, text: addText.trim(), id: Date.now(), ...(storagePath ? { storagePath } : {}) };
      const updated = [...(current || []), newMat];
      await FB.setLessonMaterials(lesson.id, updated);
      setMaterials(updated);
      setAddUrl(""); setAddTitle(""); setAddText(""); setAddFile(null);
    } catch(e) { alert("Failed to save: " + e.message); }
    setUploadPct(null);
    setSaving(false);
  };

  const deleteMaterial = async (mid) => {
    setSaving(true);
    try {
      const current = await FB.getLessonMaterials(lesson.id);
      const target = (current || []).find(m => m.id === mid);
      if (target?.storagePath) await FB.deleteLessonFile(target.storagePath).catch(() => {});
      const updated = (current || []).filter(m => m.id !== mid);
      await FB.setLessonMaterials(lesson.id, updated);
      setMaterials(updated);
    } catch(e) { alert("Failed to delete: " + e.message); }
    setSaving(false);
  };

  // award points the first time a student opens a material
  const isOpened = (mat) => (lp.openedMaterials || []).includes(mat.id);
  const awardOpen = async (mat) => {
    if (isOpened(mat)) return;
    try {
      const cur = await FB.getProgress(session.email);
      const lpc = cur[lesson.id] || {};
      const opened = lpc.openedMaterials || [];
      if (opened.includes(mat.id)) return;
      const updated = { ...lpc, openedMaterials: [...opened, mat.id], points: (lpc.points||0) + OPEN_POINTS };
      await FB.setProgress(session.email, { [lesson.id]: updated });
      setMyProgress(prev => ({ ...prev, [lesson.id]: updated }));
      toast(`+${OPEN_POINTS} ${t("pts")} · ${t("material opened")}`);
    } catch(e) {}
  };

  const SECTIONS = [
    { key:"topic",      label:"IELTS Topic", accent:"#5F4FD9", bg:"#F1EFFC" },
    { key:"discussion", label:"Discussion",  accent:"#B8620A", bg:"#FDF3E3" },
    { key:"hometask",   label:"Hometask",    accent:"#2F7D4A", bg:"#E9F6EC" },
  ];

  // one material card (shared across the three sections)
  const renderMat = (mat) => {
    const isYt = mat.type==="video" && youtubeId(mat.url);
    const isFile = mat.type==="video" && isVideoFile(mat);
    const opened = isOpened(mat);
    return (
      <div key={mat.id} style={{ background:"white", borderRadius:16, padding:14, marginBottom:12, border:"1px solid #ECEBF3" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap" }}>
          <span style={{ width:38, height:38, borderRadius:12, display:"flex", alignItems:"center", justifyContent:"center", fontSize:18, background:"#F1EFFC", flexShrink:0 }}>{mat.type==="video"?"🎬":mat.type==="presentation"?"📊":mat.type==="pdf"?"📄":"🔗"}</span>
          <div style={{ flex:1, minWidth:110 }}>
            <div style={{ fontSize:14, fontWeight:700, lineHeight:1.25 }}>{mat.title}</div>
            <div style={{ fontSize:12, color:"#8B8AA6", marginTop:1, textTransform:"capitalize" }}>{mat.type}{mat===lessonVideo?" · lesson video":""}{opened ? " · opened" : ` · +${OPEN_POINTS} pts`}</div>
          </div>
          <a href={mat.url} target="_blank" rel="noreferrer" onClick={() => awardOpen(mat)}
            style={{ padding:"7px 14px", borderRadius:999, background:"#5F4FD9", color:"white", textDecoration:"none", fontSize:12.5, fontWeight:700, flexShrink:0 }}>{t("Open")}</a>
          {isAdmin && <button aria-label={`Delete ${mat.title}`} onClick={() => deleteMaterial(mat.id)} style={{ width:30, height:30, borderRadius:10, border:"none", background:"#F4F4F8", color:"#8B8AA6", cursor:"pointer", flexShrink:0, fontSize:13 }}>✕</button>}
        </div>
        {isYt && mat!==lessonVideo && (
          <iframe width="100%" height="220" title={mat.title||"Video"} src={`https://www.youtube.com/embed/${youtubeId(mat.url)}`} frameBorder="0" allowFullScreen style={{ display:"block", borderRadius:12, marginTop:12 }} />
        )}
        {isFile && mat!==lessonVideo && <video src={mat.url} controls style={{ width:"100%", display:"block", borderRadius:12, marginTop:12 }} />}
        {mat.text && <div style={{ marginTop:10, fontSize:13.5, color:"#55536F", lineHeight:1.6, whiteSpace:"pre-line" }}>{mat.text}</div>}
      </div>
    );
  };

  // The lesson video is already step 1, so students don't see it twice. The teacher still needs it here to delete it.
  const extraMaterials = materials.filter(m => isAdmin || m !== lessonVideo);
  const testSaved = stepsDone.test;
  const accept = addType==="video" ? "video/*" : addType==="pdf" ? "application/pdf" : addType==="presentation" ? ".pdf,.ppt,.pptx" : undefined;

  return (
    <div style={{ maxWidth:1040, margin:"0 auto", padding:"4px 0 40px" }}>
      <button onClick={() => setPage("courses")} style={{ border:"none", background:"none", color:"#6E6C8A", fontWeight:700, fontSize:13, cursor:"pointer", padding:0, marginBottom:8, fontFamily:"inherit" }}>{t("← My Courses")}</button>
      <div style={{ display:"flex", alignItems:"flex-start", gap:10, marginBottom:16, flexWrap:"wrap" }}>
        <div style={{ flex:1, minWidth:220 }}>
          <h2 style={{ margin:0, fontSize:22, fontWeight:800, lineHeight:1.25 }}>{`${t("Lesson")} ${lessonNo(lesson)}: `}{cleanTitle(lesson.title)}</h2>
          <div style={{ fontSize:13, color:"#6E6C8A", marginTop:4 }}>{lp.quizDone ? t("Lesson completed") : pickMotivation(lesson.id)}{lp.points ? ` · ${lp.points} ${t("pts")}` : ""}</div>
        </div>
        <span style={{ fontSize:11, padding:"4px 11px", borderRadius:999, background:TC[lesson.tag]||"#94a3b8", color:TT(lesson.tag), fontWeight:700, flexShrink:0 }}>{lesson.tag}</span>
      </div>

      {lesson.guideUrl && (
        <a href={lesson.guideUrl} target="_blank" rel="noreferrer" style={{ display:"flex", alignItems:"center", gap:12, textDecoration:"none", background:"#14123F", color:"white", borderRadius:14, padding:"12px 16px", marginBottom:14 }}>
          <span style={{ flex:1, minWidth:0, fontWeight:700, fontSize:14 }}>{t("Open Interactive Writing Guide")}</span>
          <span style={{ fontSize:13, fontWeight:700 }}>{t("Open ↗")}</span>
        </a>
      )}

      {/* steps */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(96px,1fr))", gap:8, marginBottom:14 }}>
        {steps.map((s,i) => {
          const locked = isLocked(i);
          const on = s.key === current;
          return (
            <button key={s.key} disabled={locked} aria-current={on ? "step" : undefined} onClick={() => setActiveStep(s.key)}
              style={{ padding:"10px 8px", borderRadius:14, border:`2px solid ${on?"#5F4FD9":"transparent"}`, background:s.done?"#E9F6EC":on?"#F1EFFC":"#F7F7FB", color:locked?"#A9A8BD":"#14123F", cursor:locked?"not-allowed":"pointer", fontWeight:700, fontSize:13, fontFamily:"inherit", minWidth:0 }}>
              <span style={{ display:"block", fontSize:11.5, color:s.done?"#3F9C5B":locked?"#A9A8BD":"#5F4FD9", fontWeight:800 }}>{s.key==="results"?t("Summary"):s.done?t("✓ Submitted"):locked?t("🔒 Locked"):s.optional?t("Optional"):`${t("Step")} ${i+1}`}</span>
              <span style={{ display:"block", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t(s.label)}</span>
            </button>
          );
        })}
      </div>

      <div style={{ background:"white", border:"1px solid #ECEBF3", borderRadius:20, padding:16, marginBottom:20 }}>
        {!loaded && <div style={{ padding:30, textAlign:"center", color:"#8B8AA6" }}>{t("Loading the lesson...")}</div>}
        {loaded && current==="video" && lessonVideo && (
          <VideoStep key={lessonVideo.id} mat={lessonVideo} questions={vQuestions} saved={stepsDone.video} canSubmit={!isAdmin}
            onSubmit={(correct, count) => submitStep("video", { correct, count }, correct * VIDEO_POINTS)} />
        )}
        {loaded && current==="slides" && (
          <>
            <DeckStep lesson={lesson} saved={stepsDone.slides} canSubmit={!isAdmin} onSubmit={() => submitStep("slides", {}, SLIDES_POINTS)} />
            {EXTRA_DECKS[lesson.id] && <ExtraDecks decks={EXTRA_DECKS[lesson.id]} />}
          </>
        )}
        {loaded && current==="test" && (
          <div style={{ padding:"10px 6px" }}>
            <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800 }}>{t("Lesson test")}</h3>
            <p style={{ margin:"0 0 14px", fontSize:14, color:"#55536F", lineHeight:1.55 }}>{t("{n} questions, 30 minutes. Answer every question, then submit to see your score and the correct answers.", { n: testQuestions(lesson).length })}</p>
            {testSaved && <div style={{ background:"#E9F6EC", color:"#1D5E31", borderRadius:12, padding:"10px 14px", fontWeight:700, fontSize:14, marginBottom:14 }}>{t("Last result")}: {Math.round(testSaved.score/testSaved.total*100)}% · {t("Best")}: {Math.round(testSaved.best/testSaved.total*100)}% · {t("Attempts")}: {testSaved.attempts}</div>}
            <SubmitBtn onClick={() => setPage("quiz")}>{testSaved ? t("Retake the test") : isAdmin ? t("Preview the test") : t("Start the test")}</SubmitBtn>
          </div>
        )}
        {loaded && current==="words" && LESSON_WORDS[lesson.id] && (() => {
          // Lessons that have a grammar unit in the Workbook link straight to it.
          const unit = WORKBOOK_LEVELS.c.grammarUnits.find(g => g.lesson === lesson.n);
          return (
            <WordGames key={lesson.id} words={LESSON_WORDS[lesson.id]} saved={stepsDone.words} canSubmit={!isAdmin}
              onSubmit={(r) => submitStep("words", r, stepsDone.words ? 0 : WORDS_POINTS)}
              onWorkbook={unit ? () => { try { sessionStorage.setItem("lms_workbook_open", `c|g-${unit.id}`); } catch (e) { /* opens the first unit instead */ } setPage("workbook"); } : null} />
          );
        })()}
        {loaded && current==="kahoot" && LESSON_EXTRAS[lesson.id] && (
          <KahootStep key={lesson.id} extra={LESSON_EXTRAS[lesson.id]} lessonN={lessonNo(lesson)} isAdmin={isAdmin}
            link={kahootLinks[lesson.id] || ""} saved={stepsDone.kahoot}
            onSaveLink={async (url) => { await FB.setKahootLink(lesson.id, url); setKahootLinks(prev => ({ ...prev, [lesson.id]: url })); }}
            onDone={() => submitStep("kahoot", {}, stepsDone.kahoot ? 0 : 10)} />
        )}
        {loaded && current==="results" && (
          <ResultsStep lessonN={lessonNo(lesson)} extra={LESSON_EXTRAS[lesson.id]} words={LESSON_WORDS[lesson.id]} steps={steps}
            stepsDone={stepsDone} lp={lp} submission={submission} onOpenStep={(k) => { setActiveStep(k); window.scrollTo(0, 0); }} />
        )}
        {loaded && current==="assignment" && hasAssignment && (() => {
          const hw = HOMEWORK[lesson.id];
          const sk = skeletonOf(lesson);
          const stepDone = steps[currentIdx].done;
          return (
            <div style={{ padding:"10px 6px" }}>
              <h3 style={{ margin:"0 0 6px", fontSize:18, fontWeight:800 }}>{t("Homework")}{hw ? `: ${hw.kind}` : ""}</h3>
              <p style={{ margin:"0 0 14px", fontSize:14, color:"#55536F", lineHeight:1.6, whiteSpace:"pre-line" }}>{hw ? `${hw.title}. ${hw.intro} ${t("{n} questions, marked automatically.", { n: hw.questions.length })}` : cleanTitle(lesson.assignment.prompt)}</p>
              {submission?.score != null && <div style={{ background:"#E9F6EC", color:"#1D5E31", borderRadius:12, padding:"10px 14px", fontWeight:700, fontSize:14, marginBottom:14 }}>{t("Last result")}: {Math.round(submission.score/submission.total*100)}%</div>}
              {submission?.ai && <div style={{ background:"#E9F6EC", color:"#1D5E31", borderRadius:12, padding:"10px 14px", fontWeight:700, fontSize:14, marginBottom:14 }}>{t("AI estimate")}: Band {Number(submission.ai.overall).toFixed(1)}</div>}
              {!submission?.ai && submission?.rubric?.overall != null && <div style={{ background:"#E9F6EC", color:"#1D5E31", borderRadius:12, padding:"10px 14px", fontWeight:700, fontSize:14, marginBottom:14 }}>{t("Self-assessed")} Band {submission.rubric.overall}</div>}
              {sk && <div style={{ marginBottom:16 }}><SkeletonCard sk={sk} /></div>}
              <SubmitBtn onClick={() => setPage("assignment")}>{stepDone ? t("Open: review or retry") : hw ? t("Start the homework") : t("Write and submit")}</SubmitBtn>
            </div>
          );
        })()}
        {loaded && steps[currentIdx]?.done && currentIdx < steps.length-1 && (
          <div style={{ textAlign:"right", marginTop:12 }}>
            <button onClick={() => setActiveStep(steps[currentIdx+1].key)} style={{ border:"none", background:"none", color:"#5F4FD9", fontWeight:800, fontSize:14, cursor:"pointer", fontFamily:"inherit" }}>{t("Next step")}: {t(steps[currentIdx+1].label)} →</button>
          </div>
        )}
      </div>

      {PRACTICE[lesson.id] && (
        <div style={{ background:"white", border:"1px solid #ECEBF3", borderRadius:20, padding:16, marginBottom:20 }}>
          <div style={{ fontWeight:800, fontSize:16, marginBottom:4 }}>{t("Practice recordings")}</div>
          <div style={{ fontSize:13, color:"#6E6C8A", marginBottom:12 }}>{t("Extra listening with 10 questions each, marked automatically. Try them as many times as you like.")}</div>
          {PRACTICE[lesson.id].map(p => (
            <button key={p.title} onClick={() => openPractice(p)} style={{ display:"flex", alignItems:"center", gap:12, width:"100%", textAlign:"left", background:"#F7F7FB", border:"none", borderRadius:14, padding:"12px 16px", marginBottom:8, cursor:"pointer", fontFamily:"inherit", color:"#14123F" }}>
              <span style={{ flex:1, fontWeight:700, fontSize:14 }}>{p.title}</span>
              <span aria-hidden="true" style={{ color:"#5F4FD9", fontSize:18 }}>›</span>
            </button>
          ))}
        </div>
      )}

      <LessonMocks key={lesson.id} email={session.email} store={{ load: () => FB.getMocks(session.email), save: (m) => FB.setMocks(session.email, m) }}
        skill={lesson.tag} task={/Task 1/.test(lesson.title) ? "Task 1" : "Task 2"}
        onWriting={(task) => { try { sessionStorage.setItem(EXAM_KEY, task); } catch (e) { /* opens without the timer */ } setPage("essays"); window.scrollTo(0, 0); }} />

      {lesson.mockLink && (
        <button onClick={() => openLesson(lesson.mockLink)} style={{ display:"flex", alignItems:"center", gap:12, width:"100%", textAlign:"left", background:"#F1EFFC", border:"none", borderRadius:16, padding:"14px 18px", marginBottom:20, cursor:"pointer", fontFamily:"inherit", color:"#14123F" }}>
          <span style={{ flex:1, fontWeight:800, fontSize:14.5 }}>{t("Practise under test conditions: Mock Test 1")}</span>
          <span aria-hidden="true" style={{ color:"#5F4FD9", fontSize:18 }}>›</span>
        </button>
      )}

      {isAdmin && (
        <div style={{ background:"#F7F7FB", borderRadius:18, padding:18, marginBottom:20 }}>
          <div style={{ fontWeight:800, marginBottom:4 }}>Add material</div>
          <div style={{ fontSize:12.5, color:"#6E6C8A", marginBottom:12 }}>The first video added here becomes step 1 of the lesson, with its questions. Upload a file or paste a link.</div>
          <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
            {SECTIONS.map(s => (
              <button key={s.key} onClick={() => setAddSection(s.key)} style={{ padding:"6px 14px", borderRadius:20, border:"none", cursor:"pointer", fontSize:12, fontWeight:700, background:addSection===s.key?"#5F4FD9":"#ECEBF3", color:addSection===s.key?"white":"#55536F" }}>{s.label}</button>
            ))}
          </div>
          <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
            {[["video","Video"],["presentation","Slides"],["pdf","PDF"],["link","Link"]].map(([t,l]) => (
              <button key={t} onClick={() => { setAddType(t); setAddFile(null); }} style={{ padding:"6px 14px", borderRadius:20, border:"none", cursor:"pointer", fontSize:12, fontWeight:600, background:addType===t?"#14123F":"#ECEBF3", color:addType===t?"white":"#55536F" }}>{l}</button>
            ))}
          </div>
          <input aria-label="Title" placeholder="Title" value={addTitle} onChange={e=>setAddTitle(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"2px solid #E7E6F0", fontSize:14, marginBottom:8 }} />
          {addType !== "link" && (
            <label style={{ display:"block", padding:"10px 12px", borderRadius:10, border:"2px dashed #CFCCE6", background:"white", fontSize:13.5, marginBottom:8, cursor:"pointer" }}>
              <b style={{ color:"#5F4FD9" }}>Upload a file</b> {addFile ? `· ${addFile.name} (${Math.round(addFile.size/1048576)} MB)` : "from your computer"}
              <input type="file" accept={accept} style={{ display:"none" }} onChange={e => setAddFile(e.target.files?.[0] || null)} />
            </label>
          )}
          <input aria-label="Link" disabled={!!addFile} placeholder="Or paste a link (YouTube, Google Drive, Slides, Canva, PDF)" value={addUrl} onChange={e=>setAddUrl(e.target.value)} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"2px solid #E7E6F0", fontSize:14, marginBottom:8, opacity:addFile?.5:1 }} />
          <textarea aria-label="Notes" placeholder="Notes shown under the material (optional)" value={addText} onChange={e=>setAddText(e.target.value)} rows={2} style={{ width:"100%", padding:"10px 12px", borderRadius:10, border:"2px solid #E7E6F0", fontSize:14, marginBottom:8, resize:"vertical" }} />
          {uploadPct !== null && (
            <div style={{ height:8, background:"#ECEBF3", borderRadius:9, overflow:"hidden", marginBottom:8 }} role="progressbar" aria-valuenow={uploadPct} aria-valuemin={0} aria-valuemax={100}><div style={{ width:`${uploadPct}%`, height:"100%", background:"#5F4FD9" }} /></div>
          )}
          <SubmitBtn disabled={saving || !addTitle || (!addUrl && !addFile)} onClick={saveMaterial}>{uploadPct !== null ? `Uploading ${uploadPct}%` : saving ? "Saving..." : "Add material"}</SubmitBtn>
        </div>
      )}

      {EXTRA_TOPICS[lesson.id] && <ExtraTopics topics={EXTRA_TOPICS[lesson.id]} />}

      {extraMaterials.length > 0 && (
        <>
          <h3 style={{ margin:"0 0 12px", fontSize:18, fontWeight:800 }}>{t("More materials")}</h3>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))", gap:16, alignItems:"start" }}>
            {SECTIONS.map(sec => {
              const items = extraMaterials.filter(m => (m.section||"topic")===sec.key);
              if (!items.length) return null;
              return (
                <div key={sec.key}>
                  <div style={{ padding:"8px 13px", borderRadius:12, background:sec.bg, color:sec.accent, fontWeight:800, fontSize:13.5, marginBottom:10 }}>{t(sec.label)}</div>
                  {items.map(renderMat)}
                </div>
              );
            })}
          </div>
        </>
      )}

      {party && <Confetti key={party.id} big={party.big} />}
      {party && party.gain > 0 && <XpBurst key={"x" + party.id} amount={party.gain} />}
      {openToast && (
        <div role="status" style={{ position:"fixed", bottom:22, left:"50%", transform:"translateX(-50%)", background:"#14123F", color:"white", padding:"11px 20px", borderRadius:999, fontWeight:700, fontSize:13.5, boxShadow:"0 12px 30px rgba(0,0,0,.3)", zIndex:300, whiteSpace:"nowrap" }}>{openToast}</div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════
// ADMISSIONS ALLEY — universities + scholarships by IELTS band
// ══════════════════════════════════════════
const REGION_FLAG = { "Middle East":"🕌", "Italy":"🇮🇹", "Europe":"🇪🇺", "USA":"🇺🇸", "Australia":"🇦🇺" };
const REGIONS = ["All","Middle East","Italy","Europe","USA","Australia"];

const UNIVERSITIES = [
  // Middle East
  { name:"King Abdullah University of Science and Technology (KAUST)", country:"Saudi Arabia", city:"Thuwal", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall (no band below 6.0)", level:"Both", fields:"Engineering, Computer Science, Sciences", scholarship:"KAUST Fellowship — full tuition + monthly stipend, housing, medical", note:"Every admitted student is automatically funded — one of the most generous in the region." },
  { name:"New York University Abu Dhabi (NYUAD)", country:"UAE", city:"Abu Dhabi", region:"Middle East", minIELTS:7.0, bandNote:"7.0 overall recommended", level:"Bachelor", fields:"Engineering, Business, Sciences, Humanities", scholarship:"NYUAD Need-Based Aid — full tuition, housing, travel as needed", note:"Need-blind admission; strong applicants funded regardless of income." },
  { name:"Khalifa University", country:"UAE", city:"Abu Dhabi", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Engineering, Sciences, Medicine", scholarship:"Khalifa Scholarship — full tuition + stipend (grad)", note:"Well-funded STEM university with substantial merit awards." },
  { name:"Hamad Bin Khalifa University (HBKU)", country:"Qatar", city:"Doha", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Engineering, Computing, Public Policy", scholarship:"HBKU Graduate Scholarship — full tuition waiver + stipend", note:"Qatar's Education City with strong graduate research funding." },
  { name:"American University of Beirut (AUB)", country:"Lebanon", city:"Beirut", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Engineering, Business, Medicine", scholarship:"AUB Merit & Financial Aid — partial to substantial tuition support", note:"US-style university with a strong scholarship and aid tradition." },
  { name:"Koç University", country:"Turkey", city:"Istanbul", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall recommended", level:"Both", fields:"Engineering, Business, Sciences, Medicine", scholarship:"Koç Scholarship — full/partial tuition waiver, possible stipend + housing", note:"Top Turkish private university; merit scholarships cover most or all tuition." },
  { name:"Sabancı University", country:"Turkey", city:"Istanbul", region:"Middle East", minIELTS:6.0, bandNote:"6.0 overall typical (UG)", level:"Both", fields:"Engineering, Management, Natural Sciences", scholarship:"Sabancı Merit Scholarship — full tuition + stipend + accommodation", note:"Generous tiered merit awards for high achievers." },
  { name:"Bilkent University", country:"Turkey", city:"Ankara", region:"Middle East", minIELTS:6.5, bandNote:"6.5 overall typical", level:"Both", fields:"Engineering, Business, Sciences, Humanities", scholarship:"Bilkent Comprehensive Scholarship — full tuition, housing + stipend", note:"Comprehensive merit scholarships cover the full cost of study." },
  { name:"United Arab Emirates University (UAEU)", country:"UAE", city:"Al Ain", region:"Middle East", minIELTS:6.0, bandNote:"6.0 overall, 5.5 each band", level:"Both", fields:"Engineering, Business, Sciences, Medicine", scholarship:"UAEU Graduate Scholarship — tuition waiver + assistantship stipend", note:"Flagship public university with funded assistantships." },
  // Italy
  { name:"Politecnico di Milano", country:"Italy", city:"Milan", region:"Italy", minIELTS:6.0, bandNote:"6.0 overall (programme-dependent)", level:"Both", fields:"Engineering, Architecture, Design", scholarship:"Merit Scholarship + DSU Lombardia — tuition waiver + ~€5,000/yr grant", note:"Merit awards plus regional DSU grants make it a prime target." },
  { name:"Politecnico di Torino", country:"Italy", city:"Turin", region:"Italy", minIELTS:5.5, bandNote:"5.5 overall (programme-dependent)", level:"Both", fields:"Engineering, Architecture, ICT", scholarship:"TOP-UIC / EDISU Piemonte — tuition exemption + ~€4–7k/yr grant", note:"Internal merit scholarships plus EDISU grants for living costs + housing." },
  { name:"University of Bologna", country:"Italy", city:"Bologna", region:"Italy", minIELTS:6.0, bandNote:"6.0 overall (programme-dependent)", level:"Both", fields:"Economics, Engineering, Humanities", scholarship:"Unibo Study Grants + ER-GO — tuition waiver + ~€11,000/yr grant", note:"Oldest Western university; many study grants plus ER-GO DSU funding." },
  { name:"Sapienza University of Rome", country:"Italy", city:"Rome", region:"Italy", minIELTS:6.0, bandNote:"6.0 overall (programme-dependent)", level:"Both", fields:"Engineering, Sciences, Economics", scholarship:"Sapienza Merit + DiSCo Lazio — tuition waiver + ~€5,000/yr grant", note:"Income-based fees and DiSCo Lazio grants for non-EU students." },
  { name:"University of Padua", country:"Italy", city:"Padua", region:"Italy", minIELTS:6.0, bandNote:"6.0 overall (programme-dependent)", level:"Both", fields:"Engineering, Sciences, Economics", scholarship:"Padua Excellence Scholarship — ~€8,000/yr + tuition waiver + ESU grant", note:"Strong excellence scholarships for incoming international Master's students." },
  { name:"Bocconi University", country:"Italy", city:"Milan", region:"Italy", minIELTS:6.5, bandNote:"6.5 overall (programme-dependent)", level:"Both", fields:"Economics, Management, Finance", scholarship:"Bocconi Merit & International Awards — up to ~€13,000/yr tuition waiver", note:"Top business school with substantial merit-based tuition waivers." },
  { name:"University of Pavia", country:"Italy", city:"Pavia", region:"Italy", minIELTS:5.5, bandNote:"5.5 overall (programme-dependent)", level:"Both", fields:"Engineering, Economics, Sciences", scholarship:"UNIPV International Scholarship + EDiSU — ~€8,000/yr + free housing/meals", note:"Covers fees, stipend, housing and meals for top students." },
  { name:"Ca' Foscari University of Venice", country:"Italy", city:"Venice", region:"Italy", minIELTS:6.0, bandNote:"6.0 overall (programme-dependent)", level:"Both", fields:"Economics, Languages, Humanities", scholarship:"Ca' Foscari Welcome + Invest Your Talent in Italy — waiver + ~€8,000/yr", note:"Part of Invest Your Talent in Italy with internal grants." },
  // Europe
  { name:"Technical University of Munich (TUM)", country:"Germany", city:"Munich", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall (≈5.5 each)", level:"Both", fields:"Engineering, CS, Natural Sciences, Management", scholarship:"Deutschlandstipendium — €300/month (most programmes tuition-free)", note:"Tuition-free public university plus merit grants — low cost, high prestige." },
  { name:"RWTH Aachen University", country:"Germany", city:"Aachen", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Mechanical/Electrical Engineering, CS", scholarship:"DAAD + Deutschlandstipendium — living stipend (tuition-free)", note:"No tuition plus DAAD funding covers living costs." },
  { name:"Delft University of Technology (TU Delft)", country:"Netherlands", city:"Delft", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Aerospace, Civil Eng, CS, Architecture", scholarship:"Justus & Louise van Effen — full tuition + living allowance", note:"Top engineering school with full-ride excellence funding for non-EU." },
  { name:"University of Amsterdam", country:"Netherlands", city:"Amsterdam", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Business, Economics, Social Sciences, CS", scholarship:"Holland Scholarship — €5,000 first-year grant (non-EEA)", note:"Government-backed grant offsets first-year costs." },
  { name:"Lund University", country:"Sweden", city:"Lund", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 5.5 each band", level:"Both", fields:"Engineering, Life Sciences, Business, Law", scholarship:"Lund Global Scholarship — 25–100% tuition waiver", note:"Global scholarship plus Erasmus Mundus joint programmes." },
  { name:"KTH Royal Institute of Technology", country:"Sweden", city:"Stockholm", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 5.5 each band", level:"Master", fields:"Engineering, CS, Architecture", scholarship:"KTH + Swedish Institute Scholarships — full tuition (some full living)", note:"Institute waivers plus SI full scholarships and Erasmus Mundus." },
  { name:"Sciences Po", country:"France", city:"Paris", region:"Europe", minIELTS:7.0, bandNote:"7.0 overall, 6.5 each band", level:"Both", fields:"Political Science, International Affairs, Economics", scholarship:"Eiffel Excellence — monthly stipend, travel, insurance", note:"Eiffel programme funds top international students in policy/politics." },
  { name:"ETH Zürich", country:"Switzerland", city:"Zürich", region:"Europe", minIELTS:7.0, bandNote:"7.0 overall, 6.5 each band", level:"Master", fields:"Engineering, CS, Mathematics, Physics", scholarship:"Excellence Scholarship (ESOP) — full tuition + living stipend", note:"Competitive full-funding package at a world top-10 university." },
  { name:"Aalto University", country:"Finland", city:"Espoo", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall, 5.5 each band", level:"Both", fields:"Technology, Design, Business, Architecture", scholarship:"Aalto Scholarship — 50–100% tuition waiver", note:"Tiered waivers and Erasmus Mundus programmes for non-EU." },
  { name:"University of Amsterdam — Amsterdam Merit", country:"Netherlands", city:"Amsterdam", region:"Europe", minIELTS:6.5, bandNote:"6.5 overall", level:"Master", fields:"Business, Data Science, Law", scholarship:"Amsterdam Merit Scholarship — partial tuition for top non-EEA", note:"Additional merit route for outstanding master's applicants." },
  // USA
  { name:"Harvard University", country:"USA", city:"Cambridge, MA", region:"USA", minIELTS:7.0, bandNote:"7.0–7.5 overall", level:"Both", fields:"Engineering, Liberal Arts, Business, Sciences", scholarship:"Harvard Financial Aid Initiative — full need-based aid (tuition, room, board)", note:"Need-blind for all applicants with extremely generous full-need aid." },
  { name:"Yale University", country:"USA", city:"New Haven, CT", region:"USA", minIELTS:7.0, bandNote:"7.0–7.5 overall", level:"Both", fields:"Liberal Arts, Engineering, Law, Sciences", scholarship:"Yale Need-Based Scholarship — covers 100% of demonstrated need", note:"Need-blind for internationals; no loans in aid packages." },
  { name:"Princeton University", country:"USA", city:"Princeton, NJ", region:"USA", minIELTS:7.0, bandNote:"7.0–7.5 overall", level:"Both", fields:"Engineering, Public Policy, Liberal Arts", scholarship:"Princeton Financial Aid — grant-based full-need, no loans", note:"Pioneered no-loan aid; meets full need for admitted internationals." },
  { name:"MIT", country:"USA", city:"Cambridge, MA", region:"USA", minIELTS:7.0, bandNote:"7.0–7.5 overall", level:"Both", fields:"Engineering, CS, Sciences, Management", scholarship:"MIT Need-Based Aid — meets full demonstrated need (UG)", note:"Need-blind for internationals; meets 100% of demonstrated need." },
  { name:"Stanford University", country:"USA", city:"Stanford, CA", region:"USA", minIELTS:7.0, bandNote:"7.0 overall", level:"Both", fields:"Engineering, CS, Business, Liberal Arts", scholarship:"Stanford Need-Based Aid — full demonstrated need met", note:"Meets 100% of demonstrated need for admitted internationals." },
  { name:"Amherst College", country:"USA", city:"Amherst, MA", region:"USA", minIELTS:7.0, bandNote:"7.0 overall", level:"Bachelor", fields:"Liberal Arts, Sciences, Humanities", scholarship:"Amherst Need-Based Aid — full need met, no loans", note:"Need-blind for internationals; very generous liberal arts college." },
  { name:"Williams College", country:"USA", city:"Williamstown, MA", region:"USA", minIELTS:7.0, bandNote:"7.0 overall", level:"Bachelor", fields:"Liberal Arts, Sciences, Economics", scholarship:"Williams Need-Based Aid — 100% of demonstrated need", note:"Top liberal arts college; grant-based aid for internationals." },
  { name:"Berea College", country:"USA", city:"Berea, KY", region:"USA", minIELTS:6.5, bandNote:"6.5 overall typical", level:"Bachelor", fields:"Liberal Arts, Education, Agriculture, Business", scholarship:"Tuition Promise Scholarship — full tuition for every admitted student", note:"No student pays tuition — ideal for high-need international students." },
  { name:"University of Alabama", country:"USA", city:"Tuscaloosa, AL", region:"USA", minIELTS:6.0, bandNote:"6.0 overall typical", level:"Both", fields:"Engineering, Business, Communications", scholarship:"Automatic Merit Scholarships — up to full tuition by GPA/test", note:"Predictable automatic merit aid for strong academic stats." },
  { name:"Arizona State University", country:"USA", city:"Tempe, AZ", region:"USA", minIELTS:6.5, bandNote:"6.5 overall typical", level:"Both", fields:"Engineering, Business, Journalism, Sustainability", scholarship:"New American University / International Merit — renewable awards", note:"Large public university with accessible merit scholarships." },
  // Australia
  { name:"University of Melbourne", country:"Australia", city:"Melbourne", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Engineering, Business, Health, Law", scholarship:"Melbourne International Scholarships + Australia Awards — partial to full remission", note:"Top-ranked AU university; generous merit awards + Australia Awards." },
  { name:"Australian National University (ANU)", country:"Australia", city:"Canberra", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"International Relations, Science, Public Policy", scholarship:"ANU Chancellor's International + Australia Awards — up to 50% + living support", note:"Strong research funding and dedicated international merit scholarships." },
  { name:"University of Sydney", country:"Australia", city:"Sydney", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Business, Medicine, Engineering, Arts", scholarship:"Sydney Scholars Awards + VC's International Scholarships — annual grants", note:"Many automatically-considered merit scholarships." },
  { name:"UNSW Sydney", country:"Australia", city:"Sydney", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Engineering, Business, Science", scholarship:"UNSW International Scholarships + Australia Awards — partial + merit", note:"Group of Eight engineering leader with multiple scholarship streams." },
  { name:"Monash University", country:"Australia", city:"Melbourne", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Pharmacy, Engineering, Business, Health", scholarship:"Monash International Merit + Australia Awards — up to AUD 10,000/yr + full awards", note:"Renewable merit scholarships across most faculties." },
  { name:"University of Queensland (UQ)", country:"Australia", city:"Brisbane", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Agriculture, Health, Engineering, Business", scholarship:"UQ International Scholarships + Australia Awards — fee remission + merit", note:"Generous research and UG merit awards." },
  { name:"University of Adelaide", country:"Australia", city:"Adelaide", region:"Australia", minIELTS:6.0, bandNote:"6.0 overall, 6.0 each band", level:"Both", fields:"Wine Science, Engineering, Health, Mining", scholarship:"Adelaide Global Academic Excellence + Australia Awards — up to 50% remission", note:"Lower entry threshold with substantial automatic merit awards." },
  { name:"University of Western Australia (UWA)", country:"Australia", city:"Perth", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"Mining, Marine Science, Business, Medicine", scholarship:"UWA Global Excellence + Australia Awards — partial reductions + merit", note:"Go8 research strength with accessible excellence scholarships." },
  { name:"University of Technology Sydney (UTS)", country:"Australia", city:"Sydney", region:"Australia", minIELTS:6.5, bandNote:"6.5 overall, 6.0 each band", level:"Both", fields:"IT, Engineering, Design, Business", scholarship:"UTS International Academic Excellence Scholarships — partial tuition", note:"Industry-focused, practical merit scholarships for internationals." },
];

// Common-App-style chance estimator
const ELITE_UNIS = new Set(["Harvard University","Yale University","Princeton University","MIT","Stanford University","Amherst College","Williams College","ETH Zürich","Sciences Po","New York University Abu Dhabi (NYUAD)"]);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const reqStrength = (u) => ELITE_UNIS.has(u.name) ? 92 : u.minIELTS >= 7 ? 80 : u.minIELTS >= 6.5 ? 64 : u.minIELTS >= 6 ? 52 : 40;
function calcProfile({ gpa, sat, satOptional, band, activities, essays }) {
  const gpaPts = clamp01(gpa/4) * 35;
  const ieltsPts = clamp01((band-5)/4) * 15;
  const map = { low:5, medium:10, high:15 };
  const actPts = map[activities] ?? 5, essPts = map[essays] ?? 5;
  if (satOptional) return Math.round((gpaPts + ieltsPts + actPts + essPts) / 80 * 100);
  const satPts = clamp01((sat-400)/1200) * 20;
  return Math.round(gpaPts + ieltsPts + actPts + essPts + satPts);
}
function admitVerdict(u, P, band) {
  const diff = P - reqStrength(u);
  let tier = diff >= 12 ? "likely" : diff >= -8 ? "target" : "reach";
  const gap = band - u.minIELTS;
  if (gap < 0) { if (gap <= -0.5) tier = "reach"; else if (tier === "likely") tier = "target"; }
  return { tier, ieltsOk: gap >= 0 };
}
const VERDICT_META = {
  likely: { label:"✓ Likely", color:"#1E7A4F", bg:"#e2ece5", blurb:"Your profile is at or above the typical bar." },
  target: { label:"◎ Target", color:"#5F4FD9", bg:"#e5eefa", blurb:"A realistic match — competitive but achievable." },
  reach:  { label:"↗ Reach", color:"#B8620A", bg:"#fdf0e0", blurb:"Ambitious — apply, but add safer options too." },
};
const strengthLabel = (p) => p>=88?"Exceptional":p>=75?"Very strong":p>=60?"Strong":p>=45?"Solid":"Building";
const segBtn = (on, c="#5F4FD9") => ({ padding:"7px 12px", borderRadius:8, border:`2px solid ${on?c:"#e5e5e5"}`, background:on?c:"white", color:on?"white":"#0a0a0a", fontWeight:700, fontSize:12.5, cursor:"pointer", textTransform:"capitalize" });

function AdmissionsPage({ session, logout, setPage, isAdmin }) {
  const [band, setBand] = useState(6.5);
  const [region, setRegion] = useState("All");
  const [level, setLevel] = useState("All");
  // Common App profile
  const [gpa, setGpa] = useState(3.5);
  const [satOptional, setSatOptional] = useState(true);
  const [sat, setSat] = useState(1250);
  const [activities, setActivities] = useState("medium");
  const [essays, setEssays] = useState("medium");

  useEffect(() => {
    FB.getProgress(session.email).then(p => {
      const prog = p || {};
      const m = prog.__meta || {};
      const pre = (m.certificate && m.certificate.band) || m.goal;
      if (pre) setBand(pre);
    });
  }, [session.email]);

  const profile = calcProfile({ gpa, sat, satOptional, band, activities, essays });

  const pool = UNIVERSITIES
    .filter(u => region === "All" || u.region === region)
    .filter(u => level === "All" || u.level === "Both" || u.level === level)
    .map(u => ({ ...u, v: admitVerdict(u, profile, band) }))
    .sort((a,b) => reqStrength(b) - reqStrength(a));
  const groups = { likely: pool.filter(u=>u.v.tier==="likely"), target: pool.filter(u=>u.v.tier==="target"), reach: pool.filter(u=>u.v.tier==="reach") };

  const Card = ({ u }) => {
    const vm = VERDICT_META[u.v.tier];
    return (
      <div style={{ background:"white", borderRadius:14, padding:"14px 16px", border:`1px solid ${vm.bg}`, borderLeft:`4px solid ${vm.color}`, boxShadow:"0 6px 18px rgba(13,37,64,.06)", marginBottom:10 }}>
        <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
          <span style={{ fontSize:22, lineHeight:1 }}>{REGION_FLAG[u.region] || "🎓"}</span>
          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontWeight:800, fontSize:14, color:"#0a0a0a", lineHeight:1.3 }}>{u.name}</div>
            <div style={{ fontSize:11.5, color:"#7a8aa0", marginTop:2 }}>{u.city} · {u.country} · {u.level === "Both" ? "Bachelor & Master" : u.level}</div>
          </div>
          <span style={{ flexShrink:0, fontSize:11.5, fontWeight:800, padding:"4px 10px", borderRadius:999, background:vm.bg, color:vm.color }}>{vm.label}</span>
        </div>
        <div style={{ marginTop:10, fontSize:12.5, color:"#1f3864" }}><b>🎁 {u.scholarship}</b></div>
        <div style={{ marginTop:5, fontSize:12, color:"#475569" }}>{u.note}</div>
        <div style={{ marginTop:7, display:"flex", gap:6, flexWrap:"wrap" }}>
          <span style={chip}>{u.fields}</span>
          <span style={{ ...chip, background: u.v.ieltsOk?"#e2ece5":"#fde2df", color: u.v.ieltsOk?"#1E7A4F":"#B23A2E" }}>{u.v.ieltsOk?"✓":"⚠"} IELTS {fmtBand(u.minIELTS)}{u.v.ieltsOk?"":" — below your band"}</span>
        </div>
      </div>
    );
  };

  const Group = ({ tier }) => {
    const vm = VERDICT_META[tier];
    const list = groups[tier];
    if (!list.length) return null;
    return (
      <>
        <div style={{ display:"flex", alignItems:"center", gap:8, margin:"18px 2px 10px" }}>
          <span style={{ fontSize:15, fontWeight:800, color:vm.color }}>{vm.label} ({list.length})</span>
          <span style={{ fontSize:11, color:"#94a3b8" }}>— {vm.blurb}</span>
        </div>
        {list.map(u => <Card key={u.name} u={u} />)}
      </>
    );
  };

  return (
    <div style={{ minHeight:"100vh", background:"transparent", fontFamily:"inherit" }}>
      <div style={{ maxWidth:760, margin:"0 auto", padding:"18px 16px 60px" }}>
        <div style={{ position:"relative", overflow:"hidden", borderRadius:16, padding:"20px", color:"white", marginBottom:18, background:"linear-gradient(135deg,#0d2540,#5F4FD9)", boxShadow:"0 12px 30px rgba(13,37,64,.25)" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:"1.5px", textTransform:"uppercase", color:"#9ED9CF", marginBottom:4 }}>✈ Admissions Alley</div>
          <h2 style={{ margin:0, fontSize:19, fontWeight:800 }}>Where can you get in?</h2>
          <p style={{ margin:"4px 0 0", opacity:0.8, fontSize:12 }}>Fill your Common App profile — we estimate your chances and match scholarships abroad.</p>
        </div>

        {/* IELTS + filters */}
        <div style={{ background:"white", borderRadius:14, padding:16, border:"1px solid #e5edf7", marginBottom:14 }}>
          <label style={lblStyle}>Your IELTS band</label>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:14 }}>
            {BAND_OPTS.map(b => (
              <button key={b} onClick={() => setBand(b)} style={segBtn(band===b)}>{fmtBand(b)}</button>
            ))}
          </div>
          <label style={lblStyle}>Region</label>
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:14 }}>
            {REGIONS.map(r => (
              <button key={r} onClick={() => setRegion(r)} style={segBtn(region===r, "#0d2540")}>{r==="All"?"🌍 All":`${REGION_FLAG[r]||""} ${r}`}</button>
            ))}
          </div>
          <label style={lblStyle}>Level</label>
          <div style={{ display:"flex", gap:6 }}>
            {["All","Bachelor","Master"].map(lv => (
              <button key={lv} onClick={() => setLevel(lv)} style={segBtn(level===lv)}>{lv}</button>
            ))}
          </div>
        </div>

        {/* Common App profile */}
        <div style={{ background:"white", borderRadius:14, padding:16, border:"1px solid #e5edf7", marginBottom:16 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#0d2540", marginBottom:2 }}>📋 Common App profile</div>
          <div style={{ fontSize:11.5, color:"#94a3b8", marginBottom:14 }}>The same factors universities weigh on your application.</div>

          <div style={{ display:"flex", justifyContent:"space-between" }}><label style={lblStyle}>GPA (out of 4.0)</label><span style={{ fontWeight:800, color:"#5F4FD9" }}>{gpa.toFixed(1)}</span></div>
          <input type="range" min="0" max="4" step="0.1" value={gpa} onChange={e=>setGpa(Number(e.target.value))} style={{ width:"100%", marginBottom:6, accentColor:"#5F4FD9" }} />
          <div style={{ fontSize:10.5, color:"#aab4c4", marginBottom:14 }}>Tip: ~90–100% ≈ 4.0 · ~80–89% ≈ 3.3 · ~70–79% ≈ 2.7</div>

          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
            <label style={{ ...lblStyle, marginBottom:0 }}>SAT score</label>
            <label style={{ fontSize:12, color:"#475569", display:"flex", alignItems:"center", gap:6, cursor:"pointer" }}>
              <input type="checkbox" checked={satOptional} onChange={e=>setSatOptional(e.target.checked)} /> Applying test-optional (no SAT)
            </label>
          </div>
          {!satOptional && (
            <>
              <div style={{ textAlign:"right", fontWeight:800, color:"#5F4FD9" }}>{sat}</div>
              <input type="range" min="400" max="1600" step="10" value={sat} onChange={e=>setSat(Number(e.target.value))} style={{ width:"100%", marginBottom:14, accentColor:"#5F4FD9" }} />
            </>
          )}
          {satOptional && <div style={{ height:8 }} />}

          <label style={lblStyle}>Extracurriculars & leadership</label>
          <div style={{ display:"flex", gap:6, marginBottom:14 }}>
            {["low","medium","high"].map(v => <button key={v} onClick={()=>setActivities(v)} style={segBtn(activities===v, "#1E7A4F")}>{v}</button>)}
          </div>

          <label style={lblStyle}>Essays & recommendations</label>
          <div style={{ display:"flex", gap:6 }}>
            {["low","medium","high"].map(v => <button key={v} onClick={()=>setEssays(v)} style={segBtn(essays===v, "#1E7A4F")}>{v}</button>)}
          </div>
        </div>

        {/* Profile strength meter */}
        <div style={{ background:"linear-gradient(135deg,#0d2540,#5F4FD9)", borderRadius:14, padding:"16px 18px", color:"white", marginBottom:18 }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline" }}>
            <span style={{ fontSize:12, opacity:0.8, fontWeight:600, letterSpacing:"0.3px" }}>YOUR PROFILE STRENGTH</span>
            <span style={{ fontSize:24, fontWeight:800 }}>{profile}<span style={{ fontSize:13, opacity:0.7 }}>/100</span></span>
          </div>
          <div style={{ marginTop:8, background:"rgba(255,255,255,0.2)", borderRadius:6, height:8 }}>
            <div style={{ width:`${profile}%`, height:8, borderRadius:6, background:"linear-gradient(90deg,#49BEB6,#9ED9CF)", transition:"width .3s" }} />
          </div>
          <div style={{ marginTop:8, fontSize:12.5 }}>
            <b>{strengthLabel(profile)}</b> profile · ✓ {groups.likely.length} likely · ◎ {groups.target.length} target · ↗ {groups.reach.length} reach
          </div>
        </div>

        <Group tier="likely" />
        <Group tier="target" />
        <Group tier="reach" />

        <div style={{ marginTop:16, fontSize:11, color:"#94a3b8", lineHeight:1.6, background:"white", borderRadius:12, padding:"12px 14px", border:"1px solid #eef2f8" }}>
          ⚠️ This is an indicative estimate, not an admissions decision. Real outcomes also depend on your major, country quotas, interviews, finances and the year's competition. IELTS minimums and scholarships change often — always confirm on each university's official website.
        </div>
      </div>
    </div>
  );
}
const chip = { fontSize:11, color:"#475569", background:"#eef4fd", borderRadius:999, padding:"3px 10px", fontWeight:600 };

// ══════════════════════════════════════════
// IELTS PSYCHOLOGIST — stress-reduction techniques
// ══════════════════════════════════════════
const PSYCH_TECHNIQUES = [
  { icon:"🌬️", title:"Box breathing (4·4·4·4)", color:"#5F4FD9",
    body:"The fastest way to calm a racing heart before or during the test. Breathe in for 4, hold for 4, out for 4, hold for 4. Repeat 4 rounds — it lowers your heart rate and clears your head.", tip:"Use the breathing circle above for 1–2 minutes before you start." },
  { icon:"😮‍💨", title:"4-7-8 calming breath", color:"#1E7A4F",
    body:"Inhale through the nose for 4, hold for 7, exhale slowly through the mouth for 8. Great the night before to fall asleep, or in the waiting room.", tip:"Do 3–4 cycles, no more — it's powerful." },
  { icon:"🖐️", title:"5-4-3-2-1 grounding", color:"#B8620A",
    body:"When panic hits, name 5 things you can see, 4 you can hear, 3 you can touch, 2 you can smell, 1 you can taste. It pulls your brain out of fear and back into the room.", tip:"Perfect just before the Speaking test." },
  { icon:"🛫", title:"Pre-flight checklist (exam day)", color:"#0d2540",
    body:"Sleep 7–8h, eat a real breakfast, arrive 30 min early, bring water and ID. Don't cram new material in the last hour — review light notes only. A calm body makes a calm mind.", tip:"Lay everything out the night before." },
  { icon:"🧭", title:"In-flight: when you get stuck", color:"#5F4FD9",
    body:"If one question freezes you, take 2 slow breaths, mark it, and move on — never let one item sink the whole test. Listening: let a missed answer go instantly and catch the next. Reading/Writing: watch the clock, not the perfect sentence.", tip:"A skipped question costs 1 mark; panic costs ten." },
  { icon:"💭", title:"Reframe the nerves", color:"#1E7A4F",
    body:"Those butterflies are energy, not danger. Swap 'I'm going to fail' for 'I've prepared, and I'll do my best.' Nervous excitement and fear feel the same in the body — tell yourself it's excitement.", tip:"Say it out loud: 'This is excitement, and I'm ready.'" },
  { icon:"📉", title:"Shrink the catastrophe", color:"#B8620A",
    body:"Ask: what's the worst that realistically happens? You retake one section. IELTS is repeatable — it's a checkpoint, not a verdict on your worth or your future.", tip:"One test does not define you." },
  { icon:"🛬", title:"After landing: let go", color:"#0d2540",
    body:"Once the pen is down, it's done — replaying it only drains you. Do something kind for yourself and rest. Reflect briefly (you already do this after each module!), then close the loop.", tip:"Reward yourself regardless of how it felt." },
];

function PsychPage({ session, logout, setPage, isAdmin }) {
  return (
    <div style={{ minHeight:"100vh", background:"transparent", fontFamily:"inherit" }}>
      <style>{"@keyframes breathe{0%{transform:scale(.6)}25%{transform:scale(1)}50%{transform:scale(1)}75%{transform:scale(.6)}100%{transform:scale(.6)}}"}</style>
      <div style={{ maxWidth:760, margin:"0 auto", padding:"18px 16px 60px" }}>

        <div style={{ borderRadius:16, padding:"20px", color:"white", marginBottom:18, background:"linear-gradient(135deg,#0d4f45,#5F4FD9)", boxShadow:"0 12px 30px rgba(13,79,69,.25)" }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:"1.5px", textTransform:"uppercase", color:"#9ED9CF", marginBottom:4 }}>🧘 IELTS Psychologist</div>
          <h2 style={{ margin:0, fontSize:19, fontWeight:800 }}>Calm mind, higher band</h2>
          <p style={{ margin:"4px 0 0", opacity:0.85, fontSize:12 }}>Stress is the #1 hidden score-killer. These techniques keep you steady before, during and after the test.</p>
        </div>

        {/* breathing widget */}
        <div style={{ background:"white", borderRadius:18, padding:"24px 16px", border:"1px solid #d9eee9", marginBottom:18, textAlign:"center", boxShadow:"0 6px 18px rgba(13,79,69,.06)" }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#0d4f45", marginBottom:4 }}>Breathe with the circle</div>
          <div style={{ fontSize:11.5, color:"#7a8aa0", marginBottom:16 }}>In 4 · Hold 4 · Out 4 · Hold 4 — follow it for a minute</div>
          <div style={{ height:150, display:"flex", alignItems:"center", justifyContent:"center" }}>
            <div style={{ width:120, height:120, borderRadius:"50%", background:"radial-gradient(circle at 35% 30%,#9ED9CF,#5F4FD9)", boxShadow:"0 0 40px rgba(26,95,173,.4)", animation:"breathe 16s ease-in-out infinite", display:"flex", alignItems:"center", justifyContent:"center", color:"white", fontWeight:700, fontSize:13 }}>breathe</div>
          </div>
        </div>

        {/* technique cards */}
        {PSYCH_TECHNIQUES.map(t => (
          <div key={t.title} style={{ background:"white", borderRadius:14, padding:"15px 16px", border:"1px solid #e6eef0", marginBottom:11, boxShadow:"0 4px 14px rgba(13,79,69,.05)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:7 }}>
              <span style={{ fontSize:22 }}>{t.icon}</span>
              <span style={{ fontWeight:800, fontSize:14.5, color:t.color }}>{t.title}</span>
            </div>
            <div style={{ fontSize:13, color:"#374151", lineHeight:1.55 }}>{t.body}</div>
            <div style={{ marginTop:9, fontSize:12, color:t.color, background:"#f4f8fb", borderRadius:8, padding:"7px 11px", fontWeight:600 }}>💡 {t.tip}</div>
          </div>
        ))}

        <div style={{ marginTop:12, fontSize:11, color:"#94a3b8", lineHeight:1.6, background:"white", borderRadius:12, padding:"12px 14px", border:"1px solid #eef2f8" }}>
          These are self-help wellbeing techniques, not medical advice. If anxiety feels overwhelming or persistent, please talk to a doctor or a qualified mental-health professional.
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════
// APP (main)
// ══════════════════════════════════════════
// ══════════════════════════════════════════
// SPEAKING WORLD (premium — teacher opens access)
// ══════════════════════════════════════════
const spkTime = (s) => `${Math.floor(Math.max(0,s)/60)}:${String(Math.max(0,s)%60).padStart(2,"0")}`;
const SPK_PART1 = [
  { icon:"🏙️", topic:"Hometown", qs:["Where is your hometown?","What do you like most about it?","Has it changed much in recent years?","Would you recommend it to a tourist?"], tip:"Add a reason + one small detail to every answer — never reply in a single word." },
  { icon:"💼", topic:"Work or Studies", qs:["Do you work or are you a student?","Why did you choose this field?","What is the most difficult part of it?","What would you like to do in the future?"], tip:"Use present tenses for facts and 'would like to' for future plans." },
  { icon:"🎨", topic:"Hobbies & Free time", qs:["What do you usually do in your free time?","How did you get into it?","Is it popular in your country?","Would you like to try a new hobby?"], tip:"Show enthusiasm — intonation and adjectives ('absolutely love', 'really into') lift your score." },
  { icon:"🍽️", topic:"Food", qs:["What food is popular in your country?","Do you prefer eating at home or out?","Have your eating habits changed?","Can you cook?"], tip:"Use food collocations: 'a balanced diet', 'home-cooked meal', 'grab a bite'." },
  { icon:"✈️", topic:"Travel", qs:["Do you like travelling?","What is your favourite place you've visited?","Do you prefer travelling alone or with others?","Where would you like to go next?"], tip:"Mix past ('I went…'), present opinion, and future ('I'd love to…')." },
  { icon:"📱", topic:"Technology", qs:["How often do you use your phone?","What app do you use most?","Has technology changed how you study?","Could you live without the internet?"], tip:"Great place for a conditional: 'If I didn't have my phone, I'd probably…'." },
  { icon:"⏰", topic:"Daily routine", qs:["What does a typical day look like for you?","Are you a morning or a night person?","Has your routine changed recently?","What would your ideal day be?"], tip:"Use frequency adverbs: 'usually', 'tend to', 'every now and then'." },
  { icon:"🎵", topic:"Music", qs:["What kind of music do you like?","Do you play any instrument?","Has your taste in music changed?","Do you listen while working?"], tip:"Avoid 'I like music' — be specific: genre, artist, when and why." },
];
const SPK_CUE = [
  { title:"Describe a memorable journey you have taken.", bullets:["Where you went","When and why you went there","What happened during the journey","And explain why it was memorable"], tip:"Anchor it in the past; slip in one past perfect ('I had never…')." },
  { title:"Describe a person who has influenced you.", bullets:["Who the person is","How you know them","What they did","And explain how they influenced you"], tip:"Use character adjectives + a concrete example, not just 'she is kind'." },
  { title:"Describe a skill you would like to learn.", bullets:["What the skill is","Why you want to learn it","How you would learn it","And explain how it would help you"], tip:"Perfect for modals & conditionals: 'I would', 'it could help me to…'." },
  { title:"Describe a place where you like to relax.", bullets:["Where it is","How often you go there","What you do there","And explain why it relaxes you"], tip:"Use the senses — what you see, hear, feel — for a vivid, high-band answer." },
  { title:"Describe an app or website you use a lot.", bullets:["What it is","What you use it for","How often you use it","And explain why it is useful"], tip:"Tech vocabulary: 'user-friendly', 'features', 'save time', 'on the go'." },
  { title:"Describe a goal you want to achieve.", bullets:["What the goal is","Why it matters to you","What you are doing to reach it","And explain how you'll feel when you achieve it"], tip:"Future forms: 'I'm planning to', 'I'm hoping to', 'once I've…'." },
  { title:"Describe a time you helped someone.", bullets:["Who you helped","What the situation was","What you did","And explain how you felt afterwards"], tip:"Tell it as a short story with a clear beginning, middle and end." },
  { title:"Describe something you own that is important to you.", bullets:["What it is","How you got it","How long you've had it","And explain why it matters to you"], tip:"Present perfect for duration: 'I've had it for…', 'ever since…'." },
];
const SPK_PART3 = [
  { theme:"Travel & tourism", qs:["Why do people travel more than in the past?","Does tourism benefit or harm local communities?","How might travel change in the future?"], strategy:"Give a general trend, one benefit AND one drawback, then a prediction." },
  { theme:"Technology & society", qs:["How has technology changed the way people communicate?","Are people too dependent on their phones?","Will AI create or destroy more jobs?"], strategy:"Balance both sides: 'On one hand… on the other…', then your view." },
  { theme:"Education", qs:["Should education be free for everyone?","Is it better to study alone or in a group?","How will schools look in 50 years?"], strategy:"Support each claim with a reason and a concrete example." },
  { theme:"Work & careers", qs:["Is a high salary the most important thing in a job?","Should people change careers during their life?","Will remote work replace offices?"], strategy:"Use hedging: 'it depends', 'in many cases', 'not necessarily'." },
  { theme:"Environment", qs:["Whose responsibility is it to protect the environment?","Do individuals really make a difference?","How can cities become greener?"], strategy:"Move from individual → community → government level." },
  { theme:"Culture & tradition", qs:["Why is it important to keep traditions alive?","Is globalisation a threat to local cultures?","How do festivals bring people together?"], strategy:"Contrast past and present; use 'whereas' and 'nowadays'." },
];
const SPK_PHRASES = [
  { group:"Buy thinking time", items:["That's an interesting question…","Let me think for a second…","I've never really thought about it, but…","Off the top of my head,…"] },
  { group:"Give an opinion", items:["If you ask me,…","I'd say that…","From my point of view,…","Personally, I reckon…"] },
  { group:"Extend an idea", items:["…, which means that…","for instance,…","the main reason being…","and on top of that,…"] },
  { group:"Speculate (Part 3)", items:["It could be argued that…","I suppose it's likely that…","There's a good chance that…","It really depends on…"] },
  { group:"Sound natural (Band 7+)", items:["to be honest,…","it's a bit of a mixed bag","I'm a huge fan of…","that's not really my thing"] },
];
const SPK_BANDS = [
  { crit:"Fluency & Coherence", ico:"🗣️", want:"Speak at length without long pauses and link ideas smoothly.", win:"Don't stop to fix tiny errors — keep the flow going." },
  { crit:"Lexical Resource", ico:"📚", want:"A range of vocabulary with some idioms used naturally.", win:"Learn 5 topic collocations per theme and use them." },
  { crit:"Grammatical Range", ico:"🧱", want:"A mix of simple and complex sentences across tenses.", win:"Add one conditional and one relative clause per answer." },
  { crit:"Pronunciation", ico:"🔊", want:"Clear speech with natural stress and intonation.", win:"Stress the content words; vary your tone to avoid sounding flat." },
];

// Band-level speaking guidance. 6.0–6.5 are open; 7.0+ is premium (IELTS8 students only).
const SPK_LEVELS = [
  { band:"6.0", ico:"🟢", tag:"Competent",  open:true,  focus:"Keep talking with only occasional hesitation; connect ideas with and / but / because / so.", model:"Give a reason for every answer: \"I usually… because…\"." },
  { band:"6.5", ico:"🔵", tag:"Competent +", open:true, focus:"Extend each answer with an example and an opinion; add a few complex sentences.", model:"\"For instance, last year I…\" + \"In my opinion…\"." },
  { band:"7.0", ico:"🟣", tag:"Good",        open:false, focus:"Speak fluently at length, use less common vocabulary and idioms, self-correct smoothly.", model:"Topic collocations + one natural idiom per answer, with clear intonation." },
  { band:"7.5", ico:"🟠", tag:"Good +",      open:false, focus:"Flexible use of complex structures and precise word choice; only occasional slips.", model:"Hedging (\"I'd say…\", \"It depends on…\") + conditionals and relative clauses." },
  { band:"8.0", ico:"🔴", tag:"Very good",   open:false, focus:"Fully coherent, wide idiomatic range, effortless pronunciation, stress and rhythm.", model:"Nuanced opinions, paraphrase on the fly, natural emphasis on key words." },
];

function SpeakingWorld({ session, logout, setPage, isAdmin }) {
  const [access, setAccess] = useState(null); // null = checking
  const [tab, setTab] = useState("part1");
  // Part 2 practice
  const [cueIdx, setCueIdx] = useState(0);
  const [phase, setPhase] = useState("idle"); // idle | prep | talk | done
  const [sec, setSec] = useState(0);

  useEffect(() => {
    if (isAdmin || hasFullAccess(session.email)) { setAccess(true); return; }
    FB.getStudent(session.email).then(s => setAccess(!!(s && s.speaking))).catch(() => setAccess(false));
  }, [session.email, isAdmin]);

  useEffect(() => {
    if (phase !== "prep" && phase !== "talk") return;
    if (sec <= 0) { if (phase === "prep") { setPhase("talk"); setSec(120); } else { setPhase("done"); } return; }
    const id = setTimeout(() => setSec(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, sec]);

  const startCue = () => { setPhase("prep"); setSec(60); };
  const resetCue = () => { setPhase("idle"); setSec(0); };
  const newCue = () => { setCueIdx(i => (i + 1) % SPK_CUE.length); resetCue(); };
  const cue = SPK_CUE[cueIdx];

  // ── checking ──
  if (access === null) {
    return <div style={{ minHeight:"100vh", background:"#0d2540", display:"flex", alignItems:"center", justifyContent:"center", color:"white", fontFamily:"sans-serif" }}>Checking access…</div>;
  }

  // Open preview: everyone sees Speaking World; only Band 7.0+ is gated for IELTS8 students
  // (admin, full-access, or granted Speaking access).
  const isIelts8 = isAdmin || hasFullAccess(session.email) || access === true;
  const TABS = [["part1","Part 1 · Interview"],["part2","Part 2 · Cue card"],["part3","Part 3 · Discussion"],["phrases","Phrases"],["bands","Band criteria"]];

  return (
    <div style={{ minHeight:"100vh", background:"transparent", fontFamily:"inherit" }}>
      <div style={{ maxWidth:760, margin:"0 auto", padding:"18px 16px 60px" }}>
        <div style={{ position:"relative", overflow:"hidden", borderRadius:18, padding:"22px 20px", color:"white", marginBottom:16, background:"linear-gradient(135deg,#070d18,#0d2540 55%,#5F4FD9 135%)", boxShadow:"0 14px 34px rgba(13,37,64,.28)" }}>
          <div style={{ position:"absolute", top:12, right:16, fontSize:30, opacity:0.18 }}>🛫</div>
          <div style={{ fontSize:11, fontWeight:800, letterSpacing:"1.6px", textTransform:"uppercase", color:"#e8b923" }}>Premium · Departure lounge</div>
          <h2 style={{ margin:"3px 0 4px", fontSize:22, fontWeight:800 }}>🎤 Speaking World</h2>
          <p style={{ margin:0, opacity:0.82, fontSize:13 }}>Everything for IELTS Speaking Parts 1–3 — practise, time yourself, and speak like a Band 7+.</p>
          <a href="/speaking-guide.html" target="_blank" rel="noreferrer" style={{ display:"inline-block", marginTop:12, padding:"8px 16px", borderRadius:999, background:"#e8b923", color:"#3a2a00", fontWeight:800, fontSize:12.5, textDecoration:"none" }}>📖 Open the full Speaking guide →</a>
        </div>

        <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:16 }}>
          {TABS.map(([k,label]) => (
            <button key={k} onClick={() => setTab(k)} style={{ padding:"8px 13px", borderRadius:999, border:`1.5px solid ${tab===k?"#5F4FD9":"#dbe6f3"}`, background:tab===k?"#5F4FD9":"white", color:tab===k?"white":"#0d2540", fontWeight:700, fontSize:12.5, cursor:"pointer" }}>{label}</button>
          ))}
        </div>

        {tab==="part1" && SPK_PART1.map(t => (
          <div key={t.topic} style={{ background:"white", borderRadius:16, padding:"16px 18px", border:"1px solid #e5edf7", boxShadow:"0 6px 16px rgba(13,37,64,.05)", marginBottom:12 }}>
            <div style={{ fontSize:16, fontWeight:800, color:"#0d2540" }}>{t.icon} {t.topic}</div>
            <ul style={{ margin:"10px 0 0", paddingLeft:20, color:"#334155", fontSize:14, lineHeight:1.8 }}>{t.qs.map((q,i)=><li key={i}>{q}</li>)}</ul>
            <div style={{ marginTop:10, fontSize:12.5, color:"#8a5a12", background:"#fff7e6", borderRadius:10, padding:"9px 12px" }}>💡 {t.tip}</div>
          </div>
        ))}

        {tab==="part2" && (
          <div>
            <div style={{ background:"white", borderRadius:16, padding:"18px", border:"1px solid #e5edf7", boxShadow:"0 8px 22px rgba(13,37,64,.08)", marginBottom:14 }}>
              <div style={{ fontSize:11, fontWeight:800, letterSpacing:"1px", textTransform:"uppercase", color:"#5F4FD9" }}>Cue card</div>
              <div style={{ fontSize:18, fontWeight:800, color:"#0d2540", margin:"4px 0 10px" }}>{cue.title}</div>
              <div style={{ fontSize:13, color:"#64748b", marginBottom:6 }}>You should say:</div>
              <ul style={{ margin:0, paddingLeft:20, color:"#334155", fontSize:14, lineHeight:1.8 }}>{cue.bullets.map((b,i)=><li key={i}>{b}</li>)}</ul>
              <div style={{ marginTop:12, fontSize:12.5, color:"#8a5a12", background:"#fff7e6", borderRadius:10, padding:"9px 12px" }}>💡 {cue.tip}</div>

              <div style={{ marginTop:16, textAlign:"center", background:"#0d2540", borderRadius:14, padding:"16px", color:"white" }}>
                <div style={{ fontSize:12, opacity:0.7, letterSpacing:"0.5px", textTransform:"uppercase" }}>
                  {phase==="idle" && "Ready when you are"}
                  {phase==="prep" && "⏳ Preparation — make notes"}
                  {phase==="talk" && "🎙️ Speak now — keep going!"}
                  {phase==="done" && "✅ Time! Well done"}
                </div>
                {(phase==="prep"||phase==="talk") && <div style={{ fontSize:44, fontWeight:800, fontVariantNumeric:"tabular-nums", color: phase==="talk"?"#e8b923":"#9ED9CF" }}>{spkTime(sec)}</div>}
                {phase==="idle" && <div style={{ fontSize:13, opacity:0.8, margin:"6px 0 12px" }}>1 min to prepare · 2 min to talk</div>}
                {phase==="done" && <div style={{ fontSize:13, opacity:0.85, margin:"6px 0 12px" }}>Rate your fluency, vocab, grammar & pronunciation — then try another card.</div>}
                <div style={{ display:"flex", gap:8, justifyContent:"center", flexWrap:"wrap", marginTop:10 }}>
                  {phase==="idle" && <button onClick={startCue} style={spkBtn("#e8b923","#3a2a00")}>▶ Start (1 min prep)</button>}
                  {phase==="prep" && <button onClick={()=>{setPhase("talk");setSec(120);}} style={spkBtn("#e8b923","#3a2a00")}>Skip to talk →</button>}
                  {(phase==="prep"||phase==="talk") && <button onClick={resetCue} style={spkBtn("rgba(255,255,255,0.15)","white")}>Stop</button>}
                  <button onClick={newCue} style={spkBtn("rgba(255,255,255,0.15)","white")}>↻ New card</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab==="part3" && SPK_PART3.map(t => (
          <div key={t.theme} style={{ background:"white", borderRadius:16, padding:"16px 18px", border:"1px solid #e5edf7", boxShadow:"0 6px 16px rgba(13,37,64,.05)", marginBottom:12 }}>
            <div style={{ fontSize:16, fontWeight:800, color:"#0d2540" }}>{t.theme}</div>
            <ul style={{ margin:"10px 0 0", paddingLeft:20, color:"#334155", fontSize:14, lineHeight:1.8 }}>{t.qs.map((q,i)=><li key={i}>{q}</li>)}</ul>
            <div style={{ marginTop:10, fontSize:12.5, color:"#0d4f45", background:"#e2ece5", borderRadius:10, padding:"9px 12px" }}>🎯 Strategy: {t.strategy}</div>
          </div>
        ))}

        {tab==="phrases" && SPK_PHRASES.map(g => (
          <div key={g.group} style={{ background:"white", borderRadius:16, padding:"16px 18px", border:"1px solid #e5edf7", boxShadow:"0 6px 16px rgba(13,37,64,.05)", marginBottom:12 }}>
            <div style={{ fontSize:14, fontWeight:800, color:"#5F4FD9", marginBottom:10 }}>{g.group}</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>{g.items.map((p,i)=><span key={i} style={{ background:"#eef4fd", color:"#0d2540", borderRadius:999, padding:"6px 13px", fontSize:13, fontWeight:500 }}>{p}</span>)}</div>
          </div>
        ))}

        {tab==="bands" && (
          <div style={{ display:"grid", gap:12 }}>
            <div style={{ fontSize:11, fontWeight:800, letterSpacing:"1px", textTransform:"uppercase", color:"#5F4FD9", marginBottom:2 }}>Target by band</div>
            {SPK_LEVELS.map(lv => {
              const locked = !lv.open && !isIelts8;
              return (
                <div key={lv.band} style={{ position:"relative", overflow:"hidden", background:"white", borderRadius:16, padding:"16px 18px", border:`1px solid ${locked ? "#f0d6b0" : "#e5edf7"}`, boxShadow:"0 6px 16px rgba(13,37,64,.05)" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8, flexWrap:"wrap" }}>
                    <div style={{ fontSize:16, fontWeight:800, color:"#0d2540" }}>{lv.ico} Band {lv.band}</div>
                    <span style={{ fontSize:11, fontWeight:800, color:"#64748b" }}>· {lv.tag}</span>
                    {!lv.open && (
                      <span style={{ marginLeft:"auto", fontSize:10.5, fontWeight:800, letterSpacing:"0.5px", textTransform:"uppercase", color:"#8a5a12", background:"#fff7e6", border:"1px solid #f0d6b0", borderRadius:999, padding:"2px 9px" }}>{locked ? "🔒 7.0+" : "✦ 7.0+"}</span>
                    )}
                  </div>
                  {locked ? (
                    <div style={{ marginTop:12, fontSize:13.5, color:"#8a5a12", background:"#fff7e6", borderRadius:10, padding:"12px 14px", lineHeight:1.6 }}>
                      <b>🔒 Available for students learning at IELTS8.</b><br/>
                      Band 7.0+ Speaking coaching — advanced fluency, idioms and pronunciation — unlocks when you join the IELTS8 course.
                    </div>
                  ) : (
                    <>
                      <div style={{ marginTop:8, fontSize:13.5, color:"#334155" }}><b style={{ color:"#1E7A4F" }}>Focus:</b> {lv.focus}</div>
                      <div style={{ marginTop:6, fontSize:13.5, color:"#334155" }}><b style={{ color:"#B8620A" }}>Model:</b> {lv.model}</div>
                    </>
                  )}
                </div>
              );
            })}

            <div style={{ fontSize:11, fontWeight:800, letterSpacing:"1px", textTransform:"uppercase", color:"#5F4FD9", margin:"6px 0 2px" }}>The 4 marking criteria</div>
            {SPK_BANDS.map(b => (
              <div key={b.crit} style={{ background:"white", borderRadius:16, padding:"16px 18px", border:"1px solid #e5edf7", boxShadow:"0 6px 16px rgba(13,37,64,.05)" }}>
                <div style={{ fontSize:16, fontWeight:800, color:"#0d2540" }}>{b.ico} {b.crit}</div>
                <div style={{ marginTop:8, fontSize:13.5, color:"#334155" }}><b style={{ color:"#1E7A4F" }}>Examiner wants:</b> {b.want}</div>
                <div style={{ marginTop:6, fontSize:13.5, color:"#334155" }}><b style={{ color:"#B8620A" }}>Quick win:</b> {b.win}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
const spkBtn = (bg,c) => ({ padding:"9px 15px", borderRadius:999, border:"none", background:bg, color:c, fontWeight:800, fontSize:13, cursor:"pointer" });

export default function App() {
  useLang();
  const [session, setSession] = useState(getSession);
  const [page, setPage] = useState("course");
  const [currentLesson, setCurrentLesson] = useState(null);
  const [practice, setPractice] = useState(null);
  const [modules, setModules] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");
  // Students cannot select, copy or print course content; the teacher can.
  useCopyGuard(!!session && session.email !== ADMIN_EMAIL);

  useEffect(() => {
    const load = async () => {
      try {
        const mods = await FB.getModules();
        setModules(mods ? withCodeLessons(mods) : INITIAL_MODULES);
      } catch (e) {
        setModules(INITIAL_MODULES);
      }
      setLoading(false);
    };
    load();
  }, []);

  // Single source of truth for who's logged in: Firebase Auth.
  // Verifies access on every load/refresh, so revoked students are kicked out.
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) { saveSession(null); setSession(null); setAuthLoading(false); return; }
      try {
        const s = await resolveSession(user);
        saveSession(s); setSession(s); setAuthError("");
      } catch (e) {
        saveSession(null); setSession(null);
        setAuthError(
          e.message === "no-access" ? t("No access. Ask your teacher to add your email.") :
          e.message === "revoked" ? t("Your access has been revoked. Contact your teacher.") :
          t("Sign-in error. Please try again.")
        );
        await signOut(auth);
      }
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  const logout = () => { setPage("course"); signOut(auth); };

  if (loading || authLoading) return (
    <div style={{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"linear-gradient(135deg,#0a0a0a,#0a0a0a)", fontFamily:"sans-serif" }}>
      <div style={{ color:"white", textAlign:"center" }}>
        <div style={{ fontSize:48, marginBottom:16 }}>{t("Loading...")}</div>
      </div>
    </div>
  );

  if (!session) return <Login authError={authError} />;

  const isAdmin = session.email === ADMIN_EMAIL;

  // Masterclass students see nothing else.
  if (session.masterclassOnly || (page === "masterclass" && isAdmin)) return <MasterclassPage session={session} onBack={session.masterclassOnly ? null : () => setPage("courses")} logout={logout} />;

  // Full-screen pages, without the sidebar
  if (page === "quiz" && currentLesson) return <QuizPage lesson={currentLesson} session={session} setPage={setPage} isAdmin={isAdmin} />;
  if (page === "practice" && currentLesson && practice) return <HomeworkPage lesson={currentLesson} session={session} setPage={setPage} isAdmin={isAdmin} practice={practice} />;
  if (page === "assignment" && currentLesson) return HOMEWORK[currentLesson.id]
    ? <HomeworkPage lesson={currentLesson} session={session} setPage={setPage} isAdmin={isAdmin} />
    : <AssignmentPage lesson={currentLesson} session={session} setPage={setPage} />;

  const body =
    page === "admin" && isAdmin ? <AdminPanel session={session} logout={logout} setPage={setPage} modules={modules} /> :
    page === "admissions" ? <AdmissionsPage session={session} logout={logout} setPage={setPage} isAdmin={isAdmin} /> :
    page === "psych" ? <PsychPage session={session} logout={logout} setPage={setPage} isAdmin={isAdmin} /> :
    page === "speaking" ? <SpeakingWorld session={session} logout={logout} setPage={setPage} isAdmin={isAdmin} /> :
    page === "leaderboard" ? <Leaderboard session={session} setPage={setPage} /> :
    page === "dashboard" ? <Dashboard session={session} modules={modules} /> :
    page === "skeletons" ? <SkeletonsPage /> :
    page === "daily" ? <DailyPage /> :
    page === "topics" ? <TopicsPage key={session.email} email={session.email}
      store={{ load: () => FB.getTopics(session.email), save: (v) => FB.setTopics(session.email, v) }}
      onWrite={() => { setPage("essays"); window.scrollTo(0, 0); }} /> :
    page === "reels" ? <ReelsPage key={session.email} email={session.email} isAdmin={isAdmin}
      feed={{ load: FB.getReels, save: FB.setReels }}
      saved={{ load: () => FB.getReelsSaved(session.email), save: (ids) => FB.setReelsSaved(session.email, ids) }} /> :
    page === "pronounce" ? <MockFrame m={{ title:"Pronunciation Challenge & Shadowing", href:"/pronunciation-challenge.html", time:"🇺🇸" }} onClose={() => setPage("course")} /> :
    page === "essays" ? <EssayCheckerPage key={session.email} email={session.email} store={{ load: () => FB.getEssays(session.email), save: (e) => FB.setEssays(session.email, e) }} check={requestAiCheck} Report={AiReport} skeletons={SKELETONS} /> :
    page === "realenglish" && isAdmin ? <RealEnglishPage key={session.email} email={session.email} store={{ load: () => FB.getRealEnglish(session.email), save: (p) => FB.setRealEnglish(session.email, p) }} /> :
    page === "mocks" ? <MockHub key={session.email} email={session.email} store={{ load: () => FB.getMocks(session.email), save: (m) => FB.setMocks(session.email, m) }} /> :
    page === "workbook" ? <WorkbookPage key={session.email} email={session.email} name={session.name} store={{ load: () => FB.getWorkbook(session.email), save: (w) => FB.setWorkbook(session.email, w) }} /> :
    page === "discussion" ? <DiscussionPage /> :
    page === "assignments" ? <AssignmentsPage session={session} modules={modules} setPage={setPage} setCurrentLesson={setCurrentLesson} /> :
    page === "lesson" && currentLesson ? <LessonPage key={currentLesson.id} lesson={currentLesson} session={session} setPage={setPage} isAdmin={isAdmin} openLesson={(id) => setCurrentLesson(modules.flatMap(m => m.lessons).find(l => l.id === id))} openPractice={(p) => { setPractice(p); setPage("practice"); }} /> :
    <CoursePage key={page==="courses"?"courses":"dashboard"} view={page==="courses"?"courses":"dashboard"} session={session} setPage={setPage} setCurrentLesson={setCurrentLesson} isAdmin={isAdmin} modules={modules} />;

  return (
    <AppShell session={session} page={page} setPage={setPage} logout={logout} isAdmin={isAdmin} modules={modules} setCurrentLesson={setCurrentLesson}>
      {body}
    </AppShell>
  );
}
