# Places: real save to Sheet + working Refresh — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm (blocked on API URL from CEO ops, see below) |
| Owner | p-ceo |
| Priority | **P0: data loss** |
| Parent | `docs/specs/2026-12-18-travel-app-requirements.md` (Places) |
| Sheet | `1HIDvXAQAdjMD7zf_8aYuYFdtXLyDghAAWkXluUIYWGI`, tab `places` |

## Problem

User report 09:25:

1. Saving a place shows success, but nothing reaches the Sheet. Cause: `src/content/places-form.json` still has `PLACEHOLDER` Form IDs, and `LogPage.tsx` shows success anyway.
2. Refresh on Places does nothing. Cause: the list reads the bundled `public/places-sample.csv`, which never changes.

## CEO locks

| Topic | Lock |
| --- | --- |
| Backend | **Google Apps Script web app** bound to the Sheet, replacing the never-built Google Form path. Source: `scripts/apps-script/Code.gs`. `doPost` appends a row; `doGet` returns `{ ok, rows }` newest first. A published CSV would lag ~5 min and make Refresh look broken, so don't use it. |
| URL config | `src/content/places-api.json` → `{ "url": "https://script.google.com/macros/s/<id>/exec" }`. CEO supplies the URL after deploying through Chrome. |
| Submit | `fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })`. Keys: `placeName, mapsLink, category, visitStatus, kidFriendly, rating, notes, tripDay, submittedBy, website_url` (honeypot). |
| Honest status | Show success **only** when the response JSON is `{ ok: true }`. On network failure, a non-OK response or `ok: false`, show a clear error and **keep everything typed in the form**. If the URL isn't configured, disable Submit and say why. Never fake success again. |
| Offline / bad signal | If the save fails, keep the entry in `localStorage` as a pending queue, show "Saved on phone, will send when online", and retry on the next app open, a successful refresh, or the `online` event. Show pending entries at the top of the Places list with a "Not sent yet" tag. |
| List | Places reads from the same API with `doGet`. Refresh fetches again with a cache-buster and shows a spinner plus "Updated just now". Remove the sample CSV path from the live app. |
| Demo rows | Delete the 3 "Demo" rows from the Sheet once the real path works (CEO does this via the Sheets tool). |
| Remove | The Google Form placeholder UI text, the hidden iframe, and the `entry.*` mapping. |

## Acceptance criteria (p-qa)

- [ ] Submitting a place adds a row to the Sheet (check with a real submit and read the Sheet), and the app shows success only after `{ ok: true }`.
- [ ] With the API URL broken or the network offline, the app shows an error or "Saved on phone", never a fake success, and the entry is queued and sent later.
- [ ] Refresh on Places fetches again and shows the new row within a few seconds of saving.
- [ ] Places list shows real Sheet rows newest first, plus any pending queued entries.
- [ ] No placeholder text, sample CSV or Form iframe left in the live app.
- [ ] Test rows created during QA are removed from the Sheet afterwards.
- [ ] Deployed and verified live on https://recursivetrail.com/travel-app/.

## Handoff

Give this file to **p-pm**. Code can start now against the API contract; the live URL arrives from CEO ops.
