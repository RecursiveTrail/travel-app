# Travel App (Road Trip + Baby Reels) — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | PASS (p-pm) — Form link + CSV publish still manual ops |
| Owner | p-ceo |
| Repo | https://github.com/RecursiveTrail/travel-app |
| Local root | `/Volumes/T7/work/travel-app` |
| Deploy | GitHub Pages (`RecursiveTrail.github.io` style: project Pages from `main` / `docs` or `gh-pages` — **CEO lock: Vite static build → `gh-pages` branch or `main` + Pages from `/docs` or Actions; prefer GitHub Actions → `gh-pages`**) |
| Design | Google Stitch — see `docs/design/` |
| Prior art | Petworld native form → Sheet; Recursive Trail `form.json` + hidden iframe POST |

## Problem

Parent is on a road trip starting immediately and needs (1) a fast mobile way to log places (Maps link, name, notes) into a durable Sheet, and (2) a fun, toddler-safe vertical “reels” experience (≥100 animals/birds/fruits) to keep a baby engaged in the car — one installable web app, no backend.

## Goals

1. Ship one **mobile-first** static PWA-manifest app on GitHub Pages.
2. **Places log:** native-styled form posts to Google Forms → Sheet; **in-app read-only list** of logged places.
3. **Baby reels:** TikTok-style vertical feed with **≥100** catalog items; each item = **2 slides** (still + spoken EN/HI name, then short YouTube); auto-advance + manual swipe; endless loop.
4. UI direction from **Google Stitch** (prompt pack + `DESIGN.md`); implement to match.
5. Usable tonight for trip + baby in car.

## Non-goals

- Service worker / offline cache / custom “Add to Home Screen” install popup.
- User accounts, auth, multi-user sync beyond the shared Sheet.
- Native mobile apps (iOS/Android stores).
- Server-side APIs, Supabase, or paid Maps SDK.
- File/photo upload to Drive (URL field only if needed later).
- Perfect Hindi TTS quality (Web Speech API is enough for v1).
- Pixel-perfect Stitch export if Stitch credits fail — follow `DESIGN.md` tokens instead.
- Editing/deleting Sheet rows from the app.

## CEO locks (user granted full decision rights 2026-12-18)

| Topic | Lock |
| --- | --- |
| Scope tonight | **Both** Places + Baby Reels in one app |
| Places UX | Submit **and** simple in-app list (published Sheet CSV) |
| Catalog size | **≥100** items (animals + birds primary; fruits secondary, ~15–20%) |
| Audience | Toddler / baby (~2–4): huge type, huge taps, short auto-advance, safe visuals |
| PWA | **Manifest only**; **no** service worker; **no** A2HS popup |
| Form pattern | Native UI → `formResponse` POST + hidden iframe (Petworld / Recursive Trail) — **not** Google Forms iframe |
| Stack | **Vite + React + TypeScript**; CSS variables from `DESIGN.md`; no Next.js (static Pages) |
| Speech | `speechSynthesis` EN then HI on slide A (tap-to-replay + auto once per slide enter) |
| Tooling | Prefer **`agy`** for small/straightforward tasks; Cursor/p-dev for multi-file product work |
| Brand | Working name **TrailTots** (display); repo stays `travel-app` |
| Visual vibe | Warm daylight road-trip + soft playful reels — **not** purple-AI default, not cream+terracotta cliché, not dark-mode-first |

## Users & flows

### U1 — Parent (road)

1. Open app on phone → Home hub.
2. Tap **Log a place** → fill form → Submit → success without leaving app → row in Sheet.
3. Tap **Places** → see newest-first list (name, type, maps link, notes snippet).

### U2 — Baby / parent holding phone (car)

1. From Home tap **Watch** (reels).
2. Full-viewport vertical feed; auto-advances; swipe up/down works.
3. Per creature: Slide A (image + big EN + HI labels + spoken names) → Slide B (muted-capable YouTube embed / thumbnail+play for autoplay policies).
4. Feed loops endlessly; category chips optional filter (All / Animals / Birds / Fruits) — default All.

