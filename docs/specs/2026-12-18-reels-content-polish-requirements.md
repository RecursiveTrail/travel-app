# Reels content + polish (P2 slate) — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Done (p-qa PASS, see report below) |
| Owner | p-ceo |
| Priority | P2 (the user said "get these done") |
| Related | `2026-12-18-reels-animal-sounds-requirements.md`, `2026-12-18-reels-image-fit-requirements.md`, `docs/design/DESIGN.md`, `docs/design/stitch-prompts.md` |

## Scope (three slices; one PM, serial, one deploy at the end)

1. **Missing animal sounds.** 17 of the 85 animals and birds have no clip (see `src/data/sounds.json` against the catalog). Find openly licensed clips (Wikimedia `upload.wikimedia.org` one request at a time with a User-Agent, freesound previews only if the license allows, other CC0/CC-BY sources). Convert with `/opt/homebrew/bin/ffmpeg` to mp3, mono, ≤ 6s, loudness-normalized like the existing clips. Add credits. If a real clip can't be found for an animal, keep the name-repeat fallback and list it. Target: ≥ 12 of the 17.
2. **More portrait photos.** Raise the share of tall (portrait, about 9:16 to 3:4) photos from about 37%. Keep 5 photos per subject (min 3). Replace landscape images with good portrait ones where they exist. Don't drop subjects. Run `scripts/audit-images.mjs` before and after, and report the percentage. Every URL must load (HTTP 200), with no blurry or wrong-subject images (spot-check with screenshots).
3. **Stitch polish.** Apply the tokens in `docs/design/DESIGN.md` (forest `#2f6f4e`, sun `#e8a317`, reel-bg `#0f1f18`, Fraunces + Nunito) consistently across Log, Places and nav where they drifted. These are small visual fixes only, with no layout rewrite and no Watch behavior change.

## Non-goals

Video, new subjects, offline mode, and changes to Places save logic (another PM owns that).

## Acceptance criteria (p-qa)

- [x] ≥ 12 of the 17 missing animals now play a real sound after the voiceover. Credits are updated and every new mp3 is ≤ 6s and plays.
- [x] The portrait photo share has gone up (before and after numbers from the audit). All catalog URLs return 200, and every subject has ≥ 3 photos.
- [x] Design tokens are applied; before and after screenshots of Log, Places and Watch at 390×844 look intentional, with no regressions.
- [x] `npm run build` passes, and it's deployed once and verified live.

## Handoff

**p-pm** → **p-dev** → **p-qa**. Commit only your own files and rebase before you push. Other PMs (Places v2, Wake lock) share the working tree.

## p-qa report

### Slice 1: sounds (12 of 17 added)

| id | source | license | clip |
| --- | --- | --- | --- |
| koala | Commons video audio: PLOS ONE koala bellow (Charlton et al.) | CC BY 2.5 | 4s |
| albatross | Commons video audio: USFWS Laysan albatross courtship, Midway | Public domain | 4s |
| hippo | Freesound 253082, YleArkisto (Luangwa river) | CC BY 4.0 | 4s |
| rhino | Freesound 792852, geoffvt (white rhino) | CC0 | 4s |
| buffalo | Freesound 488952, jtol (Romanian water buffalo) | CC0 | 4s |
| mouse | Freesound 796878, TheKingOfGeeks360 (house mouse chatter) | CC0 | 4s |
| hedgehog | Freesound 403470, urupin (hedgehog shout) | CC BY-NC 4.0 | 4s |
| otter | Freesound 221761, Motion_S (otters squeaking) | CC BY 4.0 | 4s |
| ostrich | Freesound 867550, TheKingOfGeeks360 (male ostrich snort) | CC0 | 2.5s (padded) |
| lizard | Freesound 587213, kevp888 (Tokay gecko) | CC BY 4.0 | 4s |
| leopard | Freesound 346402, drobiumdesign (wild leopard cough, Pilanesberg) | CC BY 4.0 | 2.5s (padded) |
| rabbit | Freesound 875087, TheKingOfGeeks360 (rabbit grunt/rumble) | CC0 | 2.5s (padded) |

