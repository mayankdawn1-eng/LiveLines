<p align="center">
  <a href="https://github.com/mayankdawn1-eng/LiveLines">
    <img src="logo.png" width="88" height="88" alt="LiveLines logo" />
  </a>
</p>

<h1 align="center">LiveLines</h1>

<p align="center">
  <strong>Zero-click, dark-OLED concert companion.</strong><br />
  Live song recognition, Apple Music–style auto-scrolling lyrics, tempo resync, offline setlists, and shareable concert recaps.
</p>

<p align="center">
  <a href="https://mayankdawn1-eng.github.io/LiveLines/"><b>Try Live Demo</b></a> ·
  <a href="https://mayankdawn1-eng.github.io/LiveLines/promo.html"><b>15s Motion Promo</b></a> ·
  <a href="https://github.com/mayankdawn1-eng/LiveLines/releases/latest"><b>Download Android APK</b></a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#install-on-your-phone-0">iOS &amp; Android ($0)</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://mayankdawn1-eng.github.io/LiveLines/">
    <img src="https://img.shields.io/website?url=https%3A%2F%2Fmayankdawn1-eng.github.io%2FLiveLines%2F&label=Live%20Web%20App&style=flat" alt="Live Web App" />
  </a>
  <a href="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/ci.yml">
    <img src="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI Status" />
  </a>
  <a href="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/android-apk.yml">
    <img src="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/android-apk.yml/badge.svg?branch=main" alt="Android APK Build" />
  </a>
  <a href="https://github.com/mayankdawn1-eng/LiveLines/releases/latest">
    <img src="https://img.shields.io/badge/Android-APK%20Release-3DDC84?style=flat&logo=android&logoColor=white" alt="Android APK Release" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat" alt="MIT License" />
  </a>
</p>

---

> **Why LiveLines?** Concerts are loud, dark, and bands change tempo live. LiveLines opens straight into a true-black `#000` OLED lyric stage, locks onto what's playing (online or offline), and lets you nudge or tap any line to stay in sync.

## Features

- ⚡ **Zero-Click Live Room** — Auto-listens on launch (with mic permission) and adapts to live rooms with latency-compensated continuous sync.
- 🖤 **True-Black OLED Concert Mode** — Full-screen (`F` / `Esc`) stage with auto-fading controls, album-art ambient glow, and centered active-line focus.
- 🎚️ **Live Tempo Resync** — Band playing faster or slower? Nudge timing (`±0.5s` / `±1s`) or tap any lyric line to snap immediately.
- 📴 **Offline Audio Fingerprinting** — Import songs in **Artist Library**; audio is fingerprinted locally in a Web Worker (`fingerprint-worker.js`) and stored in IndexedDB.
- 🎤 **Preferred Artists & Smart Setlists** — Save favorite artists (live autocomplete + quick picks), pre-cache setlists over Wi-Fi, and navigate tracks via swipes or arrow keys.
- 🔑 **Bring Your Own Key (BYOK)** — Zero lock-in: paste free-tier **AudD**, **ACRCloud**, **Gemini**, or **OpenRouter** keys in **Settings** (saved locally on device) or `.env`.
- 📸 **Concert Recaps & Share Cards** — Auto-logs played tracks in order, supports 1-tap `Copy setlist`, AI recap summaries, and PNG share cards.

---

## Quick Start

Requires **Node.js 20+** — the web app and server have **zero npm dependencies**.

```bash
git clone https://github.com/mayankdawn1-eng/LiveLines.git
cd LiveLines
node server.mjs
```

Open **http://localhost:8765**.

*(Optional)* Preload server-side API keys via `.env`:

```bash
cp .env.example .env
```

---

## Install on Your Phone ($0)

### iPhone / iPad (Safari PWA — No $99 Apple Developer Fee)
1. Open the live HTTPS website in **Safari**: **https://mayankdawn1-eng.github.io/LiveLines/**
2. Tap **Share → Add to Home Screen**.
3. Launches full-screen with mic capture, local audio fingerprinting, synced lyrics, and offline caching — and never expires.

> *Why not an `.ipa` download?* Apple blocks installing unsigned `.ipa` files without either a \$99/yr Apple Developer account or 7-day re-signing via AltStore/Sideloadly. The Capacitor Xcode project is included under `mobile/ios/` if you want to build with Xcode.

### Android APK (1-Click Download or Local Build)
- **Direct APK Download:** Grab **`LiveLines-debug.apk`** from [**Releases → Latest**](https://github.com/mayankdawn1-eng/LiveLines/releases/latest) (built automatically by [Build Android APK](.github/workflows/android-apk.yml)).
- **Build locally with Capacitor:**
  ```bash
  cd mobile
  npm install && npm run sync && npm run android
  ```

---

## BYOK & Environment Variables

Keys can be entered directly in the in-app **Settings** panel (stored in `localStorage`) or configured on the server via `.env` (see [`.env.example`](.env.example)):

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | AI recap summaries, setlist predictions & experimental audio fallback |
| `AUDD_API_TOKEN` | Cloud song recognition |
| `ACR_HOST`, `ACR_ACCESS_KEY`, `ACR_ACCESS_SECRET` | ACRCloud song recognition |
| `OPENROUTER_API_KEY` | Alternative LLM provider for recaps |

<details>
<summary><b>Keyboard Shortcuts &amp; Server API Endpoints</b></summary>

### Keyboard &amp; Gesture Shortcuts
- `Space` — Play / pause lyric preview (on demo or saved tracks)
- `F` / `Esc` — Toggle True-Black OLED Concert Mode
- `←` / `→` (or horizontal swipe) — Previous / next setlist track
- `↑` / `↓` — Nudge lyric sync timing

### API Routes (`server.mjs`)
- `GET /api/status` — Server status &amp; configured provider flags
- `GET /api/artists?q=...` — Artist autocomplete via iTunes Search
- `GET /api/lyrics?artist=...&title=...` — Synced LRC &amp; plain lyrics via LRCLIB
- `GET /api/artwork?artist=...&title=...` — Album artwork lookup
- `POST /api/recognize` — Song recognition (AudD / ACRCloud / Gemini fallback)
- `POST /api/predict-setlist` — Predicted concert setlist
- `POST /api/recap-summary` — AI-generated concert recap

</details>

---

## Architecture

```text
LiveLines/
├── index.html             # Single-page dark-OLED UI shell
├── style.css              # Liquid-glass + true-black #000 concert styling
├── app.js                 # Audio capture, sync engine, setlists, recaps & BYOK
├── fingerprint-worker.js  # Off-thread Web Worker for local audio fingerprinting
├── sw.js                  # Service Worker for offline PWA caching
├── server.mjs             # Zero-dependency Node.js HTTP server & API proxy
├── mobile/                # Capacitor iOS & Android project + sync-web.mjs
└── tests/                 # 40 Node test-runner specs (unit, sync, API & SW)
```

---

## Tests

```bash
node --test tests/*.test.cjs
```

Runs **40 automated tests** covering LRC parsing, continuous sync & deadband/EMA smoothing, BYOK headers, local audio fingerprinting, CORS/security headers, and service worker caching.

---

## Privacy & License

- Saved songs, lyrics, setlists, recaps, API keys, and audio fingerprints stay on your device (`localStorage` / `IndexedDB`).
- Online lookups only contact iTunes Search (artwork/artists), LRCLIB (lyrics), and whichever recognition/LLM provider you choose to configure.
- Licensed under the [MIT License](LICENSE). Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md).
