import type { Metadata } from "next";
import { OG_IMAGE } from "@/content/og";
import { profile } from "@/content/profile";
import { ExploreDoor, ReadDoor } from "@/components/landing/Doors";
import { Greeting } from "@/components/landing/Greeting";
import { Hero } from "@/components/landing/Hero";
import { PeekStrip } from "@/components/landing/Peek";
import { heroFile } from "@/components/landing/heroImages";
import { Projects } from "@/components/landing/Projects";
import { ScrollCue } from "@/components/landing/ScrollCue";
import s from "@/components/landing/landing.module.css";
import { SoundToggle } from "@/lib/sound/SoundToggle";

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

export default function Landing() {
  return (
    // step41: the landing is always night (no clock, no script): night theme, night hero, full night glow.
    <div className={s.root} data-time-root data-landing-root data-theme="night" data-tod="night" style={{ "--glow": 1 } as React.CSSProperties}>
      <link rel="preload" href="/fonts/Kalam-Regular-devanagari.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      <link rel="preload" as="image" type="image/avif" media="(orientation: landscape)" href={heroFile("wide").avif} />
      <link rel="preload" as="image" type="image/avif" media="(orientation: portrait)" href={heroFile("tall").avif} />
      <Hero />
      <div className={s.topBar} data-hud="top-bar">
        <SoundToggle className="h-11 min-w-11 sm:h-10" />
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
            <p className={s.or} aria-hidden="true">─ or ─</p>
            <ReadDoor />
          </div>
          <ScrollCue />
        </section>
        <div className={s.below}>
        <PeekStrip />
        <Projects />
        </div>
      </main>
    </div>
  );
}
