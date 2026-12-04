# Google for Startups — Sticker Foundry Style Guide

> **Purpose:** Complete visual design specification to transform **Sticker Foundry** from its legacy brutalist dark / acid-lime (`#c6ff00`, `Anton`, `0px` corners) theme into the official **Google for Startups** visual identity shown in the presentation deck.

---

## 1. Visual Reference Gallery

Attach or reference these generated mockups and drop-in background assets when prompting **Google AI Studio**:

| File | Role | Visual Focus |
| :--- | :--- | :--- |
| ![Style Board](./images/01-style-board.jpg) | **`images/01-style-board.jpg`** | Master dual-mode (Dark + Light) palette, typography, lockups, buttons, shutter halo, accent cards, and timeline stepper |
| ![Step 1 Welcome Dark](./images/02-screen-welcome-dark.jpg) | **`images/02-screen-welcome-dark.jpg`** | Step 1 (`WelcomeScreen`) — Obsidian dark canvas, sweeping light trails, rounded viewfinder, spectrum-ring shutter |
| ![Step 2 Generate & Select Dark](./images/03-screen-generate-select-dark.jpg) | **`images/03-screen-generate-select-dark.jpg`** | Step 2 (`LoadingScreen` / `SuccessScreen`) — Vertical prism streaks, 4×2 rounded sticker cards, Google Blue selection rings, orbital progress cards |
| ![Step 3 Print Light](./images/04-screen-print-light.jpg) | **`images/04-screen-print-light.jpg`** | Step 3 (`PrintScreen`) — Crisp Light Mode reference (`#FFFFFF` + `#FAFBFF` cards, 3px spectrum rule, color-underlined cards, spectrum queue timeline) |
| ![Light Trails Asset](./images/asset-bg-light-trails.jpg) | **`images/asset-bg-light-trails.jpg`** | **Production background asset** (zero text/UI) — copy to `public/gfs-bg-light-trails.jpg` for Hero / Step 1 dark mode |
| ![Prism Streaks Asset](./images/asset-bg-prism-streaks.jpg) | **`images/asset-bg-prism-streaks.jpg`** | **Production background asset** (zero text/UI) — copy to `public/gfs-bg-prism-streaks.jpg` for Step 2–3 dark workspace |

Original presentation slides extracted into [`./source-slides/`](./source-slides/) (`slide-01` through `slide-07`) for direct comparison.

---

## 2. Core Brand Aesthetic & Visual DNA

The presentation defines a **Dual-Mode Google Editorial System** unified by one unmistakable motif: **luminous 4-color Google Spectrum motion**.

1. **Obsidian Hero / Booth Dark Mode** *(Default for Sticker Foundry)*
   - Derived from `slide-01` through `slide-04`.
   - True void black (`#000000`) canvas with generous calm negative space on the left/center so user photos, stickers, and typography pop effortlessly.
   - Asymmetric photographic **prismatic light trails** (curved ribbons on Step 1, vertical chromatic streaks on Steps 2–3) anchored along the right and bottom-right edges.
   - Crisp pure white (`#FFFFFF`) typography and soft elevated charcoal surfaces (`#121316`) with whisper-thin `1px` translucent borders.

2. **Crisp Google Light Mode** *(Optional light toggle & editorial content surfaces)*
   - Derived from `slide-05` through `slide-07`.
   - Pure white (`#FFFFFF`) canvas paired with soft cloud-tinted cards (`#FAFBFF`), rounded corners (`16px`), and zero heavy drop shadows.
   - Full-width `3px` horizontal **4-Color Spectrum Hairline** below headlines.
   - Color-coded short accent underlines (`3px` height, `56px–72px` wide) under card headings in Google Blue, Green, Yellow, and Red.
   - Delicate `1px dotted #9AA0A6` horizontal dividers between stacked sections.

