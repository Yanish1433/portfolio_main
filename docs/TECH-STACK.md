# Yanish's Portfolio: Tools and Tech Stack

Live: https://yanish.com.np · Source: GitHub (`main` branch)

This file lists every tool, library and service used to build, test and ship the portfolio, and what each one does.

---

## 1. What the site is

| Part | Route | What it is |
|---|---|---|
| Landing page | `/` | A night-time hero, the "Enter the 3D town" door, the "Read my profile in 1 min" card and the Projects by Yanish section |
| 3D town | `/town` | A walkable 3D Newari (Bhaktapur-style) heritage square. You play Lakhey, collect 8 passport stamps, make pots, play Bagh-Chal, talk to the robot guide and more |
| Recruiter mode | `/recruiter` | A fast page-turning book with the same profile, no 3D. Night/Day switch |

The site is a **static export**: plain HTML, JS and assets, with no server of its own.

---

## 2. Core framework

| Tool | Version | Used for |
|---|---|---|
| **Next.js** | 15.5 | App Router, static export (`out/`), routing, image handling, fonts |
| **React** | 19.1 | All UI |
| **TypeScript** | 5 (strict) | All code; the import alias `@/*` → `src/*` |
| **Node.js** | 20+ | Build, scripts and tests |

## 3. 3D and graphics

| Tool | Used for |
|---|---|
| **three.js** (0.187) | The 3D engine (WebGL) |
| **@react-three/fiber** (R3F 9) | Writes the three.js scene as React components |
| **@react-three/drei** | Helpers: keyboard controls, the PerformanceMonitor, loaders, text and more |
| **@react-three/postprocessing** | Bloom (the glow) and tone mapping |
| @react-three/rapier | Installed, but not used (walking and collisions are custom code) |
| **Draco** (`public/draco`) | Decoder for compressed 3D models |
| **WebGL** | Real-time shadows, lights and custom shaders |

**Town engine features (custom code in `src/components/world/`):**
- Click/tap-to-walk, WASD, a phone joystick, and a camera rig with zone presets, eagle view, 360° view and a pottery close-up.
- A day/night clock (8 real minutes = 1 day), a weather layer, diyos and lamps.
- Adaptive quality (shadows and bloom drop on slow devices) and **crash recovery**: if the browser kills the 3D, the town reloads in light mode.
- Mini-games: pottery wheel, Bagh-Chal (tiger and goats), the prayer-wheel skills, the passport mission, the guestbook notes.

## 4. UI, animation and state

| Tool | Used for |
|---|---|
| **Tailwind CSS v4** (+ PostCSS) | Styling |
| **CSS Modules** | The loading screen, coach marks and book styles |
| **GSAP** | The easing curves for the cinema camera moves |
| Lenis | Installed, but not used |
| **zustand** | Shared state (world, zones, passport, onboarding, robot) |

**Fonts (self-hosted, Open Font License):** Kalam (handwritten) and Mukta (Latin + Devanagari), with Noto Sans as the fallback.

## 5. Content

- **`src/content/profile.ts`** is the single source of all text: name, projects, skills and journey. No CMS and no runtime fetch.
- `showcase.ts` orders the projects; `lead.ts` picks the lead project.
- Project posters live in `public/showcase/<id>/poster.webp`.

## 6. Characters and 3D models

| Tool | Used for |
|---|---|
| **Blender 5.2** (headless, Python scripts) | Builds the characters (Lakhey, Clay, Astro) by script, with nothing modelled by hand: `blender/scripts/make_*.py` |
| **MPFB 2 (MakeHuman for Blender)** | The base human body (CC0 assets) |
| **glTF-Transform CLI** | Compresses the exported models (Draco geometry + WebP textures) → `public/models/*.glb` (~0.4–0.8 MB each) |

## 7. Sound

| Tool | Used for |
|---|---|
| **Web Audio API** (custom synth, `src/lib/sound/`) | Synthesized UI clicks, bells and ambience. No recordings needed |
| **CC0 sound clips** (e.g. OpenGameArt) | A few ambient clips. Only CC0, never copyrighted audio or human voices |
| **ffmpeg** (`scripts/prep-audio.mjs`) | Encodes the clips to `.m4a` (mono, AAC 64k, loudness-matched) |

## 8. Robot guide

A small **rule-based chatbot** written by hand (`src/lib/robot/`): weighted keywords, phrases, fuzzy matching and slang expansion. It answers in English and Nepali. **No AI API is called at runtime**, so it's free and fast.

## 9. Outside services

| Service | Used for |
|---|---|
| **Cloudflare Pages** | Hosting + CDN (project `yanish-portfolio`), custom domain `yanish.com.np` |
| **Wrangler** (Cloudflare CLI) | Deploys the `out/` folder |
| **GitHub** | Source code |
| **Web3Forms** | The contact form (sends a message without a backend) |
| **Supabase** | The guestbook ("Leave a note") database. Notes are approved before they show |

Keys for Web3Forms/Supabase live only in a git-ignored `.env.local`, never in the repo.

## 10. Testing and quality

| Tool | Used for |
|---|---|
| **Node test runner** (`node --test`) + `scripts/ts-resolve.mjs` | 640+ unit tests (`src/**/*.test.ts`): camera maths, layouts, onboarding rules, phone wording, crash recovery and more |
| **ESLint 9** (`eslint-config-next`) | Linting (`npm run lint`) |
| **tsc** | Type checking |
| **Playwright** (headed Chromium) | Real-browser checks and screenshots at phone, tablet and desktop sizes; forced 3D-crash tests |
| **Lighthouse** | Performance and accessibility checks |
| **Python `http.server`** | Serves the built `out/` locally for testing |
| Capture scripts (`scripts/capture-*.mjs`) | The OG/share images and the landing peek clips |

## 11. How it was built (AI-assisted workflow)

| Tool | Used for |
|---|---|
| **Claude Code** | The AI coding agent (CLI) |
| **"First mate" workflow** | One lead agent (Claude Opus) plans and reviews; worker agents (Claude Sonnet/Haiku) write the code; a reviewer agent checks every plan before work starts |
| **Herdr** | Runs each worker agent in its own terminal tab and git worktree |
| **git worktrees** | Each task gets its own branch (`fm/<step>`), merged after checks |

## 12. Build and deploy commands

```bash
npm install                       # dependencies
npm run dev                       # local dev server
npm run lint                      # lint
npx tsc --noEmit                  # type check
node --no-warnings --import ./scripts/ts-resolve.mjs --test "src/**/*.test.ts"   # tests
npx next build                    # static export → out/
cd out && npx wrangler pages deploy . --project-name yanish-portfolio --branch main   # deploy
```

## 13. Folder map

```
src/
  app/            routes: / (landing), /town, /recruiter
  components/
    landing/      landing page (doors, peek clips, projects)
    world/        the 3D town (Player, camera, zones, pottery, baghchal,
                  passport, onboarding, robot, minimap, time, weather,
                  loading screen, crash recovery)
    recruiter/    recruiter book
    book/         shared page-turning book
  content/        profile.ts (all text), showcase, lead
  lib/            sound, time/clock, robot brain, guestbook, device (touch rule)
  store/          zustand world store
public/           models (.glb), draco, fonts, audio, showcase posters, og images
blender/          character build scripts (Python) + exports
scripts/          audio prep, capture scripts, test resolver
```
