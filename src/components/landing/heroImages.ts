export type HeroCrop = "wide" | "tall";
export type HeroFile = { avif: string; webp: string };

/** step41: the landing is always night, so night is the only hero picture (a wide and a tall crop). */
export const heroFile = (crop: HeroCrop): HeroFile => ({
  avif: `/landing/hero/night-${crop}.avif`,
  webp: `/landing/hero/night-${crop}.webp`,
});
