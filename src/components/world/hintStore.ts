import { useEffect } from "react";
import { create } from "zustand";

/** step46: how many zone/hall hints are showing. A zone hint wins over the generic walk/look hints, so at most 2 pills show at once. */
export const useHintStore = create<{ zone: number }>(() => ({ zone: 0 }));

/** A zone/hall hint calls this with whether it is showing. */
export function useZoneHint(on: boolean) {
  useEffect(() => {
    if (!on) return;
    useHintStore.setState((s) => ({ zone: s.zone + 1 }));
    return () => useHintStore.setState((s) => ({ zone: Math.max(0, s.zone - 1) }));
  }, [on]);
}

/** Pure: generic hints (walk, look around) step aside while any zone hint shows. */
export const genericHintsAllowed = (zoneCount: number) => zoneCount === 0;