3. **What Must Be Removed (Legacy Brutalist Tokens)**
   - **Remove all `#c6ff00` acid lime** (400+ occurrences across CSS and TSX).
   - **Remove `Anton` condensed all-caps display typography** and `text-transform: uppercase` from headings/buttons.
   - **Remove `border-radius: 0 !important`** brutalist square corners on buttons, cards, modals, and inputs.
   - **Remove `gTech` wordmark branding**; replace with **Google for Startups** + **Sticker Foundry**.
   - **Remove harsh grid-line background** (`GridBackground`) in favor of subtle photographic light trails (`asset-bg-light-trails.jpg` / `asset-bg-prism-streaks.jpg`) with a radial/linear fade mask.

---

## 3. Color System (Sampled Directly From Deck)

### 3.1 Signature Google Spectrum Colors
| Token | Hex | Semantic Role in Sticker Foundry |
| :--- | :--- | :--- |
| `--gfs-blue` | `#4285F4` | Primary CTAs, active step indicator, selected sticker ring & checkmark badge, focus ring, primary section underline, `Sent` pill |
| `--gfs-blue-hover` | `#3367D6` | Primary button hover state (Light mode) / `#5C9BFF` highlight tint (Dark mode) |
| `--gfs-blue-soft` | `rgba(66, 133, 244, 0.16)` | Active pill tint, radial beacon halo (`slide-05`), subtle selected card glow |
| `--gfs-green` | `#34A853` | Completed step checkmarks, ready sticker count, `Queued` / `Printed` success states, secondary card underline |
| `--gfs-green-lime` | `#72AE3E` | Intermediate timeline gradient blend (`slide-05`) |
| `--gfs-yellow` | `#FBBC04` | "I'm Feeling Lucky" / creative spark highlight, retrying state, `Printing` pill background (always pair with dark `#1F1F1F` text) |
| `--gfs-amber-text` | `#F29900` / `#FFAB40` | High-contrast yellow/amber heading text on white surfaces (`slide-07`) |
| `--gfs-red` | `#EA4335` | Destructive actions ("Start over", "Clear"), errors, validation alerts, booth paused/offline alerts, `Key notes` (`slide-07`) |

### 3.2 Signature 4-Color Spectrum Gradients
```css
/* Full-width hairline divider & progress bar (slides 04, 05, 06, 07) */
--gfs-spectrum-h: linear-gradient(
  90deg,
  #4285F4 0%,
  #34A853 33%,
  #FBBC04 66%,
  #EA4335 100%
);

/* Circular shutter halo & active orb ring */
--gfs-spectrum-conic: conic-gradient(
  from 180deg,
  #4285F4 0deg,
  #34A853 95deg,
  #FBBC04 190deg,
  #EA4335 280deg,
  #4285F4 360deg
);
```

### 3.3 Neutral Surfaces & Ink

| Token | Dark Mode (Default) | Light Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg` | `#000000` | `#FFFFFF` | Page viewport canvas |
| `--surface` | `#121316` | `#FAFBFF` | Cards, viewfinder frame, sidebars, modals (`slide-06`) |
| `--surface-elevated` | `#1A1C21` | `#F1F3F4` | Hover states, nested controls, pill tracks |
| `--surface-glass` | `rgba(18, 19, 22, 0.78)` | `rgba(255, 255, 255, 0.88)` | Floating HUD overlays & footer badges (`backdrop-filter: blur(14px)`) |
| `--on-bg` | `#FFFFFF` | `#202124` | Primary headlines and body text |
| `--on-surface-variant` | `#BDC1C6` | `#5F6368` | Supporting copy, muted labels, inactive step text |
| `--border` | `rgba(255, 255, 255, 0.14)` | `#DADCE0` | Standard hairline card and input borders |
| `--border-subtle` | `rgba(255, 255, 255, 0.08)` | `#E8EAED` | Subtle dividers and header bottom edge |
| `--divider-dotted` | `rgba(255, 255, 255, 0.24)` | `#9AA0A6` | Editorial dotted horizontal dividers (`slide-07`) |
| `--checker-bg` / `--checker-fg` | `#0D0E11` / `#17191F` | `#FFFFFF` / `#F1F3F4` | Transparent sticker sheet checkerboard |

