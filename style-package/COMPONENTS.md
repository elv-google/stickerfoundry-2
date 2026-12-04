# Component & Screen Migration Map (Sticker Foundry → Google for Startups)

This document maps every existing file in `stickerfoundry-2` from its current brutalist dark/lime styling to the **Google for Startups** visual system defined in [`STYLE.md`](./STYLE.md) and [`tokens.css`](./tokens.css).

---

## 1. Global Files & Assets

### `public/`
- Copy [`./images/asset-bg-light-trails.jpg`](./images/asset-bg-light-trails.jpg) → `public/gfs-bg-light-trails.jpg`
- Copy [`./images/asset-bg-prism-streaks.jpg`](./images/asset-bg-prism-streaks.jpg) → `public/gfs-bg-prism-streaks.jpg`
- Update `public/favicon.svg` to a clean dark/white circular badge with a 4-color Google spectrum ring (`#4285F4`, `#34A853`, `#FBBC04`, `#EA4335`).

### `index.html` & `metadata.json`
- Title: `Google for Startups — Sticker Foundry`
- Description: `Create custom personalized sticker sheets powered by Google Gemini AI and print them at the booth.`
- **Keep** `"requestFramePermissions": ["camera"]` in `metadata.json` untouched.

### `src/index.css`
- Drop the `Anton` Google Font import; load `Plus Jakarta Sans` (400, 500, 600, 700), `DM Sans` (400, 500, 700), and `JetBrains Mono` (400, 500, 600).
- Replace `:root` / `.dark` variables and component utility classes with the tokens from [`tokens.css`](./tokens.css).
- Remove all `!important` `border-radius: 0` overrides so Tailwind `rounded-2xl` / `rounded-full` work natively.

---

## 2. Core Shell & Navigation Components

### `src/App.tsx`
- **Canvas:** `bg-[var(--bg)] text-[var(--on-bg)]` (supports both default Obsidian Dark `#000000` and optional Crisp Light `#FFFFFF`).
- **Page Transition Sweep Beam (lines ~401–417):**
  - Replace `bg-[#c6ff00] shadow-[0_0_10px_#c6ff00]` with `style={{ background: 'var(--gfs-spectrum-h)' }}` and a soft blue glow.
- **ErrorToast:**
  - Rounded pill (`rounded-full`), dark elevated or crisp white toast with a `4px` Google Red (`#EA4335`) indicator dot/accent, clean sans-serif sentence case (no `font-mono uppercase`).
- **Loading / Auth / Error States:**
  - Replace `text-[#c6ff00]` spinner with a Google Blue (`#4285F4`) spinner or subtle 4-color ring; wrap error panels in `gfs-card` (`rounded-2xl`, `p-6`, red short underline).
- **Theme Support:** Keep `localStorage.getItem('theme')` defaulting to `'dark'`, and optionally expose a subtle dark/light icon toggle in `Header.tsx` so booths can switch between Obsidian Dark (slides 01–04) and Crisp Light (slides 05–07).

### `src/components/FooterBadges.tsx`
- **`GridBackground` → `SpectrumBackdrop`:**
  - Replace the subtle brutalist square grid with the photographic Google for Startups light-trail background:
    - On `WELCOME` / `UPLOAD`: render `/gfs-bg-light-trails.jpg` (`object-cover object-right-bottom opacity-80`) in Dark mode.
    - On `LOADING` / `SUCCESS` / `PRINT`: render `/gfs-bg-prism-streaks.jpg` (`object-cover object-right-bottom opacity-60`) in Dark mode.
    - Always overlay a left-to-right readability vignette (`linear-gradient(90deg, #000000 0%, rgba(0,0,0,0.82) 50%, rgba(0,0,0,0.25) 100%)`).
    - In Light mode (`!isDarkMode`), render clean `#FFFFFF` with no dark photo background.
- **`GeminiBadge` & `AiStudioBadge`:**
  - Keep pill shapes (`rounded-full`), update borders/backgrounds to adapt cleanly to `--surface-glass` and `--border` in both Dark and Light modes.

### `src/components/BrandWordmark.tsx`
- Replace `gTech STICKER FOUNDRY` (`Anton` + `#c6ff00`) with a clean **Google for Startups** lockup:
  - **Dark mode:** White `Google` (`font-medium`) + ` for Startups` (`font-normal text-white/95`) + subtle vertical hairline `|` + `Sticker Foundry` (`font-normal text-white/90`).
  - **Light mode:** Official 4-color `Google` (`#4285F4`, `#EA4335`, `#FBBC04`, `#4285F4`, `#34A853`, `#EA4335`) + `#5F6368` ` for Startups` + subtle vertical hairline `|` + `#202124` `Sticker Foundry`.
- Remove the `O` lime highlight and kinetic `letter-rise` jump on the brand name; use a clean fade-in (`220ms`).

