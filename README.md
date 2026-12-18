# TrailTots (`travel-app`)

Mobile-first static app for road-trip **place logging** and toddler **animal reels**.

- **Live (GitHub Pages):** https://recursivetrail.com/travel-app/ (also `https://recursivetrail.github.io/travel-app/` → redirects)
- **Stack:** Vite + React + TypeScript
- **Brand / tokens:** `docs/design/DESIGN.md`
- **Requirements:** `docs/specs/2026-12-18-travel-app-requirements.md`
- **Sheet / Form ops:** `docs/ops-sheet.md`

## Routes

| Path | Purpose |
| --- | --- |
| `/` | Home hub — Log / Places / Watch |
| `/log` | Native places form → Google Forms `formResponse` (when linked) |
| `/places` | Newest-first list from published CSV (or sample fixture) |
| `/watch` | Baby reels (≥100 catalog items, multi-image fade slideshow) |

## Local development

```bash
npm install
npm run dev
```

Preview with the Pages base path:

```bash
npm run build
npm run preview
# open http://localhost:4173/travel-app/
```

## Places CSV

- Default demo: `public/places-sample.csv`
- Live: set `VITE_PLACES_CSV_URL` to the Sheet **Publish to web** CSV URL (or GitHub Actions variable of the same name)

Spreadsheet (live): [TrailTots Places Log](https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit)

## Google Form

Native UI posts to `formResponse` via hidden iframe (Petworld / Recursive Trail pattern). Config: `src/content/places-form.json`.

Until Form IDs are pasted, submit still **validates** and shows in-app success (does not POST). Create/link Form using `docs/ops-sheet.md`.

## PWA

Manifest + icons only. **No** service worker. **No** Add-to-Home-Screen popup.

## Deploy

Push to `main` runs `.github/workflows/deploy.yml` → GitHub Pages.

Repo Settings → Pages → Source: **GitHub Actions**.

## Catalog

`src/data/catalog.json` — animals / birds / fruits with Wikimedia `images[]` (YouTube retired from Watch).

```bash
npm run catalog:count
# optional: re-expand images from Commons
node scripts/expand-catalog-images.mjs
```

## Sounds

On Watch, each subject page plays the EN → HI voiceover, then the animal's real recording looping at 60% level until the page changes (`src/lib/useSubjectAudio.ts`). Fruits and subjects without a clip repeat the name once at ~6s. The sound on/off toggle is stored in `localStorage` (`trailtots.sound`).

- Clips: `public/sounds/<id>.mp3` (2–5s, −16 LUFS, peaks limited to −3 dBFS, 50ms fades, mono 96 kbps)
- Attribution: `src/data/sounds.json`, shown at `/credits` (linked from Home)
- Coverage + licenses: `docs/qa/sound-coverage.md`; verification: `docs/qa/sound-verification.md`

Pipeline (Wikimedia Commons only; no Macaulay / YouTube):

```bash
node scripts/fetch-sounds.mjs                 # candidates from species articles + Wikidata
node scripts/fetch-sounds.mjs --search koala  # add Commons search hits (SEARCH_TERMS)
node scripts/build-sounds.mjs --trial         # encode every candidate for review
python scripts/tag-sounds.py                  # AudioSet tags (see file header for venv)
node scripts/propose-sounds.mjs               # ranked candidates; then edit scripts/sound-picks.json by hand
node scripts/build-sounds.mjs                 # write public/sounds, sounds.json, coverage report
python scripts/tag-sounds.py --final          # verification report
```
