"use client";

// The Bagh-Chal HUD (HTML, book-kit look): the side + level card, the playing bar (phones) / side card (tablet, desktop), the rules card and the result.
// Every control has data-hud and a tap target >= 44 px; phones get a full-width bottom bar of the declared height (layout.ts), with the
// joystick, action cluster and robot chat hidden by the Overlay while the game is open.
import { useEffect, useState } from "react";
import { btnClass, cardClass, pillClass } from "@/components/book";
import ps from "../passport/passport.module.css";
import { BONUS_INFO } from "../passport/bonus";
import { layoutTier, type LayoutTier } from "../touchControls";
import type { Level } from "./ai";
import { canUndo } from "./controller";
import { baghCtl } from "./engine";
import { BAR_TWO_ROWS, CARD_W, CARD_MARGIN, barHeight } from "./layout";
import { WIN_EATEN } from "./rules";
import { bagh, useBagh } from "./store";

const TAP = "min-h-[44px] min-w-[44px]"; // = TAP_MIN (touchControls.ts); literal so Tailwind sees the classes
const FLAGS = ["#d12a1a", "#1f6fd1", "#f2f2f2", "#2f9c5a", "#f2c230"];
const LEVELS: { id: Level; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];
const LEVEL_NAME: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };

function useViewport(): { vw: number; vh: number; tier: LayoutTier; reduced: boolean } {
  const read = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    return { vw, vh, tier: layoutTier(vw, vh, coarse), reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches };
  };
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    on();
    window.addEventListener("resize", on);
    window.addEventListener("orientationchange", on);
    return () => {
      window.removeEventListener("resize", on);
      window.removeEventListener("orientationchange", on);
    };
  }, []);
  return v;
}

const Btn = ({ id, children, onClick, primary = false, disabled = false, label, pressed, className = "" }: { id: string; children: React.ReactNode; onClick: () => void; primary?: boolean; disabled?: boolean; label?: string; pressed?: boolean; className?: string }) => (
  <button type="button" data-hud={id} data-sound="off" className={btnClass(primary, `${TAP} !px-2 !py-1 text-sm ${className}`)} onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={pressed}>
    {children}
  </button>
);

/** The status line: whose turn, and what the visitor can do (short on phones, where the bar is one line of chips). */
function useStatus(short: boolean): string {
  const s = useBagh();
  if (s.result) return s.result.outcome === "draw" ? "Draw" : s.result.won ? "You win!" : "You lost";
  if (s.thinking || s.game.turn !== s.side) return "Thinking…";
  if (s.busy) return "…";
  if (s.side === "G" && s.game.inHand > 0) return short ? "Place a goat" : "Your turn: place a goat";
  if (s.selected !== null) return "Tap a glowing dot";
  return s.side === "T" ? (short ? "Tap a tiger" : "Your turn: tap a tiger") : short ? "Tap a goat" : "Your turn: tap a goat";
}

const CHIP = "inline-flex h-7 items-center whitespace-nowrap rounded-full bg-[#3e2416] px-2.5 text-xs font-semibold text-[#fbe9b7]";

function Stats({ compact }: { compact: boolean }) {
  const side = useBagh((s) => s.side);
  const level = useBagh((s) => s.level);
  const inHand = useBagh((s) => s.game.inHand);
  const eaten = useBagh((s) => s.game.eaten);
  const status = useStatus(compact);
  return (
    <div className={compact ? "flex min-w-0 flex-nowrap items-center gap-1.5 overflow-hidden" : "flex flex-col items-start gap-1.5"} data-hud="bagh-stats" role="status" aria-live="polite">
      <span className={CHIP}>
        {side === "T" ? "🐅" : "🐐"} {compact ? LEVEL_NAME[level] : `${side === "T" ? "Bagh" : "Goats"} · ${LEVEL_NAME[level]}`}
      </span>
      <span className={CHIP}>🐐 {compact ? `${inHand} left` : `${inHand} to place`}</span>
      <span className={CHIP}>
        Eaten {eaten}/{WIN_EATEN}
      </span>
      <span className="truncate text-xs font-semibold">{status}</span>
    </div>
  );
}

function Actions({ vertical }: { vertical: boolean }) {
  const undosLeft = useBagh((s) => s.undosLeft);
  const history = useBagh((s) => s.history);
  const busy = useBagh((s) => s.busy);
  const result = useBagh((s) => s.result);
  const turn = useBagh((s) => s.game.turn);
  const side = useBagh((s) => s.side);
  const undoOk = canUndo(undosLeft, history, busy);
  const myTurn = turn === side && !busy && !result;
  return (
    <div className={vertical ? "grid grid-cols-2 gap-2" : "flex items-center gap-1.5"} data-hud="bagh-actions">
      <Btn id="bagh-undo" onClick={() => bagh.undo()} disabled={!undoOk} label={`Undo my last move (${undosLeft} left)`}>
        ↶ Undo {undosLeft}
      </Btn>
      <Btn id="bagh-hint" onClick={() => baghCtl.hint?.()} disabled={!myTurn} label="Show a hint">
        💡 Hint
      </Btn>
      <Btn id="bagh-rules" onClick={() => bagh.toggleRules()} label="Rules">
        📖 Rules
      </Btn>
      <Btn id="bagh-close" onClick={() => bagh.exit()} label="Close the game (it waits for you)">
        ✕ <span className={vertical ? "" : "sr-only"}>Close</span>
      </Btn>
    </div>
  );
}

