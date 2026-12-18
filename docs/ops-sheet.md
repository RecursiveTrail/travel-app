# TrailTots Places — Google Form / Sheet ops

## Spreadsheet (created 2026-12-18 — live)

| Field | Value |
| --- | --- |
| Title | TrailTots Places Log |
| Spreadsheet ID | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI` |
| URL | https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit |
| Tab `places` | The Google Form's linked responses tab. Headers: Timestamp, Place name, Google Maps link, Category, Visit status, Kid-friendly, Rating, Notes, Trip day, Submitted by |
| Sharing | Anyone with the link: **Viewer** (the app reads it without signing in) |

**Agent access:** Google Sheets MCP can read / write this workbook (e.g. to delete QA rows).

## How the app talks to it (no Apps Script at runtime)

Requirements: `docs/specs/2026-12-18-places-form-public-sheet-requirements.md`.

- **Save:** a native form POST to the Google Form's `formResponse` URL, into a hidden iframe. Then the app reads the CSV back until the new row shows up (every 2s, up to 20s). Only then does it say Saved.
- **Read:** `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv&sheet=places` (+ cache-buster). Near real time, unlike publish-to-web.

## One-off setup

1. Run `scripts/apps-script/setup-form.gs` once from the Apps Script editor (or build the Form by hand): short-text items Place name, Google Maps link, Category, Visit status, Kid-friendly, Rating; paragraph item Notes; short-text Trip day, Submitted by. No sign-in, no email collection.
2. Link the Form's responses to the Sheet, rename the responses tab to `places`, and share the Sheet "Anyone with the link: Viewer".
3. Get the entry IDs: Form → ⋮ → Get pre-filled link → fill every item → copy the link; each `entry.<number>=` belongs to one item.
4. In `src/content/places-form.json` set `action` to `https://docs.google.com/forms/d/e/<form id>/formResponse`, each `fields.<key>.entry`, `sheetCsvUrl`, and `status`. Push to `main`.
5. Smoke: `curl -sL "<sheetCsvUrl>"` prints the header row (a 401 means the Sheet isn't public yet).

Changing a Form item's title changes the CSV header; keep the titles above (the CSV parser maps them by name). Adding or replacing an item changes its entry ID, so update the JSON too.

`scripts/apps-script/Code.gs` is the retired v1 Apps Script API, kept for reference only.

## App config paths

| Item | Path |
| --- | --- |
| Form action, entry IDs, CSV URL, fields, honeypot, min submit time | `src/content/places-form.json` (`VITE_PLACES_FORM_ACTION` / `VITE_PLACES_CSV_URL` override, e.g. local mock) |
| Save, read-back check, offline queue | `src/lib/places.ts` (`localStorage` key `trailtots.pendingPlaces`) |
| CSV parsing + newest-first sort | `src/lib/csv.ts` |
| Local mock Form + CSV | `scripts/mock-places-form.mjs` |
