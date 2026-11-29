// step43: the landing "Projects by Yanish" cards. Everything comes from content/profile.ts; nothing is invented.
import { profile } from "../../content/profile";
import { featuredProjects, leadFirst, taglineOf } from "../../content/showcase";

export type LandingProject = {
  id: string;
  name: string;
  /** `pitch` if set, else the tagline (without a trailing concept note). */
  line: string;
  stack: string[];
  poster: string | null;
  liveUrl: string | null;
  repoUrl: string | null;
  disclaimer: string | null;
  /** Workshop (GitHub-only) cards: no picture, no Live button. */
  codeOnly: boolean;
};

const clean = (u: string | null | undefined) => (u && u.trim() ? u : null);

export function landingProjects(): LandingProject[] {
  const flags = featuredProjects();
  const ordered = leadFirst(flags, flags[0]?.id);
  const rest = profile.projects.filter((p) => !ordered.includes(p));
  const big: LandingProject[] = [...ordered, ...rest].map((p) => ({
    id: p.id,
    name: p.name,
    line: p.pitch || taglineOf(p),
    stack: p.stack,
    poster: p.media?.poster ?? null,
    liveUrl: clean(p.liveUrl),
    repoUrl: clean(p.repoUrl),
    disclaimer: p.disclaimer ?? null,
    codeOnly: false,
  }));
  const shop: LandingProject[] = (profile.workshop ?? []).map((w) => ({
    id: w.id,
    name: w.name,
    line: w.blurb,
    stack: w.stack,
    poster: null,
    liveUrl: null,
    repoUrl: clean(w.repoUrl),
    disclaimer: null,
    codeOnly: true,
  }));
  return [...big, ...shop];
}
