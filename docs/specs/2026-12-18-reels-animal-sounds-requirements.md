# Reels: real animal sounds after the voiceover — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | PASS (local preview, 2026-12-18). Ships in the combined push with the image-fit slice. |
| Owner | p-ceo |
| Parent | `docs/specs/2026-12-18-reels-image-fit-requirements.md` (one page per subject, 10s) |
| Live | https://recursivetrail.com/travel-app/ |

## Problem

The EN + HI voiceover finishes about 2 seconds into each 10-second subject page, and the remaining 8 seconds are silent. Hearing the real animal (a lion's roar, a peacock's call) would keep the baby engaged.

## Goals

1. After the voiceover, play the subject's **real recorded sound**, looping until the page ends.
2. Source the clips from openly licensed recordings and **bundle them in the repo**, so they play reliably on the road.
3. Keep audio safe and pleasant for a baby in a car.

## Non-goals

- Synthesized or AI-generated animal sounds.
- Background music.
- Hotlinking audio from third-party sites at runtime.
- Sounds for fruits (see locks).

## CEO locks

| Topic | Lock |
| --- | --- |
| Sequence per subject page | Voiceover EN then HI → about 300ms gap → the animal sound starts and **loops** until the page leaves. On page change, fade it out over ~300ms and start the next page's sequence. |
| Fruits | No animal sound. Instead, **repeat the EN + HI name once** at about 6 seconds into the page. |
| Missing sound | If a subject has no good recording, fall back to the fruit behavior (repeat the name). Never play a wrong animal's sound. |
| Sources (in order) | 1) **Wikimedia Commons** audio (CC0, CC-BY or CC-BY-SA; many bird calls there are xeno-canto mirrors). 2) Other CC0 / public-domain sources reachable without an API key (for example US government sites such as NPS or USFWS). Do **not** use Macaulay Library, YouTube rips, or anything with no clear license. Non-commercial (NC) licenses are acceptable: this is a personal, non-commercial app. Record the license either way. |
| Clip format | Trim to the best **2–5 second** section, normalize loudness to about −16 LUFS, apply a 50ms fade in and out so the loop doesn't click, mono, **mp3 at 96 kbps**. Commit to `public/sounds/<id>.mp3`. Keep the total under ~8 MB. |
| Volume | The animal sound plays at about **60%** of the voiceover's loudness. No sudden loud peaks: limit peaks so roars and trumpets aren't startling. |
| Mute | Add a visible **sound on/off** toggle on Watch, remembered in `localStorage`. It mutes both the voiceover and the animal sounds. |
| Autoplay | Mobile browsers need one tap before audio can play. Reuse the existing "Tap to hear" tap to unlock audio for the rest of the session. |
| Attribution | `src/data/sounds.json` holds `{ id, file, source, author, license, url }` for each clip. Add a small "Sound credits" list (for example on a Credits page, or at the bottom of the README) so CC-BY terms are met. |
| Code boundaries | Put the audio logic in a separate hook (for example `src/lib/useSubjectAudio.ts`) and keep the wiring into `WatchPage.tsx` minimal. Another PM is reworking `WatchPage.tsx` for images right now, so pull the latest `main` before wiring. |

## Functional requirements

- FR-1: A sourcing script (`scripts/fetch-sounds.mjs` or similar) searches Commons, downloads the candidates, and writes a review list. Trimming and encoding are done with `ffmpeg`, which is available locally.
- FR-2: Listen-check or spectrogram-check every chosen clip, so it is the right animal and not just noise, speech or music. Reject clips with human voices over the sound.
- FR-3: The audio hook sequences speech → gap → looping sound and is cancelled cleanly on page change. Only one audio source plays at a time.
- FR-4: The toggle state survives reloads, and muting stops audio instantly.
- FR-5: Load only the current page's clip and preload the next page's. Don't load every clip up front.

## Acceptance criteria (p-qa)

