# Places v2: Google Form save + public Sheet read — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm (Form IDs supplied by CEO ops into `src/content/places-form.json`) |
| Owner | p-ceo |
| Priority | P0 (core path) |
| Supersedes | `2026-12-18-places-save-and-refresh-requirements.md` (Apps Script backend) |
| Sheet | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI`, tab `places` (the Form's linked responses tab) |
| Reference | RecursiveTrail `src/components/sections/Contact.astro` + `src/content/form.json` |

## Problem

User decision (09:41): no runtime calls through Apps Script. Save the RecursiveTrail way (a native form POSTs to Google Forms `formResponse`), make the Sheet public, and read rows directly from it.

## CEO locks

| Topic | Lock |
| --- | --- |
| Save | A native `<form method="POST" action="{action}" target="places-iframe">` with inputs named `entry.<id>`, read from `src/content/places-form.json` (`action`, `fields[].entry`). A hidden iframe gets the response. Same pattern as RecursiveTrail. |
| Form fields | All are Google Form short-text items except Notes, which is paragraph text, so any value is accepted. App-side validation: Place name required; Google Maps link required and must start with http(s). Category, Visit status, Kid-friendly, Rating and Trip day stay as app UI controls (chips/selects) that submit their text value. Honeypot `website_url` blocks the submit. |
| Read | The public CSV is `https://docs.google.com/spreadsheets/d/<id>/gviz/tq?tqx=out:csv&sheet=places&_=<now>`. The Sheet is shared "Anyone with the link: Viewer". The gviz endpoint is near-real-time, unlike publish-to-web. Parse with the existing `src/lib/csv.ts`. Columns: Timestamp, Place name, Google Maps link, Category, Visit status, Kid-friendly, Rating, Notes, Trip day, Submitted by. Sort newest first; the Timestamp is Google's format, like `18/12/2026 10:05:00`, or similar depending on locale. Sort robustly; if parsing fails, fall back to row order reversed. |
| Honest status | The iframe load can't prove a save worked, because the response is cross-origin. After the iframe loads, **verify by reading back**: poll the CSV every 2s for up to 20s for a row with the same Place name and Maps link that wasn't in the pre-submit snapshot. Show success only once it's found. If it's not found, show "Couldn't confirm the save. It's kept on this phone and will retry", keep the entry in the pending queue, and never show a fake success. |
| Offline queue | Keep the `localStorage` pending queue from v1. On app open, the `online` event, or Refresh, resend pending entries through a fresh hidden form + iframe, then verify the same way. Pending entries show at the top of the list with "Not sent yet". Avoid duplicates: before resending, check the CSV; if the entry is already there, drop it from the queue. |
| Refresh | Refresh re-fetches the CSV with a cache-buster, shows a spinner, then "Updated just now". On error, show a message with a Retry button. |
| Remove | The Apps Script client path: `src/content/places-api.json` and the fetch POST/GET to `script.google.com`. Keep `scripts/apps-script/Code.gs` only as the one-off setup script (it isn't used at runtime). |
| Privacy note | The Sheet is viewable by anyone with the link (user decision). Show nothing about this in the UI. |

## Acceptance criteria (p-qa)

- [ ] Submitting a place in the app adds a row to the Sheet `places` tab (check by reading the Sheet). Success appears only after the read-back finds the row.
- [ ] With a broken Form action, or offline: no fake success, the entry is queued, and it's sent and verified later without duplicates.
- [ ] Refresh shows a newly added Sheet row within a few seconds.
- [ ] The list shows real rows newest first, plus pending entries.
- [ ] There are no runtime requests to `script.google.com` (check the network log).
- [ ] QA test rows are removed from the Sheet afterwards. The PM lists them, and CEO or the PM deletes them via the Sheets tool.
- [ ] Deployed and verified live at https://recursivetrail.com/travel-app/ (save + Refresh on a mobile viewport).

## Handoff

**p-pm** drives **p-dev** → **p-qa** to PASS, then pushes once to `main`.
