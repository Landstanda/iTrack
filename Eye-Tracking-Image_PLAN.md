# Project Prompt: Browser-based Eye-Gaze AAC Grid (Hybrid WebGazer + TensorFlow.js)

## 0) Goal & constraints

Build a **web app** that helps a **nonverbal child** select from a **grid of images** using **eye gaze** via the device’s front camera. All **vision runs on-device in the browser** (privacy/latency); the server (Fly.io) only hosts the app and stores user profiles/boards. Works on **Android, iOS (Safari), and desktop** over HTTPS. ([MDN Web Docs][1])

---

## 1) Architecture (high level)

**Client (browser)**

* **Camera**: `getUserMedia()` to access the front camera after a user gesture; HTTPS required. ([MDN Web Docs][1])
* **Landmarks / pose / depth**: **TensorFlow.js Face Landmarks Detection** in JS to get **3D face + iris landmarks**, basic **head pose (yaw/pitch/roll)**, and **distance-to-camera** estimate. Use these signals to **gate quality** (ignore bad frames), **detect drift**, and **trigger re-calibration**. ([npm][18], [GitHub][19])
* **Gaze mapping**: **WebGazer.js** (calibration + regression) to convert eye features → **screen (x,y)** coordinates; enable smoothing (e.g., built-in Kalman). ([GitHub][5], [webgazer.cs.brown.edu][6])
* **UI**: Responsive **image grid** (React/Next.js). Each frame, **hit-test** the gaze point against tile rectangles; highlight focus; **dwell-to-select** (600–800 ms) with a progress ring.
* **Audio feedback**: optional TTS via **Web Speech API** (`speechSynthesis`). ([MDN Web Docs][7])
* **Perf**: Run landmark inference in a **Web Worker**; use **OffscreenCanvas** where available to keep the main thread snappy. ([MDN Web Docs][8])
* **PWA shell (optional)**: Service Worker + Web App Manifest for add-to-home-screen & offline boards. ([MDN Web Docs][9])

**Server (Fly.io)**

* Host the Next.js app as a container; store board vocab, user profiles, and per-device calibration metadata (if you choose to sync). Use `fly launch` → `fly deploy`. **Do not stream camera to server.** ([Fly][10])

---

## 2) Major components & what each does

1. **TensorFlow.js (Face Landmarks Detection)**

   * Outputs: **3D landmarks** for face/eyes + **iris keypoints**; from iris size you can **estimate distance** to camera. We’ll compute **head pose** and a simple **depth drift** metric. **Does not** yield screen gaze by itself. ([npm][18], [GitHub][19])

2. **WebGazer.js**

   * Outputs: calibrated **gaze (x,y)** in viewport pixels; includes **calibration flow** patterns and **smoothing**. We’ll feed only **good frames** (based on MediaPipe quality gates) into WebGazer’s regression and pause it when pose/depth is out of range. ([GitHub][5], [webgazer.cs.brown.edu][6])

3. **UI Grid + Hit-test**

   * Pure DOM/canvas logic that checks whether `(x,y)` is inside a tile rect; **not Android-specific**—runs the same on desktop/mobile browsers. (This is just geometry in the browser.)

4. **Permissions & Camera**

   * Use `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }})`; must be **HTTPS**; start on user gesture (esp. iOS Safari). ([MDN Web Docs][1])

5. **Packaging & Deployment**

   * **Next.js** app; deploy to **Fly.io** with `flyctl`. Optionally add a **Service Worker** + **manifest** to make it a PWA. ([Next.js][11], [Fly][12], [MDN Web Docs][9])

---

## 3) Step-by-step plan (deliverable-oriented)

**Phase A — Scaffolding & DevOps**

1. Create a Next.js app (`create-next-app`, TypeScript). Add a `/gaze` page with a placeholder 3×3 grid. ([Next.js][13])
2. Add Fly.io config (`fly launch` to generate `fly.toml`), verify **Docker** build, deploy “hello world,” then wire staging/prod. ([Fly][10])
   **Acceptance:** app serves over HTTPS on Fly; grid renders across mobile/desktop.

**Phase B — Camera + Landmarks**
3\. Request camera permission (front camera). Render a small preview. On permission, start TensorFlow.js Face Landmarks Detection in a **Worker**; post back landmarks/pose/depth. ([MDN Web Docs][1], [npm][18])
4\. Implement **quality gates**: drop frames when no face, yaw/pitch over threshold, or depth deviates >N% from baseline. ([npm][18])
**Acceptance:** live pose/depth shown; “quality OK” indicator toggles correctly.

**Phase C — Gaze mapping (WebGazer)**
5\. Load WebGazer; implement **9-point calibration** (or leverage jsPsych’s WebGazer extension for a drop-in calibrator). Store calibration in `localStorage`. ([jsPsych][14])
6\. Feed only **quality-OK frames** to WebGazer; enable smoothing (Kalman/EMA). Expose a debug overlay with current gaze point. ([webgazer.cs.brown.edu][6])
**Acceptance:** moving eyes around moves a dot; calibration improves accuracy.