function PlayingHud({ tier, vw, vh }: { tier: LayoutTier; vw: number; vh: number }) {
  const note = useBagh((s) => s.note);
  if (tier === "phone") {
    const h = barHeight(vw, vh);
    const oneRow = h < BAR_TWO_ROWS;
    return (
      <div
        data-hud="bagh-bar"
        className={cardClass("pointer-events-auto fixed inset-x-0 bottom-0 z-30 !rounded-b-none !p-2")}
        style={{ height: `calc(${h}px + env(safe-area-inset-bottom))`, paddingBottom: "calc(0.5rem + env(safe-area-inset-bottom))", paddingLeft: "max(0.5rem, env(safe-area-inset-left))", paddingRight: "max(0.5rem, env(safe-area-inset-right))" }}
        role="group"
        aria-label="Bagh-Chal controls"
      >
        <div className={oneRow ? "flex h-full items-center justify-between gap-2" : "flex h-full flex-col justify-between gap-1"}>
          <Stats compact />
          <Actions vertical={false} />
        </div>
        {note && (
          <p className="pointer-events-none absolute -top-8 left-2 right-2 rounded bg-[#3e2416] px-2 py-1 text-center text-xs text-[#fbe9b7]" role="status">
            {note}
          </p>
        )}
      </div>
    );
  }
  return (
    <div
      data-hud="bagh-card"
      className={cardClass("pointer-events-auto fixed z-30 flex flex-col gap-3 !p-3")}
      style={{ left: CARD_MARGIN, top: "50%", transform: "translateY(-50%)", width: CARD_W, maxHeight: "min(420px, calc(100dvh - 160px))" }}
      role="group"
      aria-label="Bagh-Chal controls"
    >
      <p className="text-base font-semibold">Bagh-Chal 🐅🐐</p>
      <Stats compact={false} />
      {note && <p className="text-xs italic">{note}</p>}
      <Actions vertical />
      <p className="text-[11px] opacity-70"><span className="[@media(hover:none)_and_(pointer:coarse)]:hidden">Esc closes it; </span><span className="hidden [@media(hover:none)_and_(pointer:coarse)]:inline">Tap Close to leave; </span>your game waits for you.</p>
    </div>
  );
}

