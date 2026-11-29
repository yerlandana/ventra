// Interface language: English, Russian, Kazakh.
// Only the interface is translated (menu, buttons, headings, hints). Course content (lessons, questions,
// texts, words) stays in English on purpose.
// Usage: t("English text") or t("Hello {name}", { name }). A string without a translation shows in English.
// Translations live in i18nDict.js, keyed by the English text.
import { useEffect, useState } from "react";
import DICT from "./i18nDict";

export const LANGS = [["en", "EN"], ["ru", "РУ"], ["kk", "ҚАЗ"]];
const KEY = "ielts8_lang";
const EVT = "ielts8:lang";
const COL = { ru: 0, kk: 1 };

let lang = (() => {
  try { const v = localStorage.getItem(KEY); return COL[v] != null ? v : "en"; } catch (e) { return "en"; }
})();
try { document.documentElement.lang = lang; } catch (e) { /* no document in tests */ }

export const getLang = () => lang;

export function setLang(l) {
  lang = COL[l] != null ? l : "en";
  try { localStorage.setItem(KEY, lang); } catch (e) { /* the choice lasts until reload */ }
  try { document.documentElement.lang = lang; } catch (e) { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}

export function t(s, vars) {
  let r = s;
  const c = COL[lang];
  if (c != null && DICT[s] && DICT[s][c]) r = DICT[s][c];
  if (vars) r = r.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  return r;
}

// Re-renders the calling component when the language changes. App uses it at the top,
// so the whole tree follows; separate screens that keep their own state call it too.
export function useLang() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    window.addEventListener(EVT, f);
    return () => window.removeEventListener(EVT, f);
  }, []);
  return lang;
}

export function LangSwitch({ dark }) {
  const cur = useLang();
  const fg = dark ? "#fff" : "#14123F";
  return (
    <div role="group" aria-label="Language" style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 999, background: dark ? "rgba(255,255,255,.12)" : "#F1EFFC", flexShrink: 0 }}>
      {LANGS.map(([id, label]) => (
        <button key={id} type="button" onClick={() => setLang(id)} aria-pressed={cur === id}
          style={{ border: "none", borderRadius: 999, padding: "5px 9px", fontSize: 11.5, fontWeight: 800, cursor: "pointer", fontFamily: "inherit",
            background: cur === id ? (dark ? "#fff" : "#5F4FD9") : "transparent", color: cur === id ? (dark ? "#14123F" : "#fff") : fg }}>
          {label}
        </button>
      ))}
    </div>
  );
}
