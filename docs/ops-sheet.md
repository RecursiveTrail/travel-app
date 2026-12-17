# TrailTots Places — Google Sheet / Form ops

## Spreadsheet (created 2026-12-18 — live)

| Field | Value |
| --- | --- |
| Title | TrailTots Places Log |
| Spreadsheet ID | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI` |
| URL | https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit |
| Tab `places` | Headers: Timestamp, Place name, Google Maps link, Category, Visit status, Kid-friendly, Rating, Notes, Trip day, Submitted by |
| Tab `form_meta` | Ops notes |

**Agent access:** Google Sheets MCP can create / read / write this workbook.

## Google Form (not created yet)

There is **no** Forms MCP/CLI in the agent environment. One-time human (or browser) steps:

1. Create a Google Form titled **TrailTots — Log a place** with questions matching the `places` headers (skip Timestamp — Form adds it).
2. Form → Responses → ⋮ → **Select response destination** → **Select existing spreadsheet** → this workbook → prefer tab that becomes responses (rename/merge into `places` if Google creates `Form Responses 1`).
3. Publish form; copy **formResponse** action URL + `entry.*` IDs into `src/content/places-form.json` (pre-filled link or viewform source).
4. Sheet → File → Share → **Publish to web** → `places` CSV → put URL in `VITE_PLACES_CSV_URL` / env for the in-app list.

## App config paths

| Item | Path |
| --- | --- |
| Form action + `entry.*` | `src/content/places-form.json` (placeholders until Form exists) |
| Demo CSV (committed) | `public/places-sample.csv` |
| Live CSV env | `VITE_PLACES_CSV_URL` (Pages Actions variable optional) |
| Spreadsheet ID (also in form JSON) | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI` |

**Refreshing entry IDs:** Open the published viewform → page source `FB_PUBLIC_LOAD_DATA_`, or ⋯ → Get pre-filled link → fill sample → Get link (`entry.*` appear in the URL).

## Capability matrix (2026-12-18 smoke)

| Capability | Status |
| --- | --- |
| Create Sheet | ✅ |
| Write Sheet | ✅ (demo rows appended to `places`) |
| Read Sheet | ✅ |
| Create Form via agent API | ❌ — browser / manual |
| Link Form → Sheet | ❌ agent — manual once |
| Publish CSV | ❌ agent — manual once (or script later) |
| In-app list without published CSV | ✅ via `places-sample.csv` fixture |