- [x] On an animal or bird page, the voiceover plays, then the real sound loops until the page changes, with no click at the loop point.
- [x] Swiping mid-sound stops it within about 300ms, and the next page's sequence starts. There is never overlapping audio.
- [x] On fruit pages (and subjects without a clip), the name repeats once at about 6 seconds and no animal sound plays.
- [x] The sound toggle works and persists across a reload.
- [ ] Works on iPhone Safari after the first tap, and on Android Chrome. **Not verified on devices** (none available to the agent). The iOS path is built for it: Web Audio gain instead of `audio.volume`, `navigator.audioSession.type = 'playback'`, and unlock on the first tap. Checked in desktop Chrome with mobile emulation.
- [x] A coverage report lists how many animals and birds have sounds (target ≥ 80% of animals and birds), with source and license for every clip.
- [x] A spot-check of 15 clips confirms each matches its subject. There are no human voices and no harsh peaks.
- [x] `public/sounds` totals under ~8 MB.
- [x] Sound credits are visible.
- [ ] Redeployed and verified live. Done in the single combined push; the live result is in the p-pm deploy report.

## Test plan sketch

1. Open Watch, tap once, and let 3 subjects auto-advance. Listen for voiceover → sound → clean handoff.
2. Swipe quickly through 10 subjects and confirm there's never stacked audio.
3. Open a fruit page and confirm the name repeats.
4. Toggle mute, reload, and confirm it is still muted.
5. In the Network tab, confirm only the current and next clips load.

## Handoff

Give this file to **p-pm**. Drive Dev → QA to PASS and redeploy. Use `agy` for the mechanical download and trim batches.

### p-qa report

- Build under test: local `npm run build` + `npm run preview` at `http://localhost:4173/travel-app/watch`, integrated with the image-fit slice (system Chrome via Playwright, 390×844 mobile emulation).
- Requirements: this file.
- Acceptance criteria: 8 passed / 10 total. Device checks (iPhone, Android) are not possible here, and the live check happens at the combined push.
- Automated sound QA: 25/25 checks (`docs/qa/sound-qa/qa-results.json`).
  - Before any tap, the page shows "Tap to hear". After the tap, Lion → शेर plays, then the lion clip loops (`loop=true`) 304ms after the Hindi ends, ramping to 0.6 gain over 50ms. One loop start in 8s, so no restart churn.
  - Swipe to tiger: the lion loop ramps to 0 over 0.30s and stops at 0.32s, well before the tiger loop starts. The tiger voiceover plays.
  - Network: only `lion.mp3` + `tiger.mp3` on load, then `elephant.mp3` after the swipe (current + next).
  - Fruits: no loop. "Apple" repeats once at about 5.7s.
  - Mute: speech is cancelled and the sound ramps out in 30ms. `off` survives a reload and nothing plays while muted. Credits list all 68 clips with author and license.
- Regression: the image-fit QA script reran on the integrated build at 38/38 (fit, cycling, auto-advance, swipe, filters, loop, speech at 390×844, 360×800 and 1440×900).
- Clips: 68 in `public/sounds`, 3.03 MB, −16.0 to −17.9 LUFS, peaks ≤ −2.8 dBFS, 50ms fades at both ends, so the loop point has no click. AST AudioSet tags on all 68 show no speech above 0.15 (`docs/qa/sound-verification.md`). Spectrograms of 15 clips are in `docs/qa/sound-spotcheck.png`.
- Coverage: animals 30/45, birds 38/40, combined 68/85 = 80% (`docs/qa/sound-coverage.md`).
- Regressions found: at 360px the first sound button made the filter chips wrap further, so the photo dots overlapped the Fruits chip. Fixed by making the toggle a speaker icon stacked under Pause (`docs/qa/sound-qa/watch-360x800-sound-toggle.png`).
- Verdict: PASS (device checks deferred).

### p-pm completion gate

- Slice: real animal and bird sounds after the voiceover, a persisted sound toggle, and a credits page.
- Surfaces touched: `src/lib/useSubjectAudio.ts`, `src/lib/speech.ts`, `src/pages/WatchPage.tsx` (hook + toggle only), `src/pages/CreditsPage.tsx`, `src/App.tsx`, `src/pages/HomePage.tsx`, `src/data/sounds.json`, `public/sounds/`, `scripts/*sounds*`, `scripts/sound-picks.json`, `docs/qa/sound-*`, `README.md`.
- Acceptance: [x] by p-qa with evidence, except devices and live (above).
- Usability smoke: [x] pass.
- Maintenance notes (p-helper): [x] README "Sounds" section and the pipeline header in `scripts/propose-sounds.mjs`.
- Gaps:
  - 17 subjects have no clip and fall back to the name repeat: koala, kangaroo, rabbit, hedgehog, hippo, rhino, buffalo, mouse, hamster, otter, shark, turtle, lizard, chameleon, leopard, albatross and ostrich.
  - Crocodile uses an American alligator bellow.
- Verdict: PASS
