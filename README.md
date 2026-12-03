# gTech Sticker Foundry

Replicated full-stack source code of **gTech Sticker Foundry** (`https://gtechstickerfoundry.ai.studio/`), structured for **Google AI Studio** and **Google Cloud Run** deployment.

## Features Preserved

- **Step 1 — Snap / Upload**: Live webcam feed with mirrored preview, countdown timer (`OFF` / `3S` / `5S`), synthesized Web Audio shutter & countdown sounds, camera device selector, paste/upload photo support, mock camera mode (`?mock=1`), optional guest name + `"On stickers"` toggle, and BYOK (`X-Gemini-Api-Key`) dialog.
- **Step 2 — Generate & Select**:
  - Server-staged reference photo (`POST /api/stage-photo`) to avoid redundant uploads across 8 concurrent sticker requests.
  - Gemini prompt generation (`POST /api/generate-prompts`) and `"I'm Feeling Lucky"` 4-concept dice roller (`POST /api/suggest-prompt`).
  - Concurrent Gemini image generation (`POST /api/generate-sticker` using `gemini-3.1-flash-lite-image` with automatic fallback) on `#00FF00` chroma-key green.
  - Multi-worker `OffscreenCanvas` HSV + dynamic corner flood-fill chroma-key extraction (`src/workers/imageWorker.ts`).
  - Interactive 3D Fibonacci-sphere `ParticleOrb` progress cards, Custom Prompt & Generate More modals, and `1216 × 2128` sheet composition.
- **Step 3 — Print & History**:
  - Physical booth integration over Firebase Auth + Realtime Database (`codes`, `google`, and `open` booth access modes).
  - Background lossless WebP encoding with pixel-for-pixel roundtrip verification (`src/workers/webpEncodeWorker.ts`) for booths running `>= 3.2.5`, with PNG fallback.
  - Device-saved **Sheet History** drawer (`IndexedDB` via `idb-keyval`) and 1-click `1216 × 2128` PNG download.
- **Additional Booth & Staff Modes**:
  - **Drop Mode (`mode: "drop"`)**: Direct PNG sticker sheet upload & die-cut preflight checker (`UploadSheetScreen`).
  - **Vibe Mode (`mode: "vibe"`)**: Copyable AI coding prompt generator (`VibeScreen`).
  - **Admin Overrides (`?staff=1`)**: Configurable default sticker prompt templates (`AdminScreen`).

## Loading into Google AI Studio & Deploying to Cloud Run

1. **Load into Google AI Studio**:
   - Import this directory (or zip/push to GitHub and import into **Google AI Studio -> Build**).
   - `metadata.json` already declares `"requestFramePermissions": ["camera"]` so the AI Studio preview frame grants webcam access.
   - AI Studio automatically injects `GEMINI_API_KEY` into `server.ts`.
2. **Deploy to a New Cloud Run Endpoint**:
   - Click **Deploy to Cloud Run** inside Google AI Studio (or run `gcloud run deploy --source .` with `GEMINI_API_KEY` configured).
   - Note: If connecting to a booth configured with `access: "google"` (Google Sign-In), add your new Cloud Run hostname under **Firebase Console → Authentication → Settings → Authorized domains** for the booth's Firebase project (or configure your own Firebase project via `VITE_FIREBASE_*` environment variables). Slip-code (`codes`) and `open` booths work immediately via anonymous auth.
