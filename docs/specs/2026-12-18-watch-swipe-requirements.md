# Watch: reliable swipe up / down on mobile web — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Shipped (p-qa PASS, docs/qa/swipe) |
| Owner | p-ceo |
| Priority | P0 (core Watch interaction; the user reports swipe doesn't navigate on a mobile browser) |

## Problem

On mobile web, swiping up/down on Watch should move to the next/previous subject, like Reels/TikTok. Today navigation relies on native CSS scroll-snap (`.reel-scroller`, `onScroll` index sync, a `scrollLock` during `goTo`, and a 1.8s `holding` flag on touch). On phones it doesn't reliably move back and forth: snap fights the auto-advance `scrollTo`, overlays may swallow touches, and you can't go back from the first slide.

## CEO locks

- **Reproduce first.** In Playwright with mobile emulation (iPhone 13 + Pixel 7, `hasTouch`), perform real touch swipes (CDP `Input.dispatchTouchEvent` sequences) on Watch and record what happens today. Name the root cause in the PM report.
- **Explicit gesture, deterministic paging.** Handle vertical swipes with pointer/touch events on the Watch root:
  - Swipe up (finger moves up ≥ 40px or a fast flick) → `goTo(active + 1)`. Swipe down → `goTo(active - 1)`.
  - It wraps both ways: swiping down on the first slide goes to the last one. The endless loop stays.
  - The slide follows the finger during the drag (a transform offset) and animates about 250–300ms to snap. A short drag springs back.
  - Prevent page/pull-to-refresh scrolling on Watch: `touch-action: none` on the reel area and `overscroll-behavior: none`.
  - Taps (movement under 10px) still work: chips, Pause, sound, "Tap to hear", and wake chrome in landscape.
- Drop native scroll-snap if it conflicts. Paging by `transform: translateY(-active * 100%)` with only nearby slides mounted, as now, is acceptable and preferred.
- A manual swipe resets the 10s auto-advance timer, so the new subject gets its full 10s. Audio follows the active subject as now: the EN/HI voiceover, then the animal sound.
- Desktop: the mouse wheel / trackpad (debounced, one page per gesture) and the ArrowUp/ArrowDown keys page too.
- Keep everything else unchanged: landscape layout, no Replay, the photo crossfade, the filters, and wake lock (another PM is adding `useWakeLock` to `WatchPage.tsx` right now, so rebase carefully and keep their hook call).

## Acceptance criteria (p-qa)

- [ ] Before/after evidence of the touch-swipe repro, with the root cause stated.
- [ ] On emulated iPhone and Pixel, portrait and landscape, swipe up → next subject and swipe down → previous, 10 times in a row, with no skipped or stuck pages.
- [ ] Swipe down on the first subject → the last subject. Swipe up on the last → the first.
- [ ] A short drag springs back; taps on the chips, Pause, sound and "Tap to hear" still work.
- [ ] Swiping doesn't trigger pull-to-refresh or browser page scroll.
- [ ] After a manual swipe, auto-advance fires about 10s later, not sooner.
- [ ] The wheel and arrow keys page one step on desktop.
- [ ] No visual regression (screenshots at 390×844 and 844×390). Deployed and verified live.

## Handoff

**p-pm** → **p-dev** → **p-qa**. The working tree is shared with the Wake lock, Places v2 and Reels content PMs. Commit only your own files, `git pull --rebase` before pushing, and never force-push.
