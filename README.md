<p align="center">
  <img src="logo.png" alt="Valara Board Logo" width="120" height="120">
</p>

<h1 align="center">Valara Board</h1>

<p align="center">
  <strong>Track. Focus. Master.</strong><br>
  A lightweight, local-first Kanban board web app for organizing tasks with boards, lists, and cards — no login, no tracking, 100% in your browser.
</p>

---

## Features

- **Boards, Lists & Cards** — Create multiple boards, organize customizable lists, and manage cards with descriptions, priority levels (*High*, *Medium*, *Low*), due dates, and interactive checklists with progress tracking.
- **Drag & Drop Everywhere** — Reorder cards smoothly across lists using desktop HTML5 drag & drop, mobile/touch drag handles, or keyboard shortcuts (`Alt + ↑ / ↓ / ← / →`).
- **Instant Search** — Filter cards in real time by title, description, priority, or checklist items.
- **Customizable Themes** — Switch between three Savanna-inspired background scenes (*Mittag*, *Abendrot*, *Morgendunst*).
- **100% Local & Offline-Ready (PWA)** — All data stays strictly in your browser's `localStorage` with multi-tab sync. Installable as a Progressive Web App with offline support via Service Worker (`sw.js`) and self-hosted fonts & dependencies.
- **JSON Backup & Restore** — Export your entire workspace as a JSON backup and import it anytime on another browser or device, with schema validation and undo support.
- **Accessible & Tactile UI** — Smooth GPU-accelerated micro-interactions, focus-trapped modals, ARIA live announcements, and full `prefers-reduced-motion` support.

---

## Tech Stack

Valara Board requires **no build step, no bundler, and no backend**:

- **UI:** [React](https://react.dev/) (production UMD) + [htm](https://github.com/developit/htm)
- **Styling:** Compiled Tailwind CSS utilities + custom CSS animations (`style.css`)
- **Typography:** Self-hosted variable fonts (*Baloo 2* & *DM Sans*)
- **Offline / PWA:** Vanilla Service Worker (`sw.js`) + Web App Manifest (`manifest.json`)

---

## Project Structure

```text
Valara-Board/
├── index.html          # Entry point, CSP & PWA meta tags
├── app.js              # Application logic & React components
├── style.css           # Styles, themes & motion animations
├── sw.js               # Service Worker (Network-First HTML, Cache-First assets)
├── manifest.json       # PWA manifest
├── logo.png            # App logo
├── vercel.json         # Security & caching headers for Vercel
├── _headers            # Security & caching headers for Cloudflare / Netlify
├── wrangler.jsonc      # Cloudflare Workers Static Assets & observability config
├── .assetsignore       # Excludes non-public repo/config files from edge assets
├── fonts/              # Self-hosted variable WOFF2 fonts & fonts.css
├── icons/              # Favicon, Apple Touch Icon & PWA icons
└── vendor/             # Local React, ReactDOM & htm bundles
```

---

## Running Locally

Because Valara Board is a static web app, any local HTTP server works (using `localhost` enables the Service Worker):

```bash
# Using Python
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## Deployment

Valara Board can be deployed directly to any static hosting provider without a build command:

- **Cloudflare Workers (Static Assets):** Pre-configured via `wrangler.jsonc`, `.assetsignore`, and `_headers` (strict file isolation, disabled public preview URLs, full observability, and edge security headers).
- **Vercel:** Pre-configured via `vercel.json` (CSP, HSTS, `X-Frame-Options`, `Permissions-Policy`, and cache headers).
- **Netlify:** Pre-configured via `_headers` with matching security and caching rules.

---

## Privacy & Security

- **Zero external requests:** Fonts, icons, and JavaScript dependencies are completely self-hosted.
- **No cookies or analytics:** Data is stored exclusively in `localStorage` under the key `valara.v2`.
- **Hardened headers:** Ships with a strict Content-Security-Policy (CSP), `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `COOP`, and `CORP`.