**Phase D — Grid interaction**
7\. Implement **hit-test** `(x,y)` → tile under gaze; add visible focus ring.
8\. Implement **dwell-to-select** with adjustable dwell (default 700 ms) and an animated progress ring.
9\. On selection, optionally speak the tile’s label via **Web Speech API** for immediate auditory feedback. ([MDN Web Docs][7])
**Acceptance:** user can select tiles reliably without touching the screen.

**Phase E — Robustness & UX polish**
10\. **Re-calibration prompts** when depth drifts or device rotates; one-tap “quick recal.” (Guide the child with large, high-contrast points.)
11\. **Performance**: move expensive work to a Worker, optionally use **OffscreenCanvas**; target ≥25 FPS on mid-range mobile. ([MDN Web Docs][15])
12\. **PWA**: add **manifest** + **service worker** (Workbox) so boards load offline; provide install banner and landscape lock if useful. ([MDN Web Docs][16], [Chrome for Developers][17])
**Acceptance:** smooth tracking, stable selections, installable PWA.

**Phase F — Data & settings**
13\. Add profile storage (local first; optional server sync): dwell time, grid size, tile set, TTS on/off, calibration snapshot.
14\. (Optional) caregiver dashboard to edit boards; **no video** leaves the device.

---

## 4) Functional requirements (acceptance criteria)

* Browser-only vision (no cloud inference); **no camera frames leave the device**.
* Works on **iOS Safari** and **Android Chrome**; prompts permission cleanly. ([MDN Web Docs][1])
* **Calibration** required once per device/orientation; persistent; quick recal supported.
* **Selection** via dwell with adjustable thresholds; visible focus & progress.
* **Quality gating** from TensorFlow.js pose/depth: pauses selection when out of range. ([npm][18])
* **Latency**: UI updates within 50 ms of new gaze sample; ≥25 FPS landmark inference on mid-range phones (optimize if needed with Workers/OffscreenCanvas). ([MDN Web Docs][8])
* **PWA**: manifest + service worker; offline cache of UI and boards. ([MDN Web Docs][9])

---

## 5) Non-functional requirements

* **Privacy**: Process all video locally; don’t log frames. Store only high-level events (tile selected, dwell time); give a clear privacy notice.
* **Accessibility**: large tiles, high contrast, adjustable dwell; optional **TTS** on selection. ([MDN Web Docs][7])
* **Maintainability**: keep TensorFlow.js and WebGazer modules swappable; unit tests for hit-test & dwell logic; feature-flag advanced features.

---

## 6) Implementation notes (concrete)

* **Packages**

  * `@tensorflow-models/face-landmarks-detection` (TensorFlow.js wrapper for face landmarks); use the latest stable version for web. ([npm][18], [GitHub][19])
  * `webgazer` (from the official repo build/artifacts). ([GitHub][5])
  * `workbox-build` or `workbox-window` for PWA caching. ([Chrome for Developers][17])

* **Pipelines**

  * **Worker** receives `ImageBitmap` frames; runs landmarks; posts `{pose, depth, iris, ts}` back. Use **OffscreenCanvas** for any preprocessing. ([MDN Web Docs][15])
  * **Main thread** runs WebGazer (or a thin wrapper) gated by quality; publishes `gaze{x,y}` to UI.
  * **Hit-test** via `element.getBoundingClientRect()` caches; update on resize/rotation.

* **Calibration**

  * Show 9 points; collect several frames per point while **pose & depth** are in bounds; train WebGazer regression; save to `localStorage`. You can also leverage **jsPsych’s WebGazer extension** for a ready-made flow. ([jsPsych][14])

* **Deployment**

  * `fly launch` to generate config; `fly deploy` to ship. Use a single **global** app, or regions near your users for static assets. ([Fly][10])

---

## 7) “Done” demo checklist

* ✅ Live gaze dot moves on page after calibration.
* ✅ Focus ring tracks to the correct tile ≥90% of the time on large tiles at arm’s length.
* ✅ Dwell selects with audible confirmation (TTS). ([MDN Web Docs][7])
* ✅ If child leans back/forward or turns head too far, selection pauses and a friendly “please face the screen” prompt appears (depth/pose gate). ([npm][18])
* ✅ App installs as a PWA; works offline with saved boards. ([MDN Web Docs][9])

---

## 8) Official documentation (for each major component)

* **WebGazer.js** (eye-gaze regression, calibration & smoothing)
  Official site and GitHub. ([webgazer.cs.brown.edu][6], [GitHub][5])

* **TensorFlow.js face-landmarks-detection model** (JS wrapper for face landmarks)
  NPM/GitHub documentation. ([npm][18], [GitHub][19])

