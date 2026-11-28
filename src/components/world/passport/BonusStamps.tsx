"use client";
// The passport's last page: three bonus stamps for winning Bagh-Chal. They never change the 8/8 count.
import { useEffect } from "react";
import { BONUS_IDS, BONUS_INFO, bonusCount, type BonusId } from "./bonus";
import { useBonus } from "./bonusStore";

const dateOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function BonusSeal({ id, at }: { id: BonusId; at?: string }) {
  const info = BONUS_INFO[id];
  const faint = !at;
  return (
    <li style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 0, flex: "1 1 0" }}>
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" style={{ color: info.ink, opacity: faint ? 0.3 : 0.92, width: "100%", maxWidth: 76, height: "auto" }}>
        <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth={faint ? 2 : 3.2} strokeDasharray={faint ? "4 4" : undefined} />
        <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="1.2" />
        <text x="50" y="44" textAnchor="middle" fontSize="24" dominantBaseline="middle" style={{ filter: faint ? "grayscale(1)" : undefined }}>
          {info.icon}
        </text>
        <text x="50" y="66" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor">
          {info.stars}
        </text>
        <text x="50" y="80" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="currentColor" fontFamily="Kalam, system-ui, sans-serif">
          {info.name.toUpperCase()}
        </text>
      </svg>
      <span style={{ fontSize: 11, opacity: 0.75, textAlign: "center", lineHeight: 1.25, marginTop: 2 }}>{at ? dateOf(at) : info.hint}</span>
    </li>
  );
}

export default function BonusStamps() {
  const bonus = useBonus((s) => s.bonus);
  useEffect(() => useBonus.getState().load(), []);
  return (
    <section aria-label="Bonus stamps: Bagh-Chal" data-bonus-stamps style={{ marginTop: 10 }}>
      <p style={{ fontSize: 12, fontWeight: 700, textAlign: "center", margin: "0 0 4px" }}>
        Bonus: win Bagh-Chal in the town · {bonusCount(bonus)} / {BONUS_IDS.length}
      </p>
      <ul style={{ display: "flex", gap: 8, listStyle: "none", margin: 0, padding: 0, justifyContent: "center" }}>
        {BONUS_IDS.map((id) => (
          <BonusSeal key={id} id={id} at={bonus[id]} />
        ))}
      </ul>
    </section>
  );
}