function SetupCard({ tier }: { tier: LayoutTier }) {
  const [side, setSide] = useState(useBagh.getState().side);
  const [level, setLevel] = useState<Level>(useBagh.getState().level);
  const sideBtn = (id: "T" | "G", icon: string, name: string, sub: string) => (
    <button
      type="button"
      data-hud={`bagh-side-${id}`}
      data-sound="off"
      aria-pressed={side === id}
      onClick={() => setSide(id)}
      className={btnClass(side === id, "min-h-[64px] flex-1 !px-2 !py-2 text-left leading-tight")}
    >
      <span className="block text-lg">
        {icon} {name}
      </span>
      <span className="block text-[11px] opacity-80">{sub}</span>
    </button>
  );
  return (
    <div
      data-hud="bagh-setup"
      className={cardClass("pointer-events-auto fixed z-30 !p-3")}
      style={tier === "phone" ? { left: 8, right: 8, bottom: "calc(8px + env(safe-area-inset-bottom))", maxHeight: "calc(100dvh - 16px)", overflowY: "auto" } : { left: "50%", bottom: 32, transform: "translateX(-50%)", width: 420, maxWidth: "calc(100vw - 32px)" }}
      role="dialog"
      aria-label="Bagh-Chal: choose your side"
    >
      <p className="text-base font-semibold">Bagh-Chal: Tigers and Goats</p>
      <p className="mt-0.5 text-xs opacity-80">Nepal&apos;s board game. Choose your side; the computer plays the other.</p>
      <div className="mt-2 flex gap-2">
        {sideBtn("T", "🐅", "Be the Bagh", "4 tigers: eat 5 goats")}
        {sideBtn("G", "🐐", "Be the Goats", "20 goats: trap the tigers")}
      </div>
      <div className="mt-2 flex gap-2" role="group" aria-label="Level">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" data-hud={`bagh-level-${l.id}`} data-sound="off" aria-pressed={level === l.id} onClick={() => setLevel(l.id)} className={btnClass(level === l.id, `${TAP} flex-1 !px-2 !py-1 text-sm`)}>
            {l.label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Btn id="bagh-start" primary onClick={() => bagh.start(side, level)} className="flex-1">
          ▶ Start
        </Btn>
        <Btn id="bagh-setup-rules" onClick={() => bagh.toggleRules()}>
          📖 Rules
        </Btn>
        <Btn id="bagh-setup-close" onClick={() => bagh.exit()} label="Cancel">
          ✕
        </Btn>
      </div>
    </div>
  );
}

function RulesCard({ tier, vw, vh }: { tier: LayoutTier; vw: number; vh: number }) {
  const playing = useBagh((s) => s.phase === "playing");
  const bottom = tier === "phone" && playing ? barHeight(vw, vh) + 8 : 16;
  return (
    <div
      data-hud="bagh-rules-card"
      className={cardClass("pointer-events-auto fixed z-40 !p-3")}
      style={{ left: "50%", bottom, transform: "translateX(-50%)", width: 440, maxWidth: "calc(100vw - 16px)", maxHeight: `calc(100dvh - ${bottom + 16}px)`, overflowY: "auto" }}
      role="dialog"
      aria-label="Bagh-Chal rules"
    >
      <p className="text-base font-semibold">How to play</p>
      <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">
        <li>🐅 Four tigers start in the corners. 🐐 The goats put one goat down per turn (20 in all), then move one step along a line.</li>
        <li>A tiger steps one point along a line, or jumps over ONE goat to the empty point right behind it, and eats it.</li>
        <li>Tigers win by eating 5 goats. Goats win by boxing every tiger in, so none can move. Repeating the same position 3 times is a draw.</li>
      </ol>
      <p className="mt-2 rounded border border-dashed border-current/40 p-2 text-xs">
        <b>Tip for goats:</b> fill the edges first and keep goats in pairs, so a tiger never has an empty point to jump into.
      </p>
      <div className="mt-2 flex justify-end">
        <Btn id="bagh-rules-ok" primary onClick={() => useBagh.getState().set({ rulesOpen: false })}>
          Got it
        </Btn>
      </div>
    </div>
  );
}

function ResultCard({ tier, vw, vh, reduced }: { tier: LayoutTier; vw: number; vh: number; reduced: boolean }) {
  const result = useBagh((s) => s.result);
  const side = useBagh((s) => s.side);
  if (!result) return null;
  const bottom = tier === "phone" ? barHeight(vw, vh) + 8 : 32;
  const title = result.outcome === "draw" ? "A draw: the same position came round three times." : result.won ? (side === "T" ? "The tigers win! 🐅" : "The goats win! 🐐") : side === "T" ? "The goats boxed you in. Try again?" : "The tigers ate five goats. Try again?";
  return (
    <div
      data-hud="bagh-result"
      className={cardClass("pointer-events-auto fixed z-40 overflow-hidden !p-3 text-center")}
      style={{ left: "50%", bottom, transform: "translateX(-50%)", width: 400, maxWidth: "calc(100vw - 16px)" }}
      role="status"
      aria-live="polite"
    >
      {result.won && !reduced && (
        <div className={ps.confetti} aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => (
            <i key={i} style={{ left: `${(i * 37) % 100}%`, background: FLAGS[i % 5], animationDelay: `${(i % 7) * 0.18}s`, animationDuration: `${2.6 + (i % 5) * 0.4}s` }} />
          ))}
        </div>
      )}
      <p className="relative text-base font-semibold">{title}</p>
      {result.fresh.length > 0 && (
        <p className="relative mt-1 text-sm">
          {result.fresh.map((id) => (
            <span key={id} className={pillClass("mx-0.5 inline-block")}>
              {BONUS_INFO[id].icon} {BONUS_INFO[id].name} {BONUS_INFO[id].stars} stamped!
            </span>
          ))}
        </p>
      )}
      <div className="relative mt-2 flex justify-center gap-2">
        <Btn id="bagh-again" primary onClick={() => bagh.setup()}>
          Play again
        </Btn>
        <Btn id="bagh-result-close" onClick={() => bagh.exit()}>
          Close
        </Btn>
      </div>
    </div>
  );
}

export default function BaghChalHud() {
  const phase = useBagh((s) => s.phase);
  const rulesOpen = useBagh((s) => s.rulesOpen);
  const { vw, vh, tier, reduced } = useViewport();
  if (phase === "off") return null;
  return (
    <>
      {phase === "setup" && <SetupCard tier={tier} />}
      {phase === "playing" && <PlayingHud tier={tier} vw={vw} vh={vh} />}
      {phase === "playing" && <ResultCard tier={tier} vw={vw} vh={vh} reduced={reduced} />}
      {rulesOpen && <RulesCard tier={tier} vw={vw} vh={vh} />}
    </>
  );
}
