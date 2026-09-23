# MT EPS TOPIK Android

The Android app is now implemented as a real buildable project under `/android`.

## What is included

- Native Android WebView shell using application id `com.mteps.topik`.
- The current Vite/React application is bundled into the APK at build time; flashcard/output templates are unchanged.
- A localhost Android server at `127.0.0.1:38111` serves the bundled app so existing relative `/api/*` calls continue to work.
- Native Android equivalents for `/api/glm-chat` and `/api/generate-image` keep GLM/NVIDIA and Cloudflare generation available without Node.js on the phone.
- Supabase Edge/Auth calls remain HTTPS calls from the existing web application.
- `window.epsAndroid` updater bridge supports: check → APK download → SHA-256 verification → Android installer confirmation.
- Android 8+ `Install unknown apps` permission is requested only when an update needs to be installed.

## Builds

`.github/workflows/android-build.yml` builds:

- `MT-EPS-TOPIK-Android-v1.1.15-test.apk` with package `com.mteps.topik.dev`. Starting with v1.1.15, every test build uses the repository's development-only test certificate so later test APKs update in place. An older test build signed by an ephemeral CI certificate may require one uninstall before installing v1.1.15-test.
- A production release APK. It is signed automatically only when the permanent Android release signing secrets are configured in GitHub Actions; otherwise CI intentionally produces an unsigned release APK instead of inventing a new signing identity.

## Permanent release signing

To update an already-installed production Android APK without uninstalling it, Android requires both the same `applicationId` and the same signing certificate. The build expects these GitHub Actions secrets:

- `ANDROID_KEYSTORE_B64`
- `ANDROID_STORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The keystore and passwords must never be committed to the repository. If the old v1.1.0 signing key cannot be recovered, the production app must be installed once with a new permanent signing key; every later Android update can then use the verified in-app updater normally.

The committed `test-signing.jks` is intentionally limited to the `.dev` test package. It must never be used for the production `com.mteps.topik` build.

## Runtime update flow

`Check for Updates` → read `androidVersion/androidUrl/androidSha256` → download inside the app → verify SHA-256 → Android system install confirmation → replace app.

Only release assets under the public `myothuonion-ui/mt-eps-topik-releases` GitHub Releases path are accepted.
