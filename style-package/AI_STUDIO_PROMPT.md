# Google AI Studio Restyle Prompt & Checklist

Use this prompt inside **Google AI Studio → Build** after importing the `stickerfoundry-2` repository.

## 1. Attach Visual References in AI Studio Build

In the AI Studio Build prompt box, click **`+` (Add files)** and attach these 4 reference mockups from `style-package/images/` (the agent can also read all files directly inside `style-package/`):

1. `style-package/images/01-style-board.jpg` — Master color, typography, card, button, and stepper system
2. `style-package/images/02-screen-welcome-dark.jpg` — Step 1 (Snap) dark mode target layout
3. `style-package/images/03-screen-generate-select-dark.jpg` — Step 2 (Generate & Select) dark mode target layout
4. `style-package/images/04-screen-print-light.jpg` — Step 3 (Print & Live Queue) crisp light mode reference

---

## 2. Copy-Paste Prompt for Google AI Studio

```text
Restyle the entire Sticker Foundry app to match the Google for Startups visual identity defined in `style-package/STYLE.md`, `style-package/COMPONENTS.md`, `style-package/tokens.css`, and the attached visual reference images (`style-package/images/01-style-board.jpg` through `04-screen-print-light.jpg`).

Execute these changes cleanly across the codebase:
1. Copy `style-package/images/asset-bg-light-trails.jpg` to `public/gfs-bg-light-trails.jpg` and `style-package/images/asset-bg-prism-streaks.jpg` to `public/gfs-bg-prism-streaks.jpg`.
2. Replace `src/index.css` with the Google for Startups design tokens and component styles in `style-package/tokens.css` (removing `Anton`, all `#c6ff00` acid-lime accents, and `rounded-none` / `border-radius: 0 !important` brutalism). Support Obsidian Dark Mode (`#000000`) by default and Crisp Light Mode (`#FFFFFF` + `#FAFBFF` cards) via a subtle theme toggle in `Header.tsx`.
3. Update `src/components/BrandWordmark.tsx`, `index.html`, and `metadata.json` from "gTech STICKER FOUNDRY" to "Google for Startups | Sticker Foundry" (all-white lockup on dark; official 4-color Google + #5F6368 "for Startups" on light). Keep `requestFramePermissions: ["camera"]` in `metadata.json`.
4. Update `src/components/FooterBadges.tsx` (`GridBackground`) to display `/gfs-bg-light-trails.jpg` on Step 1 and `/gfs-bg-prism-streaks.jpg` on Steps 2–3 in Dark Mode with a clean dark left-side readability vignette, and pure `#FFFFFF` in Light Mode.
5. Update `src/components/Header.tsx` to include the full-width 2–3px 4-color Google spectrum gradient rule (`#4285F4 → #34A853 → #FBBC04 → #EA4335`) and the 3-step spectrum progress stepper (`01 Snap` → `02 Generate` → `03 Print`).
6. Update `WelcomeScreen.tsx`, `LoadingScreen.tsx`, `StickerProgressCard.tsx`, `ParticleOrb.tsx`, `SuccessScreen.tsx`, `PrintScreen.tsx`, `PrintJobStatusBanner.tsx`, `SlipCodeInput.tsx`, `SheetHistoryDrawer.tsx`, `UploadSheetScreen.tsx`, `VibeScreen.tsx`, `AdminScreen.tsx`, `ErrorScreen.tsx`, and `App.tsx` following `style-package/COMPONENTS.md`:
   - Remove every remaining hardcoded `#c6ff00`, `#0a0a0a`, `#141414`, `#f1f1ec`, `#ff4d3d`, `Anton`, and `rounded-none` class.
   - Use sentence-case Google Sans / Plus Jakarta Sans typography, `rounded-2xl` cards with short 3px Google color-coded underlines under card titles, `rounded-full` pill buttons (`#4285F4` primary), the circular white camera shutter ringed by a glowing 4-color spectrum halo, Google 4-color `ParticleOrb` palettes, and the horizontal spectrum timeline rail in `PrintJobStatusBanner.tsx`.

CRITICAL GUARDRAILS:
- Do NOT alter `server.ts`, Gemini model calls, camera capture/mock mode (`?mock=1`), `src/workers/imageWorker.ts`, `src/workers/webpEncodeWorker.ts`, `1216 x 2128` sheet assembly, BYOK (`X-Gemini-Api-Key`), or Firebase booth logic.
- Verify the app compiles with zero TypeScript/Vite errors and preview all 3 steps (Welcome, Generate/Select, Print) in both Dark and Light modes.
```
