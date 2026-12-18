# Reels: multi-image fade slideshow (replace YouTube) — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | PASS |
| Owner | p-ceo |
| Parent | `docs/specs/2026-12-18-travel-app-requirements.md` |
| Live | https://recursivetrail.com/travel-app/ |
| Why | YouTube embeds often unavailable / wrong / blocked autoplay; hard to curate. Images + fade reads as “video” for toddlers and is reliable offline-ish on cellular. |

## Problem

Baby reels Slide B (YouTube) fails too often: unavailable videos, mismatched content, autoplay blocked. Parent wants a reliable car experience.

## Goals

1. **Remove YouTube** from the Watch/reels experience entirely.
2. For each catalog item, show **multiple still images** of that animal/bird/fruit, **one after another**, with **fade** transitions so it feels like a soft video.
3. **Each image page lasts 10 seconds**, then fades to the next.
4. Keep vertical reel UX: manual swipe + auto-advance + endless loop + EN/HI speech + filters.
5. Keep catalog **≥100** items; improve image quality/reliability (Wikimedia or stable URLs; letter fallback OK).

## Non-goals

- Re-introducing YouTube, Vimeo, or any embedded video player.
- Real generated video / WebM clips.
- Changing Places form/Sheet behavior.
- Perfect photo-real consistency across every species.

## CEO locks

| Topic | Lock |
| --- | --- |
| Media model | **Images only** — drop `youtubeId` / `youtubeTitle` from runtime UX (may leave fields unused or delete from JSON) |
| Images per item | **≥3** distinct images when findable; hard minimum **2**; if only 1 exists, still show it (hold 10s, then advance item) |
| Timing | **10s per image** (exact); fade crossfade ~600–900ms |
| Feed shape | **Flat vertical pages**: each image is its own full-viewport reel page (item A img1 → A img2 → A img3 → B img1 …). Auto after 10s; swipe changes page. Endless loop over flattened list |
| Labels / speech | On **first image of an item** (or every image — prefer **once per item** when entering that item’s first page): show big EN + HI; speak EN then HI once; tap-to-replay still works on any page of that item |
| Filters | Unchanged (All / Animals / Birds / Fruits) |
| Autoplay | No user gesture required for image fades (unlike video) |
| Deploy | Ship to same GitHub Pages / https://recursivetrail.com/travel-app/ |

## Users & flows

1. Open **Watch**.
2. Full-bleed image of creature; name labels; soft fade to another photo of the **same** creature after 10s.
3. After that creature’s images, next creature continues seamlessly (or via swipe).
4. Swipe up/down anytime; pause auto while finger is down; resume after release.

## Functional requirements

- FR-1: Remove `VideoSlide` / YouTube iframe / nocookie embeds from Watch UI.
- FR-2: Catalog schema: `images: string[]` (preferred). Migrate from single `imageUrl` → array (keep `imageUrl` as fallback = `[imageUrl]` during migrate).
- FR-3: Flatten feed to one snap page per image; `key` stable (`${id}-${index}`).
- FR-4: Auto-advance every **10_000 ms** per page; crossfade between pages (CSS opacity or dual-layer). Snap scroll may still jump; visual fade on enter is required.
- FR-5: Prefetch next 1–2 images; don’t load entire catalog at once.
- FR-6: Broken image → letter/emoji fallback (existing pattern OK); still advance on timer.
- FR-7: Update README / parent requirements note: YouTube is retired for reels.
- FR-8: Prefer `agy` for mechanical catalog JSON expansion if helpful.

## Acceptance criteria (p-qa)

- [ ] No YouTube iframe or youtube-nocookie URLs in the Watch experience.
- [ ] ≥100 catalog items remain.
- [ ] Majority of items have ≥2 images; target ≥3 for most animals/birds.
- [ ] Each page auto-advances at **~10s**; fade transition visible between images.
- [ ] Manual vertical swipe still works; feed loops.
- [ ] EN + HI labels visible; speech still plays (browser permitting) when a new item starts.
- [ ] Category filters still work.
- [ ] Deployed to https://recursivetrail.com/travel-app/ (or Pages URL) after PASS.
- [ ] Mobile viewport usable in car (no horizontal overflow).

## Test plan sketch

1. Watch → All: confirm no video chrome; images fade on a ~10s clock.
2. Filter Birds / Fruits; confirm counts and fades.
3. Swipe mid-timer; confirm new page + timer resets.
4. Spot-check 10 animals: images match the name (not wrong species).
5. Network throttle: fallbacks don’t freeze the timer.
6. Lighthouse/manual: no YouTube requests in Network tab on Watch.

## Handoff

Invoke **p-pm** with this path. Drive Dev → QA to **PASS** and redeploy. On PASS, p-helper maintenance note update (reels = image slideshow).

### Parent doc supersession

For Baby reels media, this doc **supersedes** parent FR-R6 / Slide B YouTube / “2 slides = image then video”. Places + shell + PWA locks unchanged.
