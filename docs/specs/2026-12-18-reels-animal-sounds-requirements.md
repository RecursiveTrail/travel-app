# Reels: real animal sounds after the voiceover — Requirements

| Field | Value |
| --- | --- |
| Date | 2026-12-18 |
| Status | Ready for p-pm |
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

- [ ] On an animal or bird page, the voiceover plays, then the real sound loops until the page changes, with no click at the loop point.
- [ ] Swiping mid-sound stops it within about 300ms, and the next page's sequence starts. There is never overlapping audio.
- [ ] On fruit pages (and subjects without a clip), the name repeats once at about 6 seconds and no animal sound plays.
- [ ] The sound toggle works and persists across a reload.
- [ ] Works on iPhone Safari after the first tap, and on Android Chrome.
- [ ] A coverage report lists how many animals and birds have sounds (target ≥ 80% of animals and birds), with source and license for every clip.
- [ ] A spot-check of 15 clips confirms each matches its subject. There are no human voices and no harsh peaks.
- [ ] `public/sounds` totals under ~8 MB.
- [ ] Sound credits are visible.
- [ ] Redeployed and verified live.

## Test plan sketch

1. Open Watch, tap once, and let 3 subjects auto-advance. Listen for voiceover → sound → clean handoff.
2. Swipe quickly through 10 subjects and confirm there's never stacked audio.
3. Open a fruit page and confirm the name repeats.
4. Toggle mute, reload, and confirm it is still muted.
5. In the Network tab, confirm only the current and next clips load.

## Handoff

Give this file to **p-pm**. Drive Dev → QA to PASS and redeploy. Use `agy` for the mechanical download and trim batches.
