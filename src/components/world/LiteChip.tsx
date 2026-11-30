"use client";

import { useState } from "react";
import { clearLite, isLiteGl, sessionStore } from "./recovery";

// step47: "⚡ Light mode" chip, shown only while the town runs lite after a graphics reset. Tap it for the explanation + Full quality.
// Desktop: under the ❓ (left 16, top 120). Phone: right of the ❓ (left 124, top 12), see onboarding/rules.ts liteChipRect.
const CSS = `
.glchip{position:fixed;z-index:20;left:max(16px,env(safe-area-inset-left));top:calc(max(12px,env(safe-area-inset-top)) + 108px);pointer-events:auto;font-family:Mukta,system-ui,sans-serif}
@media (max-width:1100px),(pointer:coarse) and (max-height:500px){.glchip{left:calc(max(12px,env(safe-area-inset-left)) + 112px);top:max(12px,env(safe-area-inset-top))}}
.glchip button{min-height:44px;min-width:44px;padding:0 14px;border-radius:999px;font:700 14px Mukta,system-ui,sans-serif;color:#fbe9b7;background:#3e2416;border:1.5px solid #c9a227;box-shadow:0 2px 0 #1f120a;cursor:pointer}
.glchip button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.glchip .gl-card{margin-top:8px;max-width:260px;padding:12px;border-radius:14px;color:#fbe9b7;background:#3e2416;border:2px solid #c9a227;box-shadow:0 10px 26px rgba(0,0,0,.55);font-size:14px;line-height:1.4}
.glchip .gl-card p{margin:0 0 10px}
`;

export default function LiteChip() {
  const [lite] = useState(isLiteGl);
  const [open, setOpen] = useState(false);
  if (!lite) return null;
  return (
    <div className="glchip" data-hud="lite-chip">
      <style>{CSS}</style>
      <button type="button" data-sound="off" aria-expanded={open} onClick={() => setOpen((o) => !o)}>⚡ Light mode</button>
      {open && (
        <div className="gl-card" role="status">
          <p>Running in light mode to save memory.</p>
          <button
            type="button"
            data-sound="off"
            onClick={() => {
              clearLite(sessionStore());
              const u = new URL(window.location.href);
              u.searchParams.delete("perf");
              window.location.replace(u.toString());
            }}
          >
            Full quality
          </button>
        </div>
      )}
    </div>
  );
}
