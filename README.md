# Blink Speech: Eye-Tracking Image Grid (Child-Focused AAC)

Assistive communication system that helps nonverbal children communicate by tracking their gaze on a grid of images. A subtle highlight follows the child’s eyes across images; if they dwell on an image for a configurable time, it is selected. A future heatmap view will summarize where the child looked during the session.

This document reflects the current state of this fork/adaptation of Blink Speech, including what is implemented today, what’s in progress, and what is planned next. It also explains how to use the app and how the codebase is organized so contributors can continue the work smoothly.

---

## Purpose and High-Level Experience

- The child is presented with a simple grid (2+ tiles) of clear, high-contrast images (or words-as-tiles).
- As the child looks around, a gentle outline highlights the tile they are currently gazing at (this follows their gaze).
- When the child keeps their gaze on a tile for a dwell period (e.g., 1.5s), the tile is selected (visual feedback confirms selection).
- A “Map/Heatmap” view (planned) will show a visual summary of where the child looked during a session to help parents/therapists measure attention and interest patterns.

Focus: Extremely simple, low-cognitive-load UI for the child; clear, parent-friendly setup to manage folders and images.

---

## Current Status (Summary)

- Frontend is powered by Vite + React + TypeScript.
- Backend API (Next.js) is included for server-side storage, but Phase 1 uses local device storage for simplicity and rapid testing.
- Camera-based gaze prediction uses WebGazer, lazily initialized only when tracking starts.
- The mobile session layout is optimized to show “almost only images,” with compact floating controls. Grid on phones is restricted to 1–2 rows/columns and defaults to 2×1 (or 1×1 if there’s a single image).
- Parent setup allows creating/selecting a folder, uploading images, and setting grid/dwell parameters. Session start now passes config via sessionStorage (not URL) and loads images by folder.

---

## Features and Implementation Status

Implemented
- Parent Setup (menu)
  - Folder management (local index) and selection
  - Image upload to local storage (Data URLs)
  - Grid configuration (columns/rows)
    - Desktop/tablet: 2–4 allowed
    - Phone: 1–2 only; default 2×1 (auto 1×1 if only one image)
  - Dwell-time configuration (min dwell, smoothing window, confidence threshold, cooldown)
- Session (image grid)
  - Eye tracking with WebGazer (lazy-init on “Start Tracking”)
  - Dwell-time selection algorithm
    - Weighted smoothing window
    - Confidence threshold
    - Hysteresis via entry/exit radii
    - Cooldown after selection
  - Visual feedback
    - Subtle “gazing” highlight
    - Animated dwell ring while selecting
    - Selection badge when a tile is selected
  - Mobile-first layout (phones)
    - “Nearly all images” experience
    - Compact floating controls:
      - Home (top-left)
      - Refresh, Toggle labels, Start/Stop tracking (top-right)
    - Maximal tile sizing via viewport-based computation
    - Labels hidden by default on phones (toggle via the map icon)
  - Desktop/tablet layout
    - Lighter chrome; summary header retained
    - Refresh + Start/Stop controls available
- Storage
  - Local storage strategy for Phase 1 (device-only, fast iteration)
  - Session config passed via sessionStorage; session page loads images by folder
- Backend (available; partial)
  - API route stubs for folders, listing images, file serving
  - Upload endpoint is placeholder (multipart work pending)
  - Intended Fly.io volume mount path `/app/images`

In Progress / Partially Done
- Words-as-tiles support in grid renderer (rendering path complete); UI for building words grids can be surfaced next.

Planned / Not Yet Built
- Heatmap view
  - Per-session fixation and gaze-path visualization (“Map” button will open it)
  - Save and replay sessions
- Robust upload to server (proper multipart form in Next.js API)
- Cloud storage option (e.g., Cloudinary)
- Calibration experience (quick, non-blocking)
- Remote companion/monitor app (parent/therapist phone)
  - Watch live gaze traces/heatmap
  - Live switch of child’s grid images
  - Reset runs, manage sessions remotely
- Dwell auto-select + TTS playback mode (parent-configurable)
- Additional signals: facial expression (e.g., smile) tracking
  - Timeline markers on the heatmap when smiling or expressive events occur

---

## How To Use (Parents / Therapists)

Prerequisites
- Desktop or laptop with a camera (initial setup). Phone can be used as the child’s display; a phone camera can also be used for direct tracking with device mounting (early stage performance varies).
- Node 18+ recommended for running locally.

Run locally
1) Frontend
   - In a terminal:
     - `cd blink-speech/frontend`
     - `npm install`
     - `npm run dev`
   - By default, Vite serves the app at http://localhost:8081 (configured in `vite.config.ts`).

2) Backend (optional during Phase 1)
   - In another terminal:
     - `cd blink-speech/backend`
     - `npm install`
     - `npm run dev`
   - Serves API routes at http://localhost:3001. Note: upload is currently a placeholder. Phase 1 uses device local storage.

Using the app
1) Open http://localhost:8081 in your desktop browser.
2) Parent Setup
   - Create/select a folder
   - Upload images (JPG/PNG/WebP)
   - Choose grid size (desktop: 2–4; phone: 1–2 only)
   - Set dwell time and advanced parameters if needed
   - Click “Start Communication Session”
3) Session (phone-first)
   - On a phone (via DevTools Port Forwarding or same LAN), open the session page
   - Use the compact controls:
     - Home: back to menu
     - Refresh: reload folder images
     - Map: toggle labels for now (heatmap UI coming)
     - Start/Stop: enable or disable tracking
   - Look at an image to highlight it; keep looking to select it (dwell ring fills)
   - You can also tap tiles to simulate selection

Tips
- Lighting and camera angle matter. Try to keep the child’s face well-lit and camera roughly at eye level.
- If tracking seems jittery, increase smoothingWindow or minimum dwell time in Parent Setup.