### `src/components/Header.tsx`
- **Reference:** [`./images/02-screen-welcome-dark.jpg`](./images/02-screen-welcome-dark.jpg) (dark) and [`./images/04-screen-print-light.jpg`](./images/04-screen-print-light.jpg) (light).
- **Bottom Border:** Replace `border-b border-[var(--hair)]` with a full-width `2px` `--gfs-spectrum-h` divider bar (`.gfs-spectrum-rule`).
- **3-Step Progress Indicator (`01 Snap` → `02 Generate` → `03 Print`):**
  - Replace the single `#c6ff00` hairline progress bar with the **Spectrum Timeline Stepper**:
    - Horizontal gradient rail connecting 3 numbered nodes (`01 Snap`, `02 Generate`, `03 Print`).
    - Completed steps show a `#34A853` circle + check icon.
    - Current step shows a `#4285F4` glowing beacon dot (or `#4285F4` pill badge on wider viewports).
    - Upcoming steps show muted translucent circles.
- **Buttons:** Circular `44×44` (`rounded-full`) prev/next chevron and Reset icon buttons with subtle hairline borders and `#4285F4` hover border/focus ring.
- **Reset Confirmation Dialog:** `rounded-2xl` `.gfs-card` modal with `Start over?` in sentence-case medium display type, short Red (`#EA4335`) accent underline, outlined pill `Cancel`, and solid `#EA4335` pill `Start over`.

---

## 3. Screen-by-Screen Specifications

### Step 1 — `src/components/WelcomeScreen.tsx`
- **Visual Reference:** [`./images/02-screen-welcome-dark.jpg`](./images/02-screen-welcome-dark.jpg)
- **Viewfinder Card:**
  - `rounded-[20px]` elevated dark container (`#121316` in dark / `#FAFBFF` in light) with `1px solid var(--border)` and subtle 4-corner optical framing brackets (`rgba(255,255,255,0.28)`).
  - Top floating overlay inside viewfinder: frosted glass pill (`backdrop-blur-md bg-black/55 border border-white/15 rounded-full`) containing segmented countdown pills (`OFF`, `3s`, `5s` — active pill uses solid `#4285F4` or white/20% pill) + circular camera switch icon button.
  - Countdown overlay numbers: clean `Google Sans` (`font-normal text-white`) with soft radial blue halo instead of harsh neon lime `Anton`.
- **Control Dock Below Viewfinder:**
  - Guest Name row: rounded pill input (`rounded-full px-4 py-2.5 bg-[var(--surface)] border border-[var(--border)]`) with inline `"On stickers"` pill toggle switch (`#4285F4` active track).
  - Action row centered around the **Hero Shutter Button**:
    - Left: Outlined pill button `Upload photo` (`.btn-secondary`, `rounded-full`).
    - Center: **72px circular pure-white shutter button** surrounded by a `3px` animated/luminous **4-color Google spectrum conic halo** (`.btn-shutter`), replacing the acid-lime circle.
    - Right: Outlined pill/icon button `API key` (BYOK modal trigger).
- **Bottom Ticker (if kept):** Soft muted horizontal marquee in clean sans-serif with subtle colored dot separators (`#4285F4`, `#34A853`, `#FBBC04`, `#EA4335`), or remove heavy uppercase styling.

### Step 2A — `src/components/LoadingScreen.tsx`, `StickerProgressCard.tsx`, & `ParticleOrb.tsx`
- **Visual Reference:** [`./images/03-screen-generate-select-dark.jpg`](./images/03-screen-generate-select-dark.jpg)
- **`ParticleOrb.tsx` (`ORB_PALETTES`):** Update RGB palettes to Google's 4 colors:
  - `processing`: Google Blue (`primary: [66, 133, 244]`, `accent: [138, 180, 248]`, `glow: 'rgba(66, 133, 244, 0.24)'`)
  - `refining`: Google Green (`primary: [52, 168, 83]`, `accent: [129, 201, 149]`, `glow: 'rgba(52, 168, 83, 0.24)'`)
  - `retrying`: Google Yellow (`primary: [251, 188, 4]`, `accent: [253, 214, 99]`, `glow: 'rgba(251, 188, 4, 0.24)'`)
  - `staging`: Neutral Cool Silver (`primary: [154, 160, 166]`, `accent: [232, 234, 237]`, `glow: 'rgba(255, 255, 255, 0.12)'`)
- **`StickerProgressCard.tsx`:**
  - `rounded-2xl` (`16px`) cards with `bg-[var(--surface)] border border-[var(--border)]`.
  - Number badge in top-left: clean `rounded-full` muted pill (`24×24`).
  - Status text in clean sentence case (`Crafting...` in `#8AB4F8`, `Polishing...` in `#81C995`, `Still working...` in `#FDD663`, `Failed` in `#F28B82`).
- **Ready Banner (`LoadingScreen.tsx`):**
  - `rounded-2xl` dark elevated banner with a `#34A853` (Google Green) accent border/icon and a solid `#4285F4` pill CTA `View stickers so far →`.

