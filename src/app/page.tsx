import type { Metadata } from "next";
import Image from "next/image";
import { OG_IMAGE } from "@/content/og";
import { profile, type Project } from "@/content/profile";
import { featuredProjects } from "@/content/showcase";
import { ExploreDoor, ReadDoor } from "@/components/landing/Doors";
import { Greeting } from "@/components/landing/Greeting";
import { Hero } from "@/components/landing/Hero";
import { PeekStrip } from "@/components/landing/Peek";
import { HERO_PRELOAD_SCRIPT } from "@/components/landing/heroImages";
import { RECRUITER_HREF } from "@/components/landing/routes";
import s from "@/components/landing/landing.module.css";
import TimePill from "@/lib/time/TimePill";
import { SoundToggle } from "@/lib/sound/SoundToggle";
import { TIME_SCRIPT } from "@/lib/time/timeScript";

const description = `${profile.name}: ${profile.title}. ${profile.tagline} Walk through my 3D Bhaktapur-style town, or take the quick view.`;

export const metadata: Metadata = {
  title: `${profile.name} · ${profile.title}`,
  description,
  openGraph: {
    type: "website",
    title: `${profile.name} · ${profile.title}`,
    description,
    images: [OG_IMAGE],
  },
  twitter: { card: "summary_large_image", title: `${profile.name} · ${profile.title}`, description, images: [OG_IMAGE] },
};

/** The three proof photos: flagships first, then any other project that has a poster. Cards without one are left out. */
function proofProjects(): Project[] {
  const flags = featuredProjects();
  const rest = profile.projects.filter((p) => !flags.includes(p) && p.media?.poster);
  return [...flags, ...rest].filter((p) => p.media?.poster).slice(0, 3);
}

export default function Landing() {
  const proof = proofProjects();
  return (
    // The inline script sets data-theme (day|night) and --glow on this wrapper before first paint, so React must not complain.
    <div className={s.root} data-time-root data-landing-root suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: TIME_SCRIPT }} />
      <link rel="preload" href="/fonts/Kalam-Regular-devanagari.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <script dangerouslySetInnerHTML={{ __html: HERO_PRELOAD_SCRIPT }} />
      <Hero />
      <div className={s.topBar} data-hud="top-bar">
        <SoundToggle className="h-11 min-w-11 sm:h-10" />
        <TimePill />
      </div>
      <main className={s.main}>
        <section className={s.first}>
          <Greeting>
            <p className={s.namaste} lang="ne">नमस्ते</p>
            <h1 className={s.welcome}>A whole Bhaktapur town, built in code.</h1>
            <p className={s.walk}>Walk in. Everything inside is me.</p>
            <p className={s.who}>
              {profile.name} · {profile.title}
            </p>
          </Greeting>
          <div className={s.doors}>
            <ExploreDoor />
            <ReadDoor />
          </div>
        </section>
        <div className={s.below}>
        <PeekStrip />
        {proof.length > 0 && (
          <ul className={s.proof} aria-label="A few projects">
            {proof.map((p, i) => (
              <li key={p.id} className={s.photo} style={{ "--tilt": `${[-2, 1.5, -1][i]}deg` } as React.CSSProperties}>
                <a href={`${RECRUITER_HREF}#${p.id}`}>
                  <Image src={p.media!.poster!} alt="" width={1600} height={760} sizes="(min-width: 900px) 220px, 30vw" loading="lazy" />
                  <span>{p.name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        </div>
      </main>
    </div>
  );
}
