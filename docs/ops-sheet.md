# TrailTots Places — Google Sheet / API ops

## Spreadsheet (created 2026-12-18 — live)

| Field | Value |
| --- | --- |
| Title | TrailTots Places Log |
| Spreadsheet ID | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI` |
| URL | https://docs.google.com/spreadsheets/d/1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI/edit |
| Tab `places` | Headers: Timestamp, Place name, Google Maps link, Category, Visit status, Kid-friendly, Rating, Notes, Trip day, Submitted by |
| Tab `form_meta` | Ops notes |

**Agent access:** Google Sheets MCP can create / read / write this workbook.

## Places API (Apps Script web app)

The Google Form path was never built and is gone. Saves and the list go through an Apps Script web app bound to the Sheet (requirements: `docs/specs/2026-12-18-places-save-and-refresh-requirements.md`).

1. Sheet → Extensions → Apps Script → paste `scripts/apps-script/Code.gs`.
2. Deploy → New deployment → Web app, Execute as: **Me**, Who has access: **Anyone**.
3. Put the `/exec` URL in `src/content/places-api.json` as `{ "url": "…/exec" }` and push.
4. Smoke: `curl -sL "<url>"` returns `{ "ok": true, "rows": [...] }`.

Editing `Code.gs` later: Deploy → Manage deployments → edit the existing deployment → New version, so the URL stays the same.

## App config paths

| Item | Path |
| --- | --- |
| API URL | `src/content/places-api.json` (`VITE_PLACES_API_URL` overrides, e.g. local mock) |
| Form fields, honeypot, min submit time | `src/content/places-form.json` |
| Client + offline queue | `src/lib/placesApi.ts` (`localStorage` key `trailtots.pendingPlaces`) |
| Local mock API | `scripts/mock-places-api.mjs` |