---

## 4. Typography System

Replace `Anton` + uppercase `JetBrains Mono` everywhere with **clean Google Sans geometry** in **sentence case**.

### 4.1 Font Stack
Load from Google Fonts in `src/index.css` / `index.html`:
- **Display & UI Primary:** `"Google Sans", "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif`
  *(Note: Use Google Fonts `"Plus Jakarta Sans"` + `"DM Sans"` as reliable public webfont equivalents to Google Sans, keeping `"Google Sans"` first in the stack where available.)*
- **Monospace (Restricted to Technical Data Only):** `"JetBrains Mono", "Roboto Mono", ui-monospace, monospace`
  - Use monospace **only** for slip codes (`8-char`), booth IDs, numeric counters (`01`, `02`, `03`), hex values, and debug logs — **never** for body paragraphs, modal copy, or button labels.

### 4.2 Type Scale & Rules
| Role | Size | Weight | Line Height | Tracking | Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Hero / Section Display** (`slide-01..04`) | `36px–48px` (`clamp(2rem, 4vw, 3rem)`) | `400` (Regular) | `1.12` | `-0.02em` | **Sentence case** |
| **Step Index Number** (`01`, `02`, `03`) | `14px` (nav) / `28px` (divider) | `400`–`500` | `1.0` | `0.02em` | Tabular numerals |
| **Page / Modal Title** (`slide-06`) | `22px–28px` | `500` (Medium) | `1.2` | `-0.015em` | **Sentence case** |
| **Card Header** (paired w/ 3px color bar) | `18px–20px` | `500` (Medium) | `1.3` | `-0.01em` | **Sentence case** |
| **Body / Supporting Copy** | `14px–15px` | `400` (Regular) | `1.55` | `0em` | Sentence case |
| **Button & Pill Label** | `14px` (default) / `12px` (compact) | `500` (Medium) | `1.0` | `0.005em` | **Sentence case** |
| **Micro Label / Metadata** | `12px` | `500` (Medium) | `1.3` | `0.03em` | Sentence case (or clean uppercase only for `BOOTH · Name` badge) |

---

## 5. Brand Lockup Rules

### Wordmark: `Google for Startups` + `Sticker Foundry`
- **On Dark Canvas (`#000000`):**
  - `Google` (`font-weight: 500`, `#FFFFFF`) + ` for Startups` (`font-weight: 400`, `#FFFFFF`)
  - Paired cleanly with a thin vertical divider `|` (`rgba(255,255,255,0.25)`) and `Sticker Foundry` (`font-weight: 400`, `#E8EAED`).
- **On Light Canvas (`#FFFFFF`):**
  - 4-color `Google` (`G` `#4285F4`, `o` `#EA4335`, `o` `#FBBC04`, `g` `#4285F4`, `l` `#34A853`, `e` `#EA4335`) + ` for Startups` (`#5F6368`) + vertical hairline `|` (`#DADCE0`) + `Sticker Foundry` (`#202124`).
- Keep generous clear space around the lockup; avoid bouncing letter-rise animation on the Google wordmark (use a subtle `250ms` opacity fade instead).

---

## 6. Shape, Elevation & Signature Motifs

1. **Corner Radii (Friendly, Refined Google Geometry)**
   - Primary & Secondary Buttons, Status Badges, Segmented Toggles, Inputs: **`9999px` (Full Pill)**
   - Cards, Sticker Tiles, Modals, Viewfinder Frame: **`16px`–`20px`**
   - Compact Utility Chips / Event Callout Boxes (`slide-05`): **`10px`–`12px`**
   - **Never use `rounded-none` (`0px`)** except for full-bleed viewport hairlines.

