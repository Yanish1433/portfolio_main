import type { Metadata } from "next";
import { preload } from "react-dom";
import { RobotChatClient } from "@/components/recruiter/RobotChatClient";
import { PagodaHero } from "@/components/recruiter/PagodaHero";
import { RecruiterBook } from "@/components/recruiter/book/RecruiterBook";
import { buildPages } from "@/components/recruiter/book/chapters";
import styles from "@/components/recruiter/recruiter.module.css";
import { aboutPhoto } from "@/content/aboutPhoto";
import { OG_IMAGE } from "@/content/og";
import { profile } from "@/content/profile";
import { ThemeSwitch } from "@/components/recruiter/ThemeSwitch";
import { SoundToggle } from "@/lib/sound/SoundToggle";

const title = `${profile.name} — ${profile.title} (Recruiter view)`;

export const metadata: Metadata = {
  title,
  description: profile.tagline,
  openGraph: { type: "website", title, description: profile.tagline, images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title, description: profile.tagline, images: [OG_IMAGE] },
};

export default function RecruiterPage() {
  // The cover is the first thing painted: fetch its leather early.
  preload("/book/leather.webp", { as: "image" });
  return (
    <>
      <PagodaHero />
      <main>
        <RecruiterBook pages={buildPages(aboutPhoto())} name={profile.name} title={profile.title} />
      </main>
      <div className={styles.topBar} data-hud="top-bar">
        <SoundToggle className="h-11 min-w-11 sm:h-10" />
        <ThemeSwitch />
      </div>
      <RobotChatClient />
    </>
  );
}
