// A one-time hint on iPhone and iPad Safari: add IELTS8 to the Home Screen so it opens like an app.
// Hidden when the site already runs from the Home Screen, outside Safari on iOS, and after "Got it".
import { useState } from "react";
import { t } from "./i18n";

const KEY = "ielts8-install-hint";

export function isStandalone() {
  try { return window.navigator.standalone === true || window.matchMedia("(display-mode: standalone)").matches; } catch (e) { return false; }
}

function isIosSafari() {
  const ua = navigator.userAgent || "";
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|Instagram|FBAN|FBAV|Telegram/.test(ua);
}

export default function InstallHint() {
  const [hidden, setHidden] = useState(() => {
    try { return isStandalone() || !isIosSafari() || localStorage.getItem(KEY) === "done"; } catch (e) { return true; }
  });
  if (hidden) return null;
  const close = () => { try { localStorage.setItem(KEY, "done"); } catch (e) { /* hides for this visit */ } setHidden(true); };
  return (
    <div role="note" style={{ display:"flex", alignItems:"center", gap:12, background:"#F3F1FC", borderRadius:16, padding:"12px 14px", margin:"0 0 14px" }}>
      <img src="/icon-180.png" alt="" width="40" height="40" style={{ borderRadius:10, flexShrink:0 }} />
      <div style={{ flex:1, minWidth:0, fontSize:13, lineHeight:1.4, color:"#14123F" }}>
        <b>{t("Install IELTS8 on your iPhone")}</b><br />
        {t("Tap Share, then \"Add to Home Screen\".")} <span aria-hidden="true">⬆️</span>
      </div>
      <button onClick={close} style={{ border:"none", background:"#5F4FD9", color:"#fff", fontWeight:800, fontSize:12.5, padding:"8px 12px", borderRadius:999, cursor:"pointer", fontFamily:"inherit", flexShrink:0 }}>{t("Got it")}</button>
    </div>
  );
}
