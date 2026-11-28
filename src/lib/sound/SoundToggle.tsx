"use client";

// 🔊 -> 🔉 (quiet) -> 🔇 pill. Imports only the gate and the mode store, never the engine (keeps first paint light).
import { pillClass } from "@/components/book";
import { useSound, useWorldSounds } from "./useSound";
import { NEXT_MODE, type SoundMode } from "./mode";

const ICON: Record<SoundMode, string> = { on: "🔊", quiet: "🔉", off: "🔇" };
const NAME: Record<SoundMode, string> = { on: "on", quiet: "quiet", off: "off" };

function TownWiring() {
  useWorldSounds();
  return null;
}

export function SoundToggle({ className, town = false }: { className?: string; town?: boolean }) {
  const { mode, cycle, play } = useSound();
  const label = `Sound ${NAME[mode]}. Press for ${NAME[NEXT_MODE[mode]]}`;
  return (
    <>
      {town && <TownWiring />}
      <button
        type="button"
        data-sound="off"
        data-sound-mode={mode}
        aria-label={label}
        title={label}
        className={pillClass(`justify-center ${className ?? ""}`)}
        onClick={() => {
          if (cycle() !== "off") play("ui.ting", { vol: 0.8 });
        }}
      >
        <span aria-hidden="true">{ICON[mode]}</span>
      </button>
    </>
  );
}
