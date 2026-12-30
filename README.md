# صوت ديزاد — Sawt DZ

Mobile-first Arabic RTL (`dir="rtl"`) Speech-to-Speech & Text-to-Speech studio for Algerian Darja and Arabic, built with **React + TypeScript + Vite + Tailwind CSS** and packaged as a standalone **Capacitor Android APK**.

## Features

- **تحويل الصوت (Speech-to-Speech):** Live `MediaRecorder` capture with real-time Web Audio waveform visualizer, local audio upload (`.wav`, `.mp3`, `.m4a`), Algerian voice presets, offline DSP fallback, and Google Colab VoiceStudio `/v1/audio/conversions` bridge.
- **كتابة لصوت (Text-to-Speech):** Arabic/Algerian Darja editor with tone helper chips (`إعلاني حماسي`, `حكواتي هادئ`, `دارجة عادية`, `فصحى رسمية`), quick diacritics, speed slider (`0.75x–1.50x`), client-side Darja text pre-processor toggle, and Google Colab (`/v1/audio/speech`) + Cloud TTS (Gemini / OpenAI) support.
- **المكتبة والإعدادات (Library & Settings):** Offline-first IndexedDB audio clip library with playback, delete, and **"احفظ في الهاتف"** (`@capacitor/filesystem` on Android / `<a download>` on web), plus `@capacitor/preferences` settings persistence and connection testing.
- **Native Android Integration:** Hardware back-button tab navigation & double-press exit confirmation (`@capacitor/app`), dynamic Dark/Light `StatusBar`, and `SplashScreen`.

## Pinned Android Build Matrix

| Tool | Version |
| :--- | :--- |
| **Node.js** | `20` (LTS) |
| **Java JDK** | `17` (Temurin) |
| **Gradle** | `8.7` |
| **Android SDK** | `compileSdk 35`, `targetSdk 35`, `minSdk 24` |
| **Capacitor** | `6.x` (official `@capacitor/*` plugins only) |

## Local Development

```bash
npm ci
npm run dev
```

Run tests, typechecking, and production build:

```bash
npm run typecheck
npm test
npm run build
npx cap sync android
```

## Automated APK Builds (GitHub Actions)

Every push to `main` (or manual `workflow_dispatch`) runs `.github/workflows/build-apk.yml`, building `sawt-dz-debug.apk` and its `.sha256` checksum as workflow artifacts.

To also build a signed `sawt-dz-release.apk`, add these repository secrets in GitHub (**Settings → Secrets and variables → Actions**):

- `KEYSTORE_BASE64`: Base64-encoded `.keystore` / `.jks` file (`base64 -w 0 release.keystore`)
- `KEYSTORE_PASSWORD`: Keystore password
- `KEY_ALIAS`: Signing key alias
- `KEY_PASSWORD`: Signing key password
