# KVARA LOCK

Android-only security app for Android 15 and 16.

## MVP scope
- Native Android strong-biometric authentication through BiometricPrompt.
- On-device speech recognition for a spoken passphrase, when the device supports an on-device recognizer.
- Voice phrase is a passphrase check, not speaker/voiceprint identification. It can be replayed and must not be treated as strong biometric security.
- Cloudflare Worker API and D1 for device metadata and security-event metadata only.
- Fingerprint templates and voice audio are never uploaded.

## Structure
- android/ — native Kotlin + Jetpack Compose app.
- backend/ — Cloudflare Worker API and D1 schema.

## Cloudflare deployment
- Worker: `kvara-lock-api`
- API: `https://kvara-lock-api.kvaraglobal.workers.dev`
- D1 database: `kvara-lock-db` (EU jurisdiction)
- API stores device metadata and security-event metadata only. It does not receive fingerprint data, voice audio, or the spoken passphrase.

## Build
Open `android/` in Android Studio, allow Gradle sync, then run the app on an Android 15/16 device.
