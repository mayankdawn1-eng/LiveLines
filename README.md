# LiveLines

A concert companion with a live lyric view, on-device audio reference matching, artist library, ordered concert recaps and streaming links.

## Start

Run `node server.mjs` with Node.js 20 or later from this folder. Open http://localhost:8765. Microphone access requires permission and a secure browser context such as localhost or HTTPS.

## Recognize your songs locally

1. Open Artist library and choose Import audio reference.
2. Select an audio file you have permission to use, enter its title and artist, and optionally add timed lyrics using `[mm:ss] Line text`.
3. Start listening in Live Room and grant microphone access. The app compares short microphone excerpts with the fingerprints saved on this device. Two consecutive matches are required before a song switch.
4. Start a concert session to collect identified songs in order. Finish it to save the recap.

Imported audio is analyzed locally. Only fingerprints, song details and supplied lyrics are saved. This works offline after the app has been loaded and cached. Recognition is limited to imported reference recordings. Live arrangements, crowd noise, covers and recordings that differ from the reference can prevent a match. Studio lyric timing may drift during performances.

## Optional catalog recognition

For a broader catalog, configure an ACRCloud identification project and set `ACR_HOST`, `ACR_ACCESS_KEY` and `ACR_ACCESS_SECRET` in the server environment before starting the server. The host should omit the URL scheme. No credentials are included. Unmatched microphone excerpts may be sent to the configured server while listening. Service availability and costs depend on the provider and plan.

## AI recaps

The server supports OpenRouter's `openrouter/free` for optional recap captions. Set `OPENROUTER_API_KEY` in the server environment. If it is absent, the server can use Gemini Flash-Lite with `GEMINI_API_KEY`. Keys stay on the server and are excluded from this source archive. After saving a concert, choose Write AI recap to send the song titles and artists to the selected provider. This does not identify songs or retrieve lyrics. Free-tier availability and quotas depend on the provider.

## Mobile source

The `mobile/` folder contains Capacitor source projects for iOS and Android. Run `npm install` and `npm run sync` in that folder. Open the iOS project with Xcode or Android project with Android Studio to build for a device. No signed IPA or APK is included. Native microphone and locked-screen behavior have not been verified on a device. Reliable background listening requires additional native implementation and platform permissions.

For cloud recognition on a phone, host the recognition server over HTTPS and enter its address in Settings. A phone cannot reach the Mac through the phone's own localhost address.

## Checks and design

Run `node --test tests/*.test.cjs` for automated checks. These include local fingerprint matching with noisy synthetic excerpts, lyric timing, session behavior and server responses. Browser import was also checked with a synthetic audio file.

The editable design is [LiveLines — Concert Companion](https://www.figma.com/design/VVnzsT5otN9tRubiq26023/LiveLines-%E2%80%94-Concert-Companion). Use only lyrics and artwork you have permission to use.