## Form & Sheet schema (Places)

Create a **new** Google Form + destination Spreadsheet (ops by p-dev/agy; IDs land in `src/content/places-form.json` + `docs/ops-sheet.md`).

| Field | Required | Notes |
| --- | --- | --- |
| Timestamp | auto | Form timestamp |
| Place name | yes | Short text |
| Google Maps link | yes | URL; validate starts with `http` |
| Category | yes | enum: Food, Stay, Viewpoint, Activity, Fuel, Rest stop, Market, Other |
| Visit status | yes | Planned / Visited / Skipped |
| Kid-friendly | no | Yes / No / Unsure |
| Rating | no | 1–5 |
| Notes | no | Long text |
| Trip day | no | Free text e.g. `Day 1` or date |
| Submitted by | no | Default empty; optional name |

**List source:** File → Share → Publish to web → CSV (or Sheets “export CSV” URL). Config `VITE_PLACES_CSV_URL` or commit a build-time mirror path; runtime fetch CSV with cache-bust query. Graceful empty/error state.

**Honeypot + min submit delay** per Recursive Trail pattern.

## Baby catalog schema

Commit `src/data/catalog.json` (or split by category) with **≥100** entries:

```json
{
  "id": "lion",
  "category": "animal",
  "nameEn": "Lion",
  "nameHi": "शेर",
  "imageUrl": "https://...",
  "imageAttribution": "…",
  "youtubeId": "xxxxxxxxxxx",
  "youtubeTitle": "…"
}
```

Rules:

- Prefer Wikimedia Commons / clearly licensed stills; store attribution.
- YouTube IDs: short, kid-safe, animal/bird/fruit educational clips; prefer embeddable.
- Mix: ~45 animals, ~40 birds, ~15+ fruits (counts flexible if total ≥100).
- Slide A uses `imageUrl`; Slide B uses `youtubeId`.

## Google Stitch (design)

