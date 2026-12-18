# Reels: multi-angle subject pages, fully visible images, image audit — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | PASS (local preview, 2026-12-18). Committed locally, not pushed; ships with the combined deploy. |
| Owner | p-ceo |
| Parent | `docs/specs/2026-12-18-reels-image-slideshow-requirements.md` (its "flat pages" model is superseded here) |
| Live | https://recursivetrail.com/travel-app/ |

## Problem

User feedback on the live app (2026-12-18):

1. Each photo was its own 10-second page, so the baby saw one static picture for 10 seconds. She should see the same animal from different angles.
2. Many photos don't fit the screen. Photos must be **fully visible**, not cropped.
3. Every catalog image needs a review.

## Goals

1. One swipe page per subject (animal, bird or fruit), 10 seconds, cycling several photos of that subject with fades.
2. Every photo is **fully visible** on a phone. Prefer portrait (9:16) photos.
3. Audit all images and replace broken, wrong or low-quality ones.

## CEO locks (latest user feedback 07:10 wins over earlier locks)

| Topic | Lock |
| --- | --- |
| Page model | **One swipe page = one subject**, **10 seconds** total. Auto-advance after 10s to the next subject. Swipe moves to the next or previous subject. Endless loop. Filters unchanged. |
| Photos per page | **Target 5** distinct photos per subject. **Minimum 3.** Go to 5 where good photos are easy to find; don't use poor or wrong photos just to reach 5. Time per photo = 10s ÷ photo count (5 photos ≈ 2s each). |
| Angles | Vary the shots: face close-up, full body, in motion, in habitat, with young. Fruits: whole, cut, on the tree, a bunch. No duplicate or near-duplicate files (the same file at another size). |
| Fit mode | **`object-fit: contain`**: the whole photo is always visible. **Never crop the subject** and never stretch. Landscape or desktop-sized photos show at full width, with empty space above and below. The user accepted that. |
| Empty space | Fill the space behind a contained photo with a **blurred, darkened copy of the same photo** (`object-fit: cover`, blur ~24px, brightness ~0.5), the usual reels look. If that hurts performance on a mid-range phone, fall back to the plain `--reel-bg` color. |
| Orientation | **Prefer portrait 9:16 or close (width/height ≤ ~0.8)** when choosing or replacing photos. Square is fine. Landscape is allowed when it's the best shot of that subject. |
| Motion | Crossfade of about 600ms between photos. The foreground photo may use a gentle scale-in **from 0.94 to 1.0**, which never crops. The blurred backdrop may slowly zoom and pan. Never zoom the foreground above 1.0. |
| Layout | Watch page is full-bleed `100vw × 100dvh`, not limited by the app shell's 480px max-width. The image layers are `position: absolute; inset: 0`. On desktop the contained photo is centered, with backdrop space on the sides. |
| Labels / nav | Name labels and nav sit on top with a gradient scrim and do not shrink the image area. Keep labels near the bottom so they rarely cover the subject of a portrait photo. |
| Speech | EN then HI, once when a subject page starts. Tap to replay. |
| Quality | Source image ≥ 800px on the long edge where possible (Wikimedia `?width=1080` or higher for portrait). No diagrams, maps, text-heavy images, specimens, skeletons or taxidermy. |

## Functional requirements

- FR-1: Rework `WatchPage.tsx` so each subject page holds a photo carousel: a timer cycles the photos, each crossfades in, and after 10s the feed goes to the next subject. A manual swipe resets the timer.
- FR-2: Image layering per photo: a blurred cover backdrop and a contained, fully visible foreground. The letter fallback also fills the page, and the timer keeps running if a photo fails to load.
- FR-3: Preload the next subject's first photo and the next photo in the current subject. Don't mount every subject's images at once.
- FR-4: Catalog `src/data/catalog.json`: `images[]` with 3–5 entries (target 5). Optional per-image metadata (`w`, `h`) if it's cheap to get, so portrait photos can be preferred.
- FR-5: Audit script `scripts/audit-images.mjs` checks each URL for status, content type, dimensions and orientation, and duplicates within a subject. It writes `docs/qa/image-audit.md` with per-subject counts and the share of portrait photos.
- FR-6: Visual spot-check: a contact sheet of every subject's first photo plus a sample of the others. Fix wrong-subject photos.

## Acceptance criteria (p-qa)

