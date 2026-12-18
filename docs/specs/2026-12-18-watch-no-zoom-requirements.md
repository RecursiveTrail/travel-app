# Watch: lock pinch-zoom and double-tap zoom on mobile — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm (small slice) |
| Owner | p-ceo |
| Priority | P1. A toddler's pinches and double-taps zoom the Watch page and break the full-screen reel. |

## CEO locks

- **Scope: the Watch route only.** Log, Places and Credits keep normal zoom (accessibility).
- **iOS Safari** ignores `user-scalable=no` / `maximum-scale` in the viewport meta. Use all of these while Watch is mounted:
  - On mount, set the viewport meta to `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover`. On unmount, restore the original content exactly.
  - Add non-passive `gesturestart`, `gesturechange` and `gestureend` listeners on `document` that call `preventDefault()` (iOS pinch). Also call `preventDefault` on a `touchmove` with `touches.length > 1`.
  - Prevent double-tap zoom without breaking taps on the chips, Pause, sound and "Tap to hear". Rely on `touch-action: none` on the Watch area (the swipe pager already sets it) plus `touch-action: manipulation` on Watch buttons. If iOS still zooms on double-tap, ignore a second `touchend` within 300ms on non-interactive areas.
  - Block `ctrl+wheel` on desktop while on Watch.
- Don't break the swipe pager in `src/pages/WatchPage.tsx`, the wake lock, or tap handling. Put this in a small hook, `src/lib/useNoZoom.ts`, called from WatchPage.

## Acceptance criteria (p-qa)

- [ ] On Watch with iPhone 13 and Pixel 7 emulation, a two-finger pinch (CDP touch events) leaves `visualViewport.scale === 1`, and so does a double-tap on the photo.
- [ ] The viewport meta has `user-scalable=no` on Watch and is restored on Log/Places after navigating away; pinch still works there (Chromium `visualViewport.scale > 1`).
- [ ] Swipe up/down paging, taps on the chips, Pause, sound and "Tap to hear", and landscape all still work. Re-run the key checks from `docs/qa/swipe/`.
- [ ] No console errors. Deployed once and verified live.

## Handoff

**p-pm** → **p-dev** → **p-qa**. The Reels content PM shares the working tree: commit only your own files, `git pull --rebase` before pushing, and never force-push.
