<p align="center">
  <img src="icon.svg" width="84" height="84" alt="LiveLines logo" />
</p>

<h1 align="center">LiveLines</h1>

<p align="center">
  <strong>Zero-click, dark OLED concert companion</strong> — continuous song recognition, Apple Music–style auto-scrolling lyrics, live tempo resync, offline setlists, and shareable concert recaps.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/Capacitor-iOS%20%26%20Android-119EFF?style=flat-square&logo=capacitor&logoColor=white" alt="Capacitor iOS & Android" />
  <img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Tests-40%20passing-brightgreen?style=flat-square" alt="40 tests passing" />
</p>

---

## Features

- **Zero-Click Live Room & Concert Mode:** Auto-listens on open (when mic permission is granted) and switches into a **True-Black OLED full-screen Concert Mode** (`F` / `Esc`) with auto-fading controls and album-art glow.
- **Continuous Lyric Sync & Live Resync:** Auto-fetches synced lyrics from LRCLIB, auto-scrolls smoothly, compensates for recognition latency, and lets you nudge timing (`±0.5s` / `±1s`) or tap any lyric line to snap back in sync when a band changes tempo.
- **On-Device Audio Fingerprinting (Offline):** Import any song file in **Artist Library**—audio is fingerprinted locally in a Web Worker (`fingerprint-worker.js`) and stored in IndexedDB with zero cloud dependency.
- **Preferred Artists & Setlist Mode:** Save favorite artists (with live autocomplete & popular picks) to prioritize recognition accuracy, build offline concert setlists with automatic Wi-Fi pre-caching, and step through tracks with swipes or arrow keys.
- **Bring Your Own Key (BYOK):** Paste your own free-tier **AudD**, **ACRCloud**, **Gemini**, or **OpenRouter** key in **Settings** (stored locally on your device) or set them via `.env` on your server.
- **Concert Recaps & PNG Share Cards:** Automatically logs identified songs in order, lets you edit/reorder tracks, copy formatted setlists in 1 tap, generate AI recap summaries, and export PNG share cards.

---

## Quick Start (Local)

Requires **Node.js 20+** (zero npm dependencies for the web app and server):

```bash
git clone https://github.com/<your-username>/LiveLines.git
cd LiveLines
node server.mjs
```

Open **http://localhost:8765**.

*(Optional)* Copy `.env.example` to `.env` and export any keys you want preloaded on the server:

```bash
cp .env.example .env
```

---

## Mobile & Phone Install ($0)

### iPhone (Safari PWA — No $99 Developer Fee)
1. Deploy `node server.mjs` over **HTTPS** (e.g., Render, Railway, or Fly.io).
2. Open your `https://...` URL in **Safari on iPhone**.
3. Tap **Share → Add to Home Screen** — launches full-screen, supports mic capture & offline caching, and never expires.

### Android APK (Cloud Build or Local)
- **GitHub Actions:** Pushing to `main` automatically runs [android-apk.yml](.github/workflows/android-apk.yml) and produces a downloadable `LiveLines-debug-apk` artifact.
- **Local Android Studio:**
  ```bash
  cd mobile
  npm install && npm run sync && npm run android
  ```

---

## Tests

```bash
node --test tests/*.test.cjs
```

Runs 40 automated tests covering timed lyric parsing, continuous sync & deadband/EMA smoothing, BYOK headers, local audio fingerprinting, server security/CORS, and service worker caching.

---

## Privacy & Licensing

- All saved songs, lyrics, setlists, recaps, API keys, and audio fingerprints stay on your device (`localStorage` / `IndexedDB`).
- Optional online lookups use iTunes Search (artwork/artists), LRCLIB (synced lyrics), and whichever recognition/LLM provider you configure.
- Licensed under the [MIT License](LICENSE).
