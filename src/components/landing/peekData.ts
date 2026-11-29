import { WORLD_HREF } from "./routes";

export type Peek = { id: string; caption: string; clip: string; poster: string; href: string };

/** "What's inside": four short muted loops recorded from the real town. Every tile opens the town (the town has no deep-link param). */
export const PEEKS: readonly Peek[] = [
  { id: "lakhey", caption: "Dance with Lakhey", clip: "/landing/peek/lakhey.webm", poster: "/landing/peek/lakhey.jpg", href: WORLD_HREF },
  { id: "pottery", caption: "Throw a pot", clip: "/landing/peek/pottery.webm", poster: "/landing/peek/pottery.jpg", href: WORLD_HREF },
  { id: "baghchal", caption: "Beat the tigers", clip: "/landing/peek/baghchal.webm", poster: "/landing/peek/baghchal.jpg", href: WORLD_HREF },
  { id: "sky", caption: "Explore sky temples", clip: "/landing/peek/sky.webm", poster: "/landing/peek/sky.jpg", href: WORLD_HREF },
];