### Step 2B — `src/components/SuccessScreen.tsx`
- **Visual Reference:** [`./images/03-screen-generate-select-dark.jpg`](./images/03-screen-generate-select-dark.jpg)
- **Sticker Grid Cards:**
  - `rounded-2xl` (`16px`) elevated tiles (`#121316` dark / `#FAFBFF` light).
  - **Selected state:** `2px solid #4285F4` border + subtle blue ring (`shadow-[0_0_0_3px_rgba(66,133,244,0.2)]`) + solid `#4285F4` top-right circular checkmark badge (`24×24`, white check).
  - **Unselected state:** `1px solid var(--border)` + muted hover highlight.
- **Action Panel / Sidebar Card:**
  - `.gfs-card` (`rounded-2xl p-5`) with heading `Your sticker sheet` + short `3px` **Google Blue** underline.
  - Counter `X of 8 selected` above a thin `4px` rounded `--gfs-spectrum-h` fill bar.
  - Secondary pill buttons (`Custom prompts`, `I'm Feeling Lucky` with subtle Yellow `#FBBC04` dice icon, `Generate more`, `Retake`).
  - Primary full-width pill CTA: `Build print sheet →` (`#4285F4`, white `font-medium` text, `min-h-[48px]`).
- **Modals (Custom Prompt & Generate More):**
  - `rounded-2xl` `.gfs-card` with short Yellow (`#FBBC04`) or Blue (`#4285F4`) header accent underline, rounded `12px` textareas (`border border-[var(--border)]` instead of underline-only inputs), and pill footer actions.

### Step 3 — `src/components/PrintScreen.tsx`, `PrintJobStatusBanner.tsx`, & `SlipCodeInput.tsx`
- **Visual Reference:** [`./images/04-screen-print-light.jpg`](./images/04-screen-print-light.jpg) *(same layout & card grammar works in Dark Mode using `#121316` cards + `#000000` canvas, or Light Mode using `#FAFBFF` cards + `#FFFFFF` canvas!)*
- **Sheet Preview Card:** `rounded-2xl` `.gfs-card` framing the `1216 × 2128` transparent `.checkerboard` sheet preview with soft shadow.
- **Booth Print Card:** Heading `Print at booth` + short `3px` **Google Blue** underline, pill booth badge (`BOOTH · ...`), rounded pill inputs (`Guest name`, `SlipCodeInput` in crisp `JetBrains Mono` inside a `rounded-xl` bordered box), primary `#4285F4` pill CTA `Send to booth printer`, and secondary outlined pill `Download PNG`.
- **`PrintJobStatusBanner.tsx` (Directly inspired by `slide-05` Timeline):**
  - Replace the hard-edged lime box with a `rounded-2xl` `.gfs-card` featuring:
    - Heading `Live print queue` + short `3px` **Google Green** underline.
    - Horizontal **Spectrum Timeline Rail** (`--gfs-spectrum-h`, `6px` tall, `rounded-full`) with 4 crisp circular white milestone nodes (`Sent`, `Queued`, `Printing`, `Printed`).
    - Color-coded rounded status pills beneath the active/reached steps:
      - `Sent` → `#4285F4` (white text)
      - `Queued` → `#34A853` (white text)
      - `Printing` → `#FBBC04` (`#1F1F1F` dark text)
      - `Printed` / `Ready` → `#34A853` with checkmark (or `#EA4335` if rejected / error)
    - Dotted editorial divider (`1px dotted var(--divider-dotted)`) separating helper/queue instructions below.

### Secondary Screens (`SheetHistoryDrawer.tsx`, `UploadSheetScreen.tsx`, `VibeScreen.tsx`, `AdminScreen.tsx`, `ErrorScreen.tsx`)
- Apply the exact same `.gfs-card` (`rounded-2xl`), short color-coded heading underlines (Blue for History/Vibe, Green for Preflight Pass, Yellow for Admin Overrides, Red for Errors), pill buttons, and sentence-case Google Sans typography.
- Never alter `UploadSheetScreen.tsx` die-cut validation math or `VibeScreen.tsx` prompt copy mechanics.

---

## 4. Global Search-and-Replace Checklist for Legacy Hexes

When migrating across all 16 files in `src/`, eliminate every occurrence of these legacy tokens:

| Legacy Value | Replace With |
| :--- | :--- |
| `#c6ff00` | `var(--gfs-blue)` (`#4285F4`) for interactive accents/CTAs, `var(--gfs-green)` (`#34A853`) for ready/success badges, or `var(--gfs-spectrum-h)` for progress dividers |
| `#0a0a0a` | `var(--bg)` (`#000000` dark / `#FFFFFF` light) |
| `#141414` | `var(--surface)` (`#121316` dark / `#FAFBFF` light) |
| `#f1f1ec` | `var(--on-bg)` (`#FFFFFF` dark / `#202124` light) |
| `#ff4d3d` | `var(--gfs-red)` (`#EA4335`) |
| `rounded-none` | `rounded-2xl` (cards/modals/inputs) or `rounded-full` (buttons/pills/badges) |
| `font-display uppercase` | `font-display` (Google Sans / Plus Jakarta Sans, sentence case, `font-normal` or `font-medium`) |
| `font-mono uppercase` *(on prose/buttons)* | `font-sans font-medium` (keep `font-mono` only for booth IDs, slip codes, and debug logs) |