* **TensorFlow\.js face-landmarks-detection model** (JS wrapper around MediaPipe models)
  NPM/GitHub documentation. ([npm][18], [GitHub][19])

* **jsPsych WebGazer extension** (optional drop-in calibrator)
  Official docs + NPM page. ([jsPsych][14], [npm][20])

* **Camera & WebRTC Media Capture** (`getUserMedia`)
  MDN reference and WebRTC “media devices” guide. ([MDN Web Docs][1], [WebRTC][21])

* **Web Workers & OffscreenCanvas** (performance)
  MDN overviews & examples. ([MDN Web Docs][8], [mdn.github.io][22])

* **Web Speech API (Text-to-Speech)**
  MDN overview & `SpeechSynthesis` reference. ([MDN Web Docs][7])

* **Next.js** (app framework)
  Official docs: Getting Started, App Router, Deploying. ([Next.js][23])

* **Fly.io** (hosting)
  Deploy, Next.js on Fly, Fly Launch overview. ([Fly][24])

* **PWA (Service Worker & Manifest)**
  MDN Service Worker + Manifest; Workbox docs. ([MDN Web Docs][9], [Chrome for Developers][17])

---

## 9) Stretch goals (if time allows)

* **Adaptive dwell** (shorter when confidence high, longer when low).
* **Blink or smile confirm** using landmarks. ([npm][18])
* **Caregiver dashboard** to edit boards; export/import profiles.
* **A/B evaluation** mode that logs target tile vs. selection latency (no video).


[1]: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia?utm_source=chatgpt.com "MediaDevices: getUserMedia() method - MDN - Mozilla"
[2]: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker?utm_source=chatgpt.com "Face landmark detection guide | Google AI Edge - Gemini API"
[3]: https://mediapipe.readthedocs.io/en/latest/solutions/face_mesh.html?utm_source=chatgpt.com "MediaPipe Face Mesh - Read the Docs"
[4]: https://research.google/blog/mediapipe-iris-real-time-iris-tracking-depth-estimation/?utm_source=chatgpt.com "MediaPipe Iris: Real-time Iris Tracking & Depth Estimation"
[5]: https://github.com/brownhci/WebGazer?utm_source=chatgpt.com "WebGazer.js: Scalable Webcam EyeTracking Using User ..."
[6]: https://webgazer.cs.brown.edu/?utm_source=chatgpt.com "WebGazer.js: Democratizing Webcam Eye Tracking on the ..."
[7]: https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API?utm_source=chatgpt.com "Web Speech API - MDN - Mozilla"
[8]: https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API?utm_source=chatgpt.com "Web Workers API - MDN - Mozilla"
[9]: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API?utm_source=chatgpt.com "Service Worker API - MDN - Mozilla"
[10]: https://fly.io/docs/reference/fly-launch/?utm_source=chatgpt.com "Fly Launch overview · Fly Docs"
[11]: https://nextjs.org/docs/app/getting-started/deploying?utm_source=chatgpt.com "Getting Started: Deploying"
[12]: https://fly.io/docs/js/frameworks/nextjs/?utm_source=chatgpt.com "Run a Next.js App"
[13]: https://nextjs.org/docs/app/getting-started/installation?utm_source=chatgpt.com "Getting Started: Installation - Next.js"
[14]: https://www.jspsych.org/v8/extensions/webgazer/?utm_source=chatgpt.com "webgazer"
[15]: https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas?utm_source=chatgpt.com "OffscreenCanvas - MDN - Mozilla"
[16]: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest?utm_source=chatgpt.com "Web application manifest - MDN - Mozilla"
[17]: https://developer.chrome.com/docs/workbox?utm_source=chatgpt.com "Workbox | Chrome for Developers"
[18]: https://www.npmjs.com/package/%40tensorflow-models/face-landmarks-detection?utm_source=chatgpt.com "tensorflow-models/face-landmarks-detection"
[19]: https://github.com/tensorflow/tfjs-models/tree/master/face-landmarks-detection?utm_source=chatgpt.com "tensorflow-models/face-landmarks-detection"
[20]: https://www.npmjs.com/package/%40jspsych/extension-webgazer?utm_source=chatgpt.com "jspsych/extension-webgazer"
[21]: https://webrtc.org/getting-started/media-devices?utm_source=chatgpt.com "Getting started with media devices"
[22]: https://mdn.github.io/dom-examples/web-workers/offscreen-canvas-worker/?utm_source=chatgpt.com "OffscreenCanvas API"
[23]: https://nextjs.org/docs/app/getting-started?utm_source=chatgpt.com "App Router: Getting Started - Next.js"
[24]: https://fly.io/docs/launch/deploy/?utm_source=chatgpt.com "Deploy an app · Fly Docs"
