# Portfolio Architecture & Design Rules — Mukunda Patil

## Core Identity & North Star
- Owner: Mukunda Patil (Cloud & DevOps Engineer, MCA '27, Pune / Surat, India; GitHub: mukunda6751).
- Aesthetic Direction: Engineered retro-futurist Swiss systems minimalism inspired by `haoqi.design` (live HUD telemetry + architectural grid), `dejiajetomobi.com` (sliding ruler nav), `samfcheng.com` (interactive swinging 2D lanyard ID badge), and `apacheco.work` (3-second recruiter clarity + rotating border-beam dark cards).
- STRICT ANTI-SLOP RULES: No purple/pink gradients, no generic glassmorphism blobs, no stock illustrations, no cluttered skill progress bars, no heavy Three.js/WebGL bundles that degrade mobile FPS or SEO.

## Tech Stack Constraints
- Use Astro 5 static output + Tailwind CSS v4 (`@tailwindcss/vite` via `@import "tailwindcss";` and `@theme` in `src/styles/global.css` — NEVER create a `tailwind.config.js`).
- Use `@lucide/astro` for icons (not deprecated `lucide-astro`).
- Use Context7 MCP before writing Tailwind v4 or Astro 5 APIs if unsure.
- Fonts (self-hosted via `@fontsource`): `Space Grotesk` (display headings), `Inter` (body), `JetBrains Mono` (telemetry, tags, index timestamps, CLI labels).
- Respect `prefers-reduced-motion` across all GSAP and spring animations.

## Visual System & Tokens
- Dark Mode (Default): Background `#0A0A0A`, Surface `#111111`, Border hairline `#222222`, Primary Text `#F5F5F5`, Muted Text `#8A8A8A`.
- Light Mode (Toggleable): Background `#FAFAFA`, Surface `#FFFFFF`, Border hairline `#E4E4E4`, Primary Text `#0A0A0A`, Muted Text `#5A5A5A`.
- Single Electric Accent: `#FF5500` (AWS / terminal orange) used sparingly for active indicator needle, live status dot, focus rings, and key highlights.
- Layout: Crisp 1px architectural grid lines, generous negative space, OS/file-style section labels (`01_SYSTEMS`, `02_PROJECTS`, `03_WRITING`, `04_EXPERIENCE`, `05_CONTACT`).

## Swappable Personal Asset Slots
- NEVER hardcode external random image URLs.
- Wire every personal visual to `public/assets/` with clean SVG/CSS fallbacks so the site looks finished immediately before real images are dropped in:
  - `/assets/avatar.webp` — Portrait photo on the swinging lanyard ID badge (fallback: crisp monochrome monogram + grid pattern).
  - `/assets/character.png` — Optional 2D cyber-HUD character / sticker overlay slot with transparent background support.
  - `/assets/resume.pdf` — Direct Resume download button target.
  - `/assets/demo-*.mp4` — Optional 8-second muted looping clips inside project case-study drawers (fallback: clean structured architecture diagram in SVG).

## Content Single Source of Truth
- Store ALL bio copy, projects, AWS Builder Center articles, INCON 2027 publication, certifications, and social links in `src/data/profile.ts`. Components must stay purely presentational.

## SEO, GEO & Verification Gates
- Emit 100% crawlable static HTML with `Person` and `ProfilePage` JSON-LD linking GitHub (`mukunda6751`), LinkedIn (`mukundapatil6751`), and AWS Builder Center.
- Generate `robots.txt` and `sitemap.xml` aligned with `https://mukunda6751.github.io`.
- After every major UI pass, verify the running dev server (`http://localhost:4321`) using Chrome DevTools MCP at both `1440x900` and `390x844`: zero console errors, zero horizontal scroll, sharp contrast, and smooth 60fps interaction.