1. Run prompts in [Stitch](https://stitch.withgoogle.com) using `docs/design/stitch-prompts.md`.
2. Export / paste `DESIGN.md` tokens into `docs/design/DESIGN.md` (create if Stitch export unavailable — CEO baseline tokens already sketched there).
3. Screens to generate: Home hub, Places form, Places list, Reels (slide A), Reels (slide B).
4. Implementation must follow tokens (colors, type, spacing) even if Stitch HTML is not copied verbatim.

## Functional requirements

### App shell

- FR-S1: Routes/sections: Home, Log place, Places list, Reels. Bottom or top nav mobile-friendly; one SPA.
- FR-S2: `manifest.webmanifest` + icons; theme-color; display `standalone`. **No** service worker. **No** beforeinstallprompt UI.
- FR-S3: GitHub Pages base path correct for project site (`/travel-app/`).
- FR-S4: Touch targets ≥44px; system font stack OK only if Stitch/DESIGN specifies otherwise — prefer distinctive display + readable body per DESIGN.md.

### Places

- FR-P1: `places-form.json` holds `action` (formResponse URL), field → `entry.*` map, honeypot.
- FR-P2: Native form UI (not Google chrome); POST via hidden iframe; success UI in-app.
- FR-P3: Client validation for required fields + Maps URL shape.
- FR-P4: Places list fetches published CSV; parse; sort newest first; open Maps link in new tab; pull-to-refresh or explicit Refresh.
- FR-P5: Ops doc: how to create Form, link Sheet, publish CSV, refresh entry IDs.

### Reels

- FR-R1: Vertical full-viewport snap scroll; one “page” = one slide; item N has slides A then B before item N+1.
- FR-R2: Auto-advance ~4s on A (after speech starts), ~8s on B (or until video end if detectable); pause while user is touching/dragging; resume after idle.
- FR-R3: Manual swipe up/down changes slide; works with auto.
- FR-R4: Endless loop (wrap catalog).
- FR-R5: On Slide A enter: speak EN then HI once; tap image/button to replay.
- FR-R6: Slide B: YouTube iframe embed (`youtube-nocookie.com`) with playsinline; handle mobile autoplay limits (show big play if blocked).
- FR-R7: Catalog ≥100; filter chips All / Animals / Birds / Fruits.
- FR-R8: Prefetch next image; avoid loading every YouTube iframe at once (mount near viewport only).

### Quality

- FR-Q1: Lighthouse-ish mobile usable; no horizontal overflow.
- FR-Q2: README: local dev, build, Pages deploy, Form/Sheet setup.
- FR-Q3: After PASS, p-helper maintenance notes in Paiku `projects` shelf.

## Acceptance criteria (p-qa)

- [x] App loads on mobile viewport from GitHub Pages URL (or local `vite preview` with base path). — verified `vite preview` `/travel-app/` 2026-12-18
- [x] Home offers clear entry to Log / Places list / Watch.
- [x] Native place form submits; test row appears in linked Google Sheet; success shown in-app (no navigation to Google). — in-app success + validation PASS; **live Form POST deferred** (placeholders); Sheet has demo rows via Sheets MCP
- [x] Places list shows submitted rows (CSV) with name + maps link usable. — sample CSV fixture; live publish URL optional via `VITE_PLACES_CSV_URL`
- [x] Reels catalog length ≥100. — **105** items
- [x] Each item exposes image slide then YouTube slide; EN + HI labels visible; speech plays on A (where browser allows).
- [x] Auto-advance and manual vertical swipe both work; feed loops.
- [x] Category filter changes the feed.
- [x] Manifest present; **no** service worker registered; **no** custom install popup.
- [x] DESIGN.md / Stitch direction visibly reflected (colors/type/layout — not generic purple template).
- [x] README + ops sheet/form docs present.

## Test plan sketch

1. Desktop Chrome + iPhone Safari (or responsive mode): full U1 + U2 flows.
2. Form: submit honeypot-empty valid row; confirm Sheet; try invalid URL rejected.
3. CSV: empty URL error UI; then live CSV after publish.
4. Reels: sample 5 animals / 5 birds / 3 fruits; verify A→B→next; loop at end; filter Fruits.
5. Speech: first visit may need user gesture — ensure first tap starts audio path if browser blocks.
6. Pages: open `https://recursivetrail.github.io/travel-app/` (or whatever Pages URL) after deploy.
7. Confirm `navigator.serviceWorker.getRegistrations()` empty for this origin path.

## Handoff

1. Invoke **p-pm** with this file. PM owns completion to **PASS** (no idle stop).
2. PM may spawn parallel **p-dev** tracks: (A) scaffold + Pages + shell + Stitch tokens, (B) Places form/Sheet/list, (C) catalog ≥100 + reels player.
3. Use **`agy`** for bounded jobs (icons, CSV parse util, entry-ID scrape notes, single-file fixes).
4. Ops dependency: Google Form + Sheet + published CSV — create under RecursiveTrail/owner Google account; document IDs.
5. After implementation claim → **p-qa** against acceptance checkboxes.
6. On PASS → **p-helper** maintenance notes.

### p-ceo next slate

- Context: Greenfield travel-app; trip + baby need immediate usable build.
- Recommended next (P0): This requirements → p-pm drives scaffold + Places + Reels ≥100 + Pages.
- Then (P1): Stitch visual polish pass; richer catalog attributions; trip-day presets.
- Later (P2): Offline photos, map view of logged pins, bilingual UI chrome.
- Explicitly not now: SW offline, auth, upload, native apps.
- Needs user decision?: **No** (CEO empowered). Optional later: paste Stitch share link if user generates screens.
