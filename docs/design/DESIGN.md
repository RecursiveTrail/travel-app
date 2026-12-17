# TrailTots — DESIGN.md (CEO baseline; refine via Google Stitch)

> Source of truth for implementation if Stitch export is incomplete. Update this file when Stitch/`DESIGN.md` export is pasted.

## Product feel

Road-trip daylight for Places; soft playful full-bleed for Baby Reels. One brand across both.

## Brand

- **Name:** TrailTots
- **Voice:** warm, simple, short labels (Log / Places / Watch)

## Color

```css
:root {
  --bg: #f3f7f4;
  --bg-deep: #dce8e0;
  --surface: #ffffff;
  --ink: #1a2e24;
  --ink-muted: #4a6356;
  --accent: #2f6f4e;      /* forest — primary CTA */
  --accent-2: #e8a317;    /* sun — highlights / reels energy */
  --danger: #b33a3a;
  --reel-bg: #0f1f18;     /* reels chrome only */
  --reel-fg: #f7fff9;
}
```

Avoid: purple/indigo AI gradients, cream+#C45# terracotta cliché, glow stacks, dark-mode as default for Places.

## Type

- Display: **"Fraunces"** (or Stitch-chosen distinctive serif) for brand + reel names
- Body/UI: **"Nunito"** (rounded, toddler-friendly)
- Reel name size: clamp(2.5rem, 10vw, 4rem); Hindi slightly smaller under EN

## Layout

- Mobile-first; max content width 480px centered on desktop
- Home = one composition: brand hero, one line, three big actions (Log / Places / Watch) — no dashboard clutter
- Reels = edge-to-edge; no cards in the hero/reel stage
- Places form: single column, large inputs, sticky submit

## Motion

1. Home action buttons: soft press scale
2. Reels: snap scroll + crossfade labels on slide enter
3. Form success: brief check + confetti-free calm pulse

## Components

- Primary button: filled `--accent`, radius 16px, min-height 52px
- Chips (category): subtle surface, selected = accent outline — not pill-cluster spam
- List rows: divider lines, not heavy cards