---

## Developer Guide

Quick architecture view
- Frontend (Vite + React + TS)
  - Routing, parent setup, session page, gaze selection hook, local storage utilities
- Backend (Next.js API)
  - Minimal API routes for image folders and files; upload stub
- Storage
  - Phase 1: LocalStorage/Data URLs for images
  - Backend designed for later Fly.io volume-based persistence

Key files (by responsibility)
- App shell and entry
  - `blink-speech/frontend/src/main.tsx` – React mount + blank-screen hardening
  - `blink-speech/frontend/src/App.tsx` – Routes, session config handoff via sessionStorage
- Parent setup (menu)
  - `blink-speech/frontend/src/components/parent/ParentSetup.tsx` – Folder selection, upload, grid/dwell config
  - `blink-speech/frontend/src/components/parent/FolderSelector.tsx` – Folder list, create/select
  - `blink-speech/frontend/src/components/parent/ImageUploader.tsx` – Device-local uploads
- Session (child-facing)
  - `blink-speech/frontend/src/pages/ImageSession.tsx` – Mobile-first layout, floating controls, dynamic tiling, tracking lifecycle
  - `blink-speech/frontend/src/components/session/ImageGrid.tsx` – Grid renderer, dwell ring, labels toggle, square/non-square tiles
  - `blink-speech/frontend/src/hooks/useGazeSelection.ts` – Dwell algorithm, smoothing, hysteresis, cooldown
- Image APIs and storage
  - `blink-speech/frontend/src/api/imageApi.ts` – Client logic (local vs backend), folder/index helpers
  - `blink-speech/frontend/src/utils/imageStorage.ts` – Local storage strategy, cache, quota estimates
- Types and utilities
  - `blink-speech/frontend/src/types/imageTypes.ts` – Image metadata, dwell/grid config, strategy interface
  - `blink-speech/frontend/src/hooks/use-mobile.tsx` – Mobile breakpoint detection
- Backend API
  - `blink-speech/backend/pages/api/images/folders.ts` – List folders on server volume
  - `blink-speech/backend/pages/api/images/[folder].ts` – List images in server folder
  - `blink-speech/backend/pages/api/images/file/[...path].ts` – Serve image files
  - `blink-speech/backend/pages/api/images/upload.ts` – Upload stub (multipart handling to be implemented)
  - `blink-speech/backend/utils/imageStorage.ts` – Server-side Fly volume strategy

Gaze selection details (current)
- Inputs: stream of gaze predictions (x, y, confidence), per-frame timestamps
- Smoothing: Exponential weighting over a configurable window (e.g., 250–400ms)
- Confidence gating: ignore gaze points under threshold (e.g., 0.3)
- Hysteresis: entry vs exit radii to prevent flicker at boundaries
- Dwell: time accumulation with cooldown post selection
- Output: `currentGazeTarget`, `dwellState` (progress, last point), `onImageSelected(imageId)`

Mobile layout details
- Phone layout hides heavy chrome, maximizes images
- Column/Row clamps: 1–2 only, default 2×1 (or 1×1 for a single image)
- Dynamic tile size computed from viewport width/height, gaps, and a small reserved top control bar
- Labels are hidden by default (toggleable)

Data flow and navigation
- Parent Setup prepares config, saves it to `sessionStorage` as `session-config`, then navigates to `/session`
- Session reads config from `sessionStorage` (or URL param), then fetches images for selected folder (if none supplied)

---

## Roadmap and Future Improvements

1) Heatmap map view (Map button)
   - Per-session gaze density and fixation maps
   - Live updating during session
   - Session replay and export (privacy-first)

2) Robust storage
   - Proper multipart upload on the backend (`upload.ts`) using formidable/busboy
   - Fly.io volume integration and/or Cloudinary support
   - Sync between local device cache and backend when online

3) Calibration (lightweight)
   - Non-blocking calibration prompts for better accuracy
   - Save per-device calibration

4) Dwell-based auto-speak (optional)
   - If enabled, auto-select after linger and speak via TTS
   - Parent-configurable timing and voice/volume settings

5) Remote monitoring and control (parent/therapist phone)
   - Observe child’s live eye movement and developing heatmap
   - Switch images or grids remotely
   - Reset runs, annotate events (e.g., tasks, prompts)

6) Additional signals: facial expression (smile) markers
   - Capture smile likelihood events
   - Overlay markers in timeline/map to correlate interest with emotion

7) Accessibility/Performance
   - Improve low-light and off-axis robustness
   - Reduce CPU/GPU load on low-end mobile devices
   - Add clear fallback messaging (e.g., no camera permission)

---

## Privacy and Safety

- Phase 1 stores images locally (Data URLs) on the device for quick iteration and testing.
- When backend storage is later enabled, ensure proper encryption at rest and in transit, and obtain explicit consent for any cloud storage.
- Avoid collecting personally identifiable information about the child unless absolutely necessary and with written consent.

---

## Development Scripts

Frontend
- Install: `npm install`
- Dev server: `npm run dev`
- Build: `npm run build`
- Preview: `npm run preview`

Backend
- Install: `npm install`
- Dev server: `npm run dev`

---

## Contributing

- Keep the child-facing UI uncluttered; prefer simple, recognizable images and minimal text.
- Add features to Parent Setup or the companion app when possible, not to the child-facing session UI.
- Maintain strong separation between device-local storage and remote storage to preserve privacy.
- For new features, include a short “Parent preview” toggle in Setup when you need richer chrome for testing, but keep the phone session layout extremely simple for children.

---

## License

This project is derived from Blink Speech (see LICENSE). Contributions to this adaptation are welcome. Please follow the privacy-first, child-centered design principles outlined above.
