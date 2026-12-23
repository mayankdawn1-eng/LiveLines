# Contributing to LiveLines

Thank you for helping improve **LiveLines**!

## Development Setup

Requirements: **Node.js 20+** (no `npm install` needed for the core web app and server).

```bash
git clone https://github.com/mayankdawn1-eng/LiveLines.git
cd LiveLines
node server.mjs
```

Open `http://localhost:8765`.

## Running Tests

Always run the full test suite before opening a pull request:

```bash
node --test tests/*.test.cjs
```

## Syncing Mobile Assets

If you modify any web file (`index.html`, `style.css`, `app.js`, `fingerprint.js`, `fingerprint-worker.js`, `local-catalog.js`, `cover.svg`, `icon.svg`, `manifest.webmanifest`, `sw.js`), sync the Capacitor public folders before committing:

```bash
node mobile/sync-web.mjs
```

## Pull Request Guidelines

1. Keep changes focused and well-tested (`node --test tests/*.test.cjs` must pass).
2. Never commit `.env` files, API keys, or local paths.
3. Follow the existing zero-dependency vanilla JS / Node.js style in the web app and `server.mjs`.