- [x] One swipe page per subject. Within its 10 seconds, the page shows 3–5 different photos of the same subject with visible crossfades. No photo stays on screen longer than about 3.5 seconds.
- [x] At 390×844 and 360×800, every sampled photo is **fully visible**: no part of the subject is cropped, and nothing is stretched or distorted.
- [x] Landscape photos show with backdrop space above and below. Portrait photos fill most of the screen.
- [x] On a desktop viewport (1440×900), photos are centered and fully visible.
- [x] Labels and nav are readable and don't push the image area.
- [x] Every subject has ≥ 3 distinct photos. The audit reports how many have 5. Target: most subjects have 5.
- [x] `docs/qa/image-audit.md` shows every URL loads (200 + image content type) and lists dimensions. There are no duplicates within a subject.
- [x] Spot-check screenshots show different photos within one subject. Known wrong-subject photos are fixed.
- [x] Swipe, auto-advance, loop, filters and speech still work.
- [ ] Redeployed to https://recursivetrail.com/travel-app/ and verified live. **Deferred by CEO lock (07:13): no push.** Verified on local `npm run build` + `npm run preview` (`/travel-app/` base). The sounds PM does the single combined push and live check.

## Handoff

Give this file to **p-pm**. Drive Dev → QA to PASS and redeploy. Use `agy` for the mechanical URL gathering and swaps where it helps.

### p-qa report

- Build under test: local `npm run build` + `npm run preview` at `http://localhost:4173/travel-app/watch` (system Chrome via Playwright).
- Requirements: this file.
- Acceptance criteria: 9 passed / 10 total. The live redeploy is deferred by the CEO no-push lock.
- Automated:
  - Watch QA script: 38/38 checks at 390×844, 360×800 and 1440×900.
    - The root is the full viewport, with 105 pages (one per subject).
    - Lion cycles photos 0→1→2→3→4, each shown 1.8–2.1s.
    - The foreground is `object-fit: contain` at scale ≤ 1.0. The drawn image box stays inside the viewport and keeps its aspect ratio.
    - The backdrop is `cover` with `blur(24px) brightness(0.5)`. Labels are visible.
    - The feed auto-advances after 10s (lion → tiger). EN + HI speech plays once per subject.
    - Swiping forward and back works, and the Birds filter shows 40 pages starting at eagle.
    - The loop goes from myna (last bird) back to eagle.
    - A landscape photo draws at 390×260 with backdrop bands.
  - Fallback: with `upload.wikimedia.org` blocked, the letter fallback fills 390×844 and the page still advances lion → tiger at 10s.
  - `node scripts/audit-images.mjs`: 517 URLs, 517 OK (HTTP 200, `image/jpeg`, short edge ≥ 400px), 0 failures, 0 duplicates within a subject. Subjects with 5/4/3 photos: 100/2/3. Portrait (w/h ≤ 0.8): 191 (36.9%).
  - `npm run build` passes. `npm run lint` shows no new warnings in the touched files.
- Manual / smoke:
  - Every photo of every subject was reviewed on contact sheets (`docs/qa/image-audit/contact-*.jpg`). About 170 bad picks were excluded over four review rounds (maps, organ specimens, eggs, pelts, paintings and plates, X-rays, collages, food, trees without fruit, tiny subjects, a predator-with-prey shot).
  - Screenshots in `docs/qa/image-audit/watch-*.jpg` show the second and third lion photos within one page, plus 360×800, desktop, Birds and the fallback.
- Regressions found: none.
- Notes:
  - On a cold cache the first photo takes a moment to load, and the page shows the reel background until then.
  - `commons.wikimedia.org` is blocked on this network, so URLs now point at `upload.wikimedia.org`, which loads.
  - Bulk scripted fetches from `upload.wikimedia.org` get HTTP 429 unless paced. The audit uses one request at a time.
- p-pm gate needed?: yes
- Verdict: PASS
- Next: ship with the combined push.

### p-pm completion gate

- Slice: one page per subject with a contained photo carousel, blurred backdrop, and a catalog of 3–5 vetted photos per subject.
- Surfaces touched:
  - `src/pages/WatchPage.tsx`, `src/data/types.ts` and `src/data/catalog.json`.
  - `scripts/source-catalog-images.mjs`, `scripts/catalog-image-overrides.json` and `scripts/audit-images.mjs`.
  - `docs/qa/image-audit.md`, `docs/qa/image-audit/` and `docs/qa/image-sourcing.json`.
  - `README.md`.
- Acceptance: [x] all AC checked by p-qa with evidence, except the live redeploy (deferred by CEO lock).
- Usability smoke: [x] pass.
- Maintenance notes (p-helper): [x] README Catalog section, plus a personal-os note if available.
- Repo docs updated if required by project: [x] README.
- Gaps:
  - Live verification is pending the combined push.
  - Portrait share is 37%. Picks prefer portrait only among files used by 2 or more language editions, and quality and subject accuracy won over orientation.
- Verdict: PASS

