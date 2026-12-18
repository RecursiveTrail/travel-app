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
| `/log` | Places form → Google Form `formResponse` appends a Sheet row (confirmed by reading it back) |
| `/places` | Newest-first list from the public Sheet CSV, plus entries still queued on the phone |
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

## Places (Google Form + public Sheet)

Spreadsheet (live): [TrailTots Places Log](https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit), tab `places` (the Form's responses tab). Requirements: `docs/specs/2026-12-18-places-form-public-sheet-requirements.md`. No runtime calls go to Apps Script.

- Config: `src/content/places-form.json` — `action` (`…/formResponse`), `fields.<key>.entry` (`entry.<id>`), `sheetCsvUrl`, labels/options, honeypot, min submit time. While `action` contains `PLACEHOLDER`, Submit is disabled and says why.
- Save: `src/lib/places.ts` builds a fresh hidden `<form method="POST" target=…>` + hidden iframe per send (same pattern as RecursiveTrail's contact form). The iframe can't prove a save (cross-origin), so after it loads the app polls the CSV every 2s for up to 20s for a new row with the same Place name + Maps link. Success shows only then; otherwise "Couldn't confirm the save…" and the entry stays queued.
- Read: `sheetCsvUrl` (gviz `tqx=out:csv&sheet=places`, plus a cache-buster) parsed by `src/lib/csv.ts`, newest first by Timestamp (falls back to reversed sheet order). The Sheet must be shared "Anyone with the link: Viewer".
- Offline queue: `localStorage` `trailtots.pendingPlaces`, resent on app open, the `online` event and Refresh. Before a resend the CSV is checked, so an entry that already landed is dropped instead of duplicated.

Local mock of the Form + CSV (fault injection included):

```bash
node scripts/mock-places-form.mjs 8788
VITE_PLACES_FORM_ACTION=http://localhost:8788/formResponse VITE_PLACES_CSV_URL=http://localhost:8788/csv npm run dev
curl "http://localhost:8788/fail?form=drop"   # form: ok | lag | drop | 404 | down; csv: ok | 401 | down
```

## PWA

Manifest + icons only. **No** service worker. **No** Add-to-Home-Screen popup.

## Deploy

Push to `main` runs `.github/workflows/deploy.yml` → GitHub Pages.

Repo Settings → Pages → Source: **GitHub Actions**.

## Catalog

`src/data/catalog.json` — 105 animals / birds / fruits. Each has `images[]` of 3–5 photos (`{ src, w, h, focus? }`, Wikimedia `upload.wikimedia.org` 1280px thumbs).

Watch shows **one page per subject** for 10s and crossfades through its photos (10s ÷ count each). Photos are `object-fit: contain` (never cropped) over a blurred, darkened copy of the same photo.

Paging on Watch is an explicit gesture pager, not native scroll-snap: pointer events on `.watch-root` (`touch-action: none`) drag a `transform` track; ≥40px or a flick pages, a shorter drag springs back, taps under 10px pass through. It wraps both ways, and any page change restarts the 10s timer. Desktop: wheel/trackpad (one page per gesture) and ↑/↓. QA: `docs/qa/swipe/qa-swipe.mjs` (real CDP touch swipes in iPhone 13 / Pixel 7 emulation).

Zoom is locked on Watch only (`src/lib/useNoZoom.ts`): the viewport meta gets `maximum-scale=1, user-scalable=no` while mounted and is restored exactly on unmount; iOS `gesture*` events, multi-touch `touchmove`, a second `touchend` within 300ms on non-buttons, and `ctrl+wheel` are `preventDefault`ed. A second finger cancels a pager drag, so a pinch never pages. Other routes keep normal zoom. QA: `docs/qa/no-zoom/qa-no-zoom.mjs`.

```bash
npm run catalog:count
node scripts/source-catalog-images.mjs   # rebuild images[] from species articles (en + 10 languages)
node scripts/audit-images.mjs            # status/type/size/duplicates -> docs/qa/image-audit.md
node scripts/find-portrait-images.mjs    # portrait candidates + contact sheets (scripts/.image-cache/portrait-sheets)
node scripts/apply-portrait-swaps.mjs    # apply hand-picked scripts/portrait-swaps.json; pins the result in overrides
```

- Picks rank by how many Wikipedia language editions use a file, then portrait orientation. Title filters drop maps, specimens, eggs, art, etc.
- Bad picks found on contact sheets go in `scripts/catalog-image-overrides.json` (`exclude`, `pin`, `count`, `focus`), then rerun the sourcing script.
- Sourcing uses `*.wikipedia.org` APIs because `commons.wikimedia.org` is blocked on some networks. API responses are cached in the OS temp dir.

## Sounds

On Watch, each subject page plays the EN → HI voiceover, then the animal's real recording looping at 60% level until the page changes (`src/lib/useSubjectAudio.ts`). Fruits and subjects without a clip repeat the name once at ~6s. The sound on/off toggle is stored in `localStorage` (`trailtots.sound`).

- Clips: `public/sounds/<id>.mp3` (2–5s, −16 LUFS, peaks limited to −3 dBFS, 50ms fades, mono 96 kbps)
- Attribution: `src/data/sounds.json`, shown at `/credits` (linked from Home)
- Coverage + licenses: `docs/qa/sound-coverage.md`; verification: `docs/qa/sound-verification.md`

Pipeline (Wikimedia Commons and Freesound; no Macaulay / YouTube / unclear licenses):

```bash
node scripts/fetch-sounds.mjs                 # candidates from species articles + Wikidata
node scripts/fetch-sounds.mjs --search koala  # add Commons search hits (SEARCH_TERMS)
node scripts/fetch-sounds-freesound.mjs koala # Freesound previews (CC0 / CC BY / CC BY-NC) -> sound-candidates-freesound.json
node scripts/build-sounds.mjs --trial         # encode every candidate for review
python scripts/tag-sounds.py                  # AudioSet tags (see file header for venv)
node scripts/propose-sounds.mjs               # ranked candidates; then edit scripts/sound-picks.json by hand
node scripts/build-sounds.mjs                 # write public/sounds, sounds.json, coverage report
python scripts/tag-sounds.py --final          # verification report
```

`build-sounds.mjs` merges every `docs/qa/sound-candidates*.json`. Audio tracks of Commons videos (koala, albatross) are listed in `sound-candidates-video.json` with the extracted wav as `local`.
