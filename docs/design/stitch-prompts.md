# Google Stitch prompt pack — TrailTots

Use at https://stitch.withgoogle.com (or stitch.google.com). Mobile frame 390×844. Apply `docs/design/DESIGN.md` tokens.

## Prompt 1 — Home

> Mobile web app home for “TrailTots”: warm daylight mint-green background (#f3f7f4), forest green accent (#2f6f4e), sun yellow highlight (#e8a317). Big brand wordmark “TrailTots” as the hero. One short line: “Road notes for you. Reels for the little one.” Three large stacked buttons: Log a place, Places, Watch. No cards, no stats, no purple gradients. Fraunces + Nunito feel. Soft natural light, travel-with-toddler mood.

## Prompt 2 — Log place form

> Same brand. Single-column form: Place name, Google Maps link, Category dropdown, Visit status, Kid-friendly, Rating 1–5, Notes, Trip day, Submitted by. Large inputs, sticky green Submit. Clean white surface on mint background. No Google Forms chrome.

## Prompt 3 — Places list

> Same brand. Newest-first list of trip stops: name, category chip, status, notes snippet, “Open in Maps” text button. Light dividers, not heavy cards. Refresh control top-right.

## Prompt 4 — Reel slide A (image)

> Full-bleed dark green (#0f1f18) TikTok-style frame. Center: large animal photo. Huge English name + Hindi name below. Subtle speaker affordance. No stickers, no floating badges. Toddler-friendly, calm.

## Prompt 5 — Reel slide B (video)

> Same reel chrome. Center YouTube player area with big play. Caption “Short video” in soft type. Vertical snap layout.

## After generation

1. Export or copy design rules into `docs/design/DESIGN.md`.
2. Screenshot key screens into `docs/design/stitch-refs/` (optional).
3. Implement in Vite/React to match; do not require pasting Stitch HTML verbatim.
