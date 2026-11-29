import Image from "next/image";
import Link from "next/link";
import { landingProjects } from "./projectsData";
import { RECRUITER_HREF, WORLD_HREF } from "./routes";
import s from "./landing.module.css";

/** "Projects by Yanish": the real projects from the profile, flagships with a picture, the workshop as compact code-only cards. */
export function Projects() {
  const list = landingProjects();
  if (!list.length) return null;
  return (
    <section className={s.projSection} aria-labelledby="proj-h">
      <h2 id="proj-h" className={s.peekH}>
        Projects by Yanish
      </h2>
      <ul className={s.projRow}>
        {list.map((p) => (
          <li key={p.id} className={`${s.projCard} ${p.codeOnly ? s.projSmall : ""}`}>
            {p.poster ? (
              <Image className={s.projPic} src={p.poster} alt="" width={1600} height={760} sizes="(min-width: 900px) 340px, 80vw" loading="lazy" />
            ) : (
              <span className={s.projFrame} aria-hidden="true">
                {p.name.charAt(0)}
              </span>
            )}
            <div className={s.projBody}>
              <h3 className={s.projName}>{p.codeOnly ? p.name : <Link href={`${RECRUITER_HREF}#${p.id}`}>{p.name}</Link>}</h3>
              <p className={s.projLine}>{p.line}</p>
              {p.disclaimer && <p className={s.projNote}>{p.disclaimer}</p>}
              <ul className={s.chips} aria-label="Built with">
                {p.stack.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              <div className={s.projLinks}>
                {p.liveUrl && (
                  <a href={p.liveUrl} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: live site`}>
                    Live
                  </a>
                )}
                {p.repoUrl && (
                  <a href={p.repoUrl} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: code on GitHub`}>
                    Code
                  </a>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <p className={s.projMore}>
        <Link href={WORLD_HREF} className={s.projGo} data-sound="off">
          See them inside the town →
        </Link>
      </p>
    </section>
  );
}