2. **Signature Spectrum Hairline (`2px–3px`)**
   - Place full-width directly beneath the top `<Header />` bar (and above modal primary actions or progress bars).
   - Replaces the old `#c6ff00` single-color progress line and page-transition sweep beam.

3. **Color-Coded Short Card Underlines (`slide-06`)**
   - Inside structured cards (Sidebar, Print at Booth, Live Queue, Custom Prompts, Admin), place a `3px` tall, `56px` wide rounded pill bar (`border-radius: 999px`) `6px` beneath the card heading in a semantic Google color:
     - **Blue `#4285F4`**: Primary workspace / Sticker Sheet / Print at Booth
     - **Green `#34A853`**: Live Print Queue / Ready status / History
     - **Yellow `#FBBC04`**: Custom Prompts / "I'm Feeling Lucky" / Booth Config
     - **Red `#EA4335`**: Alerts / Start Over / Error states

4. **Spectrum Timeline Progress Stepper (`slide-05`)**
   - Used in **both** the top 3-step wizard (`01 Snap` → `02 Generate` → `03 Print`) and the 4-stage `PrintJobStatusBanner` (`Sent` → `Queued` → `Printing` → `Printed`).
   - Features a horizontal `--gfs-spectrum-h` track with crisp circular nodes:
     - **Completed:** Solid `#34A853` circle with white checkmark
     - **Active:** Solid `#4285F4` circle with soft `0 0 0 6px rgba(66, 133, 244, 0.25)` halo beacon (`slide-05` key moment dot)
     - **Upcoming:** White/dark circle with subtle `1.5px` neutral border.

5. **Background Atmospheric Layering**
   - Render `asset-bg-light-trails.jpg` (Step 1) or `asset-bg-prism-streaks.jpg` (Steps 2–3) as a `fixed inset-0 pointer-events-none z-0` layer (`object-cover object-right-bottom opacity-85`) over `#000000`, with a subtle dark scrim gradient on the left (`linear-gradient(90deg, #000000 0%, rgba(0,0,0,0.82) 48%, rgba(0,0,0,0.2) 100%)`) so foreground content always meets WCAG AA/AAA contrast.

---

## 7. Motion & Micro-Interactions

- **Easing:** Smooth Google standard decelerate `cubic-bezier(0.2, 0, 0, 1)` (`180ms–260ms`).
- **Page Transition Sweep:** Replace the `#c6ff00` glowing bar in `src/App.tsx` with a `2px` `--gfs-spectrum-h` prismatic sweep across the top edge.
- **Camera Shutter Hover:** Gentle `scale(1.04)` with soft luminous bloom on the conic 4-color ring (`filter: drop-shadow(0 0 18px rgba(66, 133, 244, 0.45))`).
- **Reduced Motion:** Respect `prefers-reduced-motion: reduce` by disabling background drift, sweep beams, and orb bursts.

---

## 8. Do / Don't Quick Reference for AI Studio

| Do | Don't |
| :--- | :--- |
| Use `#000000` obsidian dark mode (or `#FFFFFF` + `#FAFBFF` light mode) with the 4-color Google spectrum gradient | Do **not** leave any `#c6ff00` acid-lime, `#0a0a0a` brutalist boxes, or `#f1f1ec` warm off-white text |
| Use **Google Sans / Plus Jakarta Sans** in crisp **sentence case** | Do **not** use `Anton` condensed uppercase or monospace for general UI text and buttons |
| Use `16px–20px` card radii and `9999px` pill buttons/badges | Do **not** use `border-radius: 0 !important` or `rounded-none` |
| Keep light trails pushed to the right/bottom-right so left & center UI stays razor-legible | Do **not** place busy neon gradients behind text inputs or sticker previews |
| Preserve **all existing functional logic** (camera, workers, WebP/PNG encoding, Firebase RTDB, BYOK) | Do **not** remove `metadata.json` camera permissions, `1216 × 2128` sheet composition, or booth modes |
