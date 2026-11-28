"use client";
import { create } from "zustand";
import { BONUS_KEY, parseBonus, recordWin, serializeBonus, type Bonus, type BonusId } from "./bonus";

type BonusState = {
  bonus: Bonus;
  load: () => void;
  /** Record a win; returns the stamps this win earned. */
  win: (side: "T" | "G") => BonusId[];
};

export const useBonus = create<BonusState>((set, get) => ({
  bonus: {},
  load: () => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(BONUS_KEY);
    } catch {
      /* blocked storage: the bonus stamps still count this visit */
    }
    set({ bonus: parseBonus(raw) });
  },
  win: (side) => {
    get().load();
    const { bonus, fresh } = recordWin(get().bonus, side);
    if (fresh.length) {
      set({ bonus });
      try {
        localStorage.setItem(BONUS_KEY, serializeBonus(bonus));
      } catch {
        /* private mode */
      }
    }
    return fresh;
  },
}));
