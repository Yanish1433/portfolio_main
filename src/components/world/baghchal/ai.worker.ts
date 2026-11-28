// The computer's brain in a Web Worker: a thin wrapper over ai.ts (all the logic and tests live there).
import { chooseMove, hintMove, type Level } from "./ai";
import type { Move, State } from "./rules";

export type AiRequest = { id: number; state: Omit<State, "seen">; level: Level | "hint" };
export type AiReply = { id: number; move: Move | null };

// no "webworker" lib in tsconfig (it clashes with "dom"), so the worker global is typed by hand
const scope = self as unknown as { onmessage: ((e: { data: AiRequest }) => void) | null; postMessage: (m: AiReply) => void };

scope.onmessage = (e) => {
  const { id, state, level } = e.data;
  const s: State = { ...state, seen: {} };
  scope.postMessage({ id, move: level === "hint" ? hintMove(s) : chooseMove(s, level) });
};
