<p align="center">
  <a href="https://github.com/mayankdawn1-eng/LiveLines">
    <img src="icon.svg" width="88" height="88" alt="LiveLines logo" />
  </a>
</p>

<h1 align="center">LiveLines</h1>

<p align="center">
  <strong>Zero-click, dark-OLED concert companion.</strong><br />
  Live song recognition, Apple Music–style auto-scrolling lyrics, tempo resync, offline setlists, and shareable concert recaps.
</p>

<p align="center">
  <a href="#quick-start"><b>Quick Start</b></a> ·
  <a href="#install-on-your-phone-0">iOS &amp; Android ($0)</a> ·
  <a href="#byok--environment-variables">BYOK &amp; API Keys</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/ci.yml">
    <img src="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI Status" />
  </a>
  <a href="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/android-apk.yml">
    <img src="https://github.com/mayankdawn1-eng/LiveLines/actions/workflows/android-apk.yml/badge.svg?branch=main" alt="Android APK Build" />
  </a>
  <a href="https://nodejs.org/">
    <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat&logo=nodedotjs&logoColor=white" alt="Node.js 20+" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat" alt="MIT License" />
  </a>
  <a href="CONTRIBUTING.md">
    <img src="https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat" alt="PRs Welcome" />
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

### iPhone (Safari PWA — No $99 Developer Fee)
1. Deploy `node server.mjs` over **HTTPS** (e.g. [Render](https://render.com), [Railway](https://railway.app), or [Fly.io](https://fly.io) free tier).
2. Open your `https://...` URL in **Safari on iPhone**.
3. Tap **Share → Add to Home Screen** — runs full-screen with mic capture and offline caching, and never expires.

### Android APK (GitHub Actions or Local)
- **Download from GitHub Actions:** Every push to `main` runs [Build Android APK](.github/workflows/android-apk.yml) and uploads a `LiveLines-debug-apk` artifact.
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
- `Space` — Start / pause listening
- `F` / `Esc` — Toggle True-Black OLED Concert Mode
- `←` / `→` (or horizontal swipe) — Previous / next setlist track
- `↑` / `↓` — Nudge lyric sync timing

### API Routes (`server.mjs`)
- `GET /api/health` — Server status &amp; configured provider flags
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
