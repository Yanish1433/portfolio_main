import { todAt, type Tod } from "@/lib/time/clock";

/** The hero is the real town, captured four times (one per time-of-day band) in a wide and a tall crop. */
export const HERO_TODS: readonly Tod[] = ["morning", "day", "evening", "night"];
export type HeroCrop = "wide" | "tall";
export type HeroFile = { avif: string; webp: string };

export const heroFile = (tod: Tod, crop: HeroCrop): HeroFile => ({
  avif: `/landing/hero/${tod}-${crop}.avif`,
  webp: `/landing/hero/${tod}-${crop}.webp`,
});

/** The hero picture(s) for a clock time (minutes since midnight): the same band logic the page's CSS keys on. */
export function heroForMinutes(minutes: number): Record<HeroCrop, HeroFile> & { tod: Tod } {
  const tod = todAt(minutes);
  return { tod, wide: heroFile(tod, "wide"), tall: heroFile(tod, "tall") };
}

/**
 * Static export has no server clock, so the right picture is chosen before paint by CSS ([data-tod], set by the time
 * script). This tiny script, run right after it, injects ONE preload per orientation for that band only.
 */
export const HERO_PRELOAD_SCRIPT = `(function(){try{var r=document.currentScript.parentElement;var t=r.dataset.tod;if(!t)return;[["landscape","wide"],["portrait","tall"]].forEach(function(o){var l=document.createElement("link");l.rel="preload";l.as="image";l.type="image/avif";l.media="(orientation: "+o[0]+")";l.href="/landing/hero/"+t+"-"+o[1]+".avif";document.head.appendChild(l)})}catch(e){}})();`;
