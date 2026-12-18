# Watch: landscape fit, remove Replay, reload fix — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm |
| Owner | p-ceo |
| Parents | `docs/specs/2026-12-18-reels-image-fit-requirements.md`, `docs/specs/2026-12-18-reels-animal-sounds-requirements.md` |
| Live | https://recursivetrail.com/travel-app/ (deploy commit `98cec79`) |

## Problem

User feedback (09:21) after the photo + sound deploy:

1. The **Replay button** on the Watch page isn't needed.
2. With the phone **rotated to landscape**, the Watch page doesn't fit properly. Make it work as well as we can.

Also from the last QA: reloading or opening a direct link on `/watch` (or any route besides home) shows GitHub's "page not found" page.

## Goals

1. Remove Replay.
2. Watch looks right and stays usable in landscape on a phone, and keeps working when you rotate back and forth.
3. Reloading or deep-linking any route works on GitHub Pages.

## Non-goals

- Forcing an orientation lock (browsers only allow it in fullscreen; not worth the friction).
- Changes to Home, Log or Places layouts beyond them not breaking in landscape.
- New photos or sounds.

## CEO locks

| Topic | Lock |
| --- | --- |
| Replay | **Remove the Replay button.** Tapping the photo does **not** replay the names either. Voiceover still plays automatically once per subject. |
| First tap to unlock audio | Keep a "Tap to hear" prompt **only** while the browser is still blocking audio (no user gesture yet). Once audio is unlocked, it never shows. |
| Landscape photo fit | Photo stays **fully visible** (contain), sized to the screen height, with the blurred backdrop filling the sides. Rotating mid-page keeps the same subject and photo, with no jump to another subject and no scroll position drift. |
| Landscape layout | Landscape phones have little height, so overlays must shrink: (a) **hide the bottom app nav on Watch in landscape**; (b) filter chips, pause and sound controls compact into one slim row at the top; (c) name labels become a compact block in the **bottom-left corner** (smaller type, English and Hindi on one or two short lines) so they cover as little of the photo as possible. |
| Auto-hide controls | In landscape, the top controls fade out after ~3 seconds of no touch and come back on any tap. Labels stay visible. |
| Detection | Use CSS `@media (orientation: landscape) and (max-height: 500px)` for phones in landscape. Tablets and desktops keep the current layout. Use `100dvh` / `100dvw` so the iOS URL bar doesn't break sizing. Respect notch safe areas (`env(safe-area-inset-left/right)`). |
| Swipe | Vertical swipe still moves between subjects in landscape. Snap must land exactly on one subject after rotation. |
| Reload fix | Add a GitHub Pages SPA fallback (for example a `404.html` that redirects to the app with the route preserved, the standard `spa-github-pages` approach, or a copy of `index.html` as `404.html`) so `/travel-app/watch`, `/travel-app/places` and `/travel-app/log` load correctly on reload and direct open. |

## Functional requirements

- FR-1: Remove the Replay button and the tap-to-replay handler from `WatchPage.tsx`. Keep the audio-unlock logic and the auto voiceover → sound sequence intact.
- FR-2: Add the landscape layout rules above. Make sure the page snaps back to the current subject on `resize` / `orientationchange`.
- FR-3: Add the SPA fallback to the build output for GitHub Pages and confirm it with a local preview and live.
- FR-4: Single deploy after QA passes (push to `main` once, no force), then check live.

## Acceptance criteria (p-qa)

- [ ] No Replay button anywhere on Watch, and tapping the photo doesn't replay speech.
- [ ] The voiceover still plays automatically, then the animal sound, and the first-tap unlock still works on a fresh visit.
- [ ] At **844×390** and **800×360** (landscape phones), photos are fully visible and centered with the blurred sides. The bottom app nav is hidden, controls are one slim row that auto-hides after ~3s, and labels are compact in the bottom-left without covering most of the photo.
- [ ] Rotating 390×844 → 844×390 → 390×844 mid-page keeps the same subject and doesn't break snapping or timing.
- [ ] Portrait (390×844, 360×800) and desktop (1440×900) look the same as the current live version apart from the removed Replay button.
- [ ] Reloading `https://recursivetrail.com/travel-app/watch` (and `/places`, `/log`) opens the right page, not GitHub's 404.
- [ ] Deployed once and verified live.

## Handoff

Give this file to **p-pm**. Drive Dev → QA to PASS, then one push and a live check.
