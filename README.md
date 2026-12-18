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
| `/log` | Native places form → Places API (Apps Script) appends a Sheet row |
| `/places` | Newest-first list from the same API, plus entries still queued on the phone |
| `/watch` | Baby reels (105 subjects, one 10s page each cycling 3–5 photos) |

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

## Places API

Spreadsheet (live): [TrailTots Places Log](https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit), tab `places`.

- Backend: Apps Script web app bound to the Sheet, source `scripts/apps-script/Code.gs` (`doPost` appends a row, `doGet` returns `{ ok, rows }` newest first).
- URL: `src/content/places-api.json` → `{ "url": "https://script.google.com/macros/s/<id>/exec" }`. `VITE_PLACES_API_URL` overrides it (local mock). Without a URL, Submit is disabled and says why.
- Client: `src/lib/placesApi.ts`. POST is `text/plain;charset=utf-8` JSON (no CORS preflight); success is shown only on `{ ok: true }`.
- Offline: a failed save (network / non-200) is kept in `localStorage` (`trailtots.pendingPlaces`) and retried on app open, the `online` event and each successful Places refresh. `{ ok: false }` (server rejected) is shown as an error and not queued.
- Form fields / honeypot / min submit time: `src/content/places-form.json`.

Local mock of the API (mimics the Apps Script 302 redirect and supports fault injection):

```bash
node scripts/mock-places-api.mjs 8787
VITE_PLACES_API_URL=http://localhost:8787/exec npm run dev
curl "http://localhost:8787/fail?mode=down"   # ok | slow | 500 | reject | down
```

## PWA

Manifest + icons only. **No** service worker. **No** Add-to-Home-Screen popup.

## Deploy

Push to `main` runs `.github/workflows/deploy.yml` → GitHub Pages.

Repo Settings → Pages → Source: **GitHub Actions**.

## Catalog

`src/data/catalog.json` — 105 animals / birds / fruits. Each has `images[]` of 3–5 photos (`{ src, w, h, focus? }`, Wikimedia `upload.wikimedia.org` 1280px thumbs).

Watch shows **one page per subject** for 10s and crossfades through its photos (10s ÷ count each). Photos are `object-fit: contain` (never cropped) over a blurred, darkened copy of the same photo.

```bash
npm run catalog:count
node scripts/source-catalog-images.mjs   # rebuild images[] from species articles (en + 10 languages)
node scripts/audit-images.mjs            # status/type/size/duplicates -> docs/qa/image-audit.md
```

- Picks rank by how many Wikipedia language editions use a file, then portrait orientation. Title filters drop maps, specimens, eggs, art, etc.
- Bad picks found on contact sheets go in `scripts/catalog-image-overrides.json` (`exclude`, `pin`, `count`, `focus`), then rerun the sourcing script.
- Sourcing uses `*.wikipedia.org` APIs because `commons.wikimedia.org` is blocked on some networks. API responses are cached in the OS temp dir.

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
