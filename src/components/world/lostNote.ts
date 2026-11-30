// step47: the full-screen notes shown on a lost WebGL context. Plain DOM on <body> (the canvas is dead, React may be too).
import { RECRUITER_HREF } from "../landing/routes";

const BG = "position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;z-index:9999;" +
  "background:radial-gradient(ellipse at 50% 60%,#3a2612 0%,#1b120a 55%,#120c08 100%);color:#f6e7c8;font:600 18px Mukta,system-ui,'Nirmala UI',sans-serif;text-align:center;padding:24px";
const BTN = "min-height:48px;min-width:44px;padding:10px 20px;border-radius:999px;font:700 16px Mukta,system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center;";

/** A small gold diyo (bowl + flame), the same colours as the loading screen. */
function diyo(): HTMLElement {
  const d = document.createElement("div");
  d.setAttribute("aria-hidden", "true");
  d.style.cssText = "position:relative;width:64px;height:56px";
  const flame = document.createElement("div");
  flame.style.cssText = "position:absolute;left:24px;top:0;width:16px;height:26px;border-radius:50% 50% 50% 50%/70% 70% 30% 30%;background:radial-gradient(ellipse at 50% 72%,#fff6d8 0%,#ffd35c 30%,#ff9a1f 62%,rgba(255,90,0,0) 78%);box-shadow:0 0 22px 8px rgba(255,160,40,.45)";
  const bowl = document.createElement("div");
  bowl.style.cssText = "position:absolute;left:6px;top:28px;width:52px;height:22px;border-radius:0 0 26px 26px;background:linear-gradient(#e7b65a,#a8701f 60%,#6b430f);box-shadow:0 -2px 0 #ffdc8a inset,0 4px 14px rgba(255,160,40,.25)";
  d.append(flame, bowl);
  return d;
}

function root(): HTMLElement {
  document.getElementById("gl-lost")?.remove();
  const n = document.createElement("div");
  n.id = "gl-lost";
  n.setAttribute("role", "alert");
  n.style.cssText = BG;
  document.body.appendChild(n);
  return n;
}

const text = (s: string, size = 18) => {
  const p = document.createElement("p");
  p.textContent = s;
  p.style.cssText = `margin:0;max-width:34ch;font-size:${size}px;line-height:1.4`;
  return p;
};

/** While recovering: the reload note (light mode). */
export function showRecovering() {
  root().append(diyo(), text("Your browser reset the 3D graphics. Reloading in light mode…"));
}

/** After the 3rd loss: a useful dead end. `onRetry` reloads in lite. */
export function showFinal(onRetry: () => void) {
  const n = root();
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Try again";
  retry.style.cssText = BTN + "color:#2a1a08;background:linear-gradient(#ffd27a,#e7b65a);border:2px solid #c9a227";
  retry.addEventListener("click", onRetry);
  const read = document.createElement("a");
  read.href = RECRUITER_HREF;
  read.textContent = "Read my profile in 1 min";
  read.style.cssText = BTN + "color:#fbe9b7;background:#3e2416;border:2px solid #c9a227";
  const row = document.createElement("div");
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:12px;justify-content:center";
  row.append(retry, read);
  n.append(diyo(), text("The 3D town needs more memory than this device has free right now."), row);
  retry.focus();
}
