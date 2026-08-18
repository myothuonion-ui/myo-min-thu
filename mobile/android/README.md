# MT EPS TOPIK Android updater

This directory contains the native verified-APK updater bridge that matches the web UI updater contract (`window.epsAndroid`).

## Required integration into the existing Android shell

1. Copy `EpsAndroidNative.kt` into the existing Android app module and update its Kotlin package line to the app's real namespace if needed.
2. Attach it to the existing WebView after JavaScript is enabled:

```kotlin
webView.settings.javaScriptEnabled = true
webView.addJavascriptInterface(EpsAndroidNative(this, webView), "EpsAndroidNative")
```

3. Merge `AndroidManifest.updater.xml` into the app manifest.
4. Copy `update_file_paths.xml` to `app/src/main/res/xml/update_file_paths.xml`.
5. Keep the same Android `applicationId` and the same permanent release keystore that signed v1.1.0. Android will reject an update APK if either identity changes.
6. Build the release APK, calculate SHA-256, upload it to the public `mt-eps-topik-releases` GitHub Release, then update `version.json` fields `androidVersion`, `androidUrl`, and `androidSha256`.

## Runtime flow

`Check for Updates` → reads `androidVersion` from the shared manifest → `Update Now` → downloads the APK inside the app → SHA-256 verification → Android system installer confirmation → replace installed app.

Android does not allow a normal sideloaded app to silently replace itself. On Android 8+ the user may need to enable **Install unknown apps** for MT EPS TOPIK once. The bridge opens that system screen when required.

## Security rules

- Only release assets under `https://github.com/myothuonion-ui/mt-eps-topik-releases/releases/download/` are accepted.
- Installation is blocked if `androidSha256` is missing, malformed, or does not match the downloaded APK.
- Never commit the Android release keystore, keystore password, API keys, or signing secrets.