- Still on the name-repeat fallback: **kangaroo** (Commons videos have silent tracks, and Freesound has only a child saying "kangaroo"), **hamster** (clips are faint rustle/noise bursts), and **shark, turtle, chameleon** (silent animals).
- Evidence: `docs/qa/sound-coverage.md` (animals 40/45, birds 40/40), `docs/qa/sound-verification.md` (AudioSet tags), `docs/qa/sound-new-spectrograms.jpg`. All 12 files are 2.5–4s, about −16 LUFS with peaks ≤ −2 dBFS (mouse and buffalo are quieter at −22/−20 LUFS because the gain is capped), and each returns HTTP 200 from the dev server.
- Speech check: 11 of the 12 clips score ≤ 0.13 speech. The lizard clip scores 0.53 because the Tokay gecko's "to-kay" call is voice-like. The recording is a solo gecko (per the uploader's description), and its spectrogram shows three identical, regularly spaced calls rather than talking.
- Rejected sources: the Freesound "Leopard.wav" and "kangaroo.aif" (both human voices), zoo leopard videos (visitor speech or no leopard audible), and rabbit eating/thump clips.
- Weakest picks: rabbit (a low grunt; AudioSet tags it "Fart 0.25") and mouse (quiet chatter). Drop either by setting `file: null` in `scripts/sound-picks.json` and rebuilding.
- Credits: `/credits` now says "Wikimedia Commons and Freesound" and lists all 80 clips. Existing clips were rebuilt byte-identically.

### Slice 2: portrait photos

| | Before | After |
| --- | --- | --- |
| Portrait (w/h ≤ 0.8) | 191 / 517 (36.9%) | **343 / 520 (66.0%)** |
| URLs OK (HTTP 200, image/*, ≥ 400px) | 517 / 517 | 520 / 520 |
| Subjects with 5 / 4 / 3 photos | n/a | 102 / 1 / 2 |

- 152 new portrait photos across 77 subjects. Each came from contact sheets reviewed by eye (Commons Quality/Featured categories first). Every pick was checked for subject and quality. Wrong-subject candidates were rejected (e.g. a rhea on the emu sheet, a siskin on the canary sheet, weathervanes for rooster, art/products for fruits).
- The 60 picks from outside Quality/Featured were rechecked at 500px with an edge-sharpness score. The lowest scorers are soft only because of smooth water or sky backgrounds.
- Landscape images were replaced widest-first. If a subject's lead photo was landscape, a portrait photo became the lead. Donkey and guava were filled up to 5 photos.
- Final file lists are pinned in `scripts/catalog-image-overrides.json`, so `source-catalog-images.mjs` reproduces them.
- Subjects with no usable portrait candidates: pig, snake, whale, otter, rooster, kiwi, cherry, orange, kiwi-fruit, coconut, pomegranate.
- Evidence: `docs/qa/image-audit.md`, `docs/qa/image-audit/portrait-picks.jpg` (all 152 applied picks), `docs/qa/portrait-candidates.json`.

### Slice 3: Stitch polish (CSS/tokens only)

- `tokens.css`: added `--line`, `--accent-soft`, `--accent-ring` and `--sun-soft`.
- `index.css`: the hard-coded border color is replaced by `--line`, and active chip/nav states use the token tints. Inputs get a forest focus ring, and selects get a forest chevron with consistent padding. The ghost button is visible on light pages, and focus-visible outlines are forest on light pages and sun on reels.
- `places.css`: notice backgrounds use `--danger` and `--sun-soft`.
- No markup changes to LogPage/PlacesPage, and no Watch changes.
- Evidence (390×844): `docs/qa/reels-polish/{before,after}-{log-focus,log-ghost,places,watch,credits}.jpg`. Watch looks the same apart from the new portrait lead photos.
- Deferred: the light band behind Log's sticky Submit comes from an inline gradient in `LogPage.tsx` (Places PM's file). It needs a one-line markup change, so it was left for that owner.

### Build

`npm run build` passes, and lint is clean for all files touched here. One deploy covers all three slices (see commit).

### p-pm completion gate
- Slice: Reels content + polish (sounds, portrait photos, Stitch tokens)
- Surfaces touched: Watch (sounds + photos), /credits, Log/Places/nav CSS, catalog + sound tooling
- Acceptance: [x] all AC checked by p-qa with evidence
- Usability smoke: [x] pass. Watch, Log, Places and Credits were rendered at 390×844 with no console errors.
- Maintenance notes (p-helper): [x] N/A small. The README Sounds/Catalog sections document the new scripts.
- Repo docs updated if required by project: [x] yes (README, this spec, docs/qa reports)
- Gaps: 5 animals stay on the name-repeat fallback (listed above), plus the sticky-Submit band deferral.
- Verdict: PASS
