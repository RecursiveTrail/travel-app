# Watch: keep screen awake while slides run — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm |
| Owner | p-ceo |
| Priority | P1 (daily friction: the phone dims and locks while the baby watches) |

## Problem

On Watch, the auto-advancing slides run hands-free, but the phone's screen dims and locks after its timeout.

## CEO locks

- Use the Screen Wake Lock API (`navigator.wakeLock.request('screen')`) in a small hook, `src/lib/useWakeLock.ts`, used by `WatchPage`.
- Hold the lock only while Watch is mounted **and** slides are playing, not paused. Release it on Pause, when leaving Watch, and on unmount.
- Browsers release the lock automatically when the tab is hidden. When `visibilitychange` makes the page visible again and slides are still playing, request it again.
- If the API is missing (older iOS before 16.4, some in-app browsers): add a tiny fallback, a muted, `playsinline`, looping, 1×1 transparent video that plays only while playing. If that's too fragile, just no-op without errors. The PM decides with evidence; keep it small, with no new dependency.
- No UI change, and no permission prompt (none exists for the wake lock).

## Acceptance criteria (p-qa)

- [ ] While Watch plays, `navigator.wakeLock` holds a `screen` sentinel (verify with an instrumented test or a console check in Chromium).
- [ ] Pause releases it; Play re-acquires it; leaving Watch releases it.
- [ ] Hiding the tab and showing it again while playing re-acquires it.
- [ ] Where the API is unavailable, there are no console errors and Watch works unchanged.
- [ ] No visual change in portrait or landscape (screenshot compare).
- [ ] Deployed and verified live.

## Handoff

**p-pm** → **p-dev** → **p-qa**. Coordinate with other PMs in the same working tree: commit only your own files and rebase before you push.
