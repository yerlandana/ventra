// Copy protection for students: no text selection, copy, cut, right-click menu, dragging, saving
// or printing of course content. Answer fields (input, textarea, editable text) keep working as normal,
// so a student can still type, edit and paste their own answers.
// Same-origin pages opened inside the platform (mock tests, presentations) get the same guard.
// This is a deterrent, not real protection: screenshots, a phone camera or developer tools still work.
import { useEffect } from "react";

const CSS = `
html.ielts8-guard body, html.ielts8-guard body * { -webkit-user-select: none !important; user-select: none !important; -webkit-touch-callout: none !important; }
html.ielts8-guard input, html.ielts8-guard textarea, html.ielts8-guard [contenteditable="true"], html.ielts8-guard select { -webkit-user-select: text !important; user-select: text !important; }
html.ielts8-guard img { -webkit-user-drag: none; }
@media print { html.ielts8-guard body { display: none !important; } }
`;

const editable = (el) => {
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const tag = n.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || n.isContentEditable) return true;
  }
  return false;
};

function guard(doc) {
  if (!doc || doc.__ielts8Guard) return doc && doc.__ielts8Guard;
  const html = doc.documentElement;
  html.classList.add("ielts8-guard");
  const style = doc.createElement("style");
  style.textContent = CSS;
  (doc.head || html).appendChild(style);
  const target = (e) => e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
  const block = (e) => { if (!editable(target(e))) e.preventDefault(); };
  const keys = (e) => {
    const k = (e.key || "").toLowerCase();
    if (!(e.ctrlKey || e.metaKey)) return;
    if (k === "s" || k === "p" || k === "u") { e.preventDefault(); return; }
    if ((k === "c" || k === "x" || k === "a") && !editable(target(e))) e.preventDefault();
  };
  const evts = [["copy", block], ["cut", block], ["contextmenu", block], ["dragstart", block], ["selectstart", block], ["keydown", keys]];
  evts.forEach(([n, f]) => doc.addEventListener(n, f, true));
  const off = () => {
    evts.forEach(([n, f]) => doc.removeEventListener(n, f, true));
    html.classList.remove("ielts8-guard");
    style.remove();
    delete doc.__ielts8Guard;
  };
  doc.__ielts8Guard = off;
  return off;
}

// Turns the guard on for the page and for every same-origin iframe that loads while it is on.
export function useCopyGuard(on) {
  useEffect(() => {
    if (!on) return undefined;
    const offs = [guard(document)];
    const onLoad = (e) => {
      const el = e.target;
      if (!el || el.tagName !== "IFRAME") return;
      try { const d = el.contentDocument; if (d) offs.push(guard(d)); } catch (err) { /* another site's page: cannot reach it */ }
    };
    document.addEventListener("load", onLoad, true);
    // Frames that finished loading before the guard came on.
    document.querySelectorAll("iframe").forEach((el) => { try { if (el.contentDocument) offs.push(guard(el.contentDocument)); } catch (err) { /* cross-origin */ } });
    return () => { document.removeEventListener("load", onLoad, true); offs.forEach((f) => f && f()); };
  }, [on]);
}
