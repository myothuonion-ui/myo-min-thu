package com.mteps.topik.updater

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

/**
 * Native updater bridge for the MT EPS TOPIK Android WebView shell.
 *
 * Attach it with:
 *   webView.addJavascriptInterface(EpsAndroidNative(this, webView), "EpsAndroidNative")
 *
 * The web app wraps this object as window.epsAndroid in services/androidNativeUpdater.ts.
 */
class EpsAndroidNative(
    private val activity: Activity,
    private val webView: WebView,
) {
    private val executor = Executors.newSingleThreadExecutor()

    companion object {
        private const val MANIFEST_URL = "https://raw.githubusercontent.com/myothuonion-ui/mt-eps-topik-releases/main/version.json"
        private val TRUSTED_RELEASE_PREFIXES = arrayOf(
            "https://github.com/myothuonion-ui/mt-eps-topik-releases/releases/download/",
            "https://raw.githubusercontent.com/myothuonion-ui/mt-eps-topik-releases/main/downloads/",
        )
    }

    @JavascriptInterface
    fun getVersion(): String {
        return try {
            val info = activity.packageManager.getPackageInfo(activity.packageName, 0)
            info.versionName ?: "0.0.0"
        } catch (_: Exception) {
            "0.0.0"
        }
    }

    @JavascriptInterface
    fun checkForUpdates(requestId: String) {
        executor.execute {
            try {
                val manifest = fetchManifest()
                val current = getVersion()
                val latest = manifest.optString("androidVersion", manifest.optString("version", current))
                val result = JSONObject()
                    .put("ok", true)
                    .put("platform", "android")
                    .put("current", current)
                    .put("latest", latest)
                    .put("available", isNewerVersion(latest, current))
                    .put("notes", manifest.optJSONArray("notes") ?: JSONArray())
                    .put("androidUrl", manifest.optString("androidUrl", ""))
                    .put("androidSha256", manifest.optString("androidSha256", ""))
                    .put("publishedAt", manifest.optString("publishedAt", ""))
                    .put("channel", manifest.optString("channel", "stable"))
                resolve(requestId, result)
            } catch (error: Exception) {
                resolve(requestId, JSONObject().put("ok", false).put("error", error.message ?: "Unable to check for updates."))
            }
        }
    }

    @JavascriptInterface
    fun installUpdate(requestId: String) {
        executor.execute {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !activity.packageManager.canRequestPackageInstalls()) {
                    activity.runOnUiThread {
                        val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}"))
                        activity.startActivity(intent)
                    }
                    resolve(
                        requestId,
                        JSONObject()
                            .put("ok", false)
                            .put("needsInstallPermission", true)
                            .put("error", "Allow 'Install unknown apps' for MT EPS TOPIK, then tap Update Now again."),
                    )
                    return@execute
                }

                val manifest = fetchManifest()
                val current = getVersion()
                val latest = manifest.optString("androidVersion", manifest.optString("version", current))
                if (!isNewerVersion(latest, current)) {
                    resolve(requestId, JSONObject().put("ok", true).put("available", false).put("current", current).put("latest", latest))
                    return@execute
                }

                val url = manifest.optString("androidUrl", "")
                val expectedSha = manifest.optString("androidSha256", "").trim().lowercase()
                require(TRUSTED_RELEASE_PREFIXES.any { prefix -> url.startsWith(prefix) }) { "Android update URL is not from the trusted release repository." }
                require(expectedSha.matches(Regex("^[a-f0-9]{64}$"))) { "The release manifest does not contain a valid Android SHA-256." }

                val updateDir = File(activity.cacheDir, "updates")
                updateDir.mkdirs()
                val apkFile = File(updateDir, "MT-EPS-TOPIK-Android-v$latest.apk")
                if (apkFile.exists()) apkFile.delete()

                val actualSha = downloadAndVerify(url, expectedSha, apkFile)
                emitProgress(JSONObject().put("stage", "installing").put("percent", 100).put("message", "Verified. Opening Android installer…"))
                openInstaller(apkFile)

                resolve(
                    requestId,
                    JSONObject()
                        .put("ok", true)
                        .put("available", true)
                        .put("started", true)
                        .put("latest", latest)
                        .put("verifiedSha256", actualSha),
                )
            } catch (error: Exception) {
                emitProgress(JSONObject().put("stage", "error").put("message", error.message ?: "Android update failed."))
                resolve(requestId, JSONObject().put("ok", false).put("error", error.message ?: "Android update failed."))
            }
        }
    }

    private fun fetchManifest(): JSONObject {
        val connection = (URL("$MANIFEST_URL?t=${System.currentTimeMillis()}").openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000
            readTimeout = 15000
            requestMethod = "GET"
            setRequestProperty("Cache-Control", "no-cache")
            instanceFollowRedirects = true
        }
        try {
            if (connection.responseCode !in 200..299) error("Update server returned ${connection.responseCode}")
            val text = connection.inputStream.bufferedReader().use { it.readText() }
            return JSONObject(text)
        } finally {
            connection.disconnect()
        }
    }

    private fun downloadAndVerify(url: String, expectedSha: String, target: File): String {
        emitProgress(JSONObject().put("stage", "downloading").put("percent", 0).put("message", "Downloading update…"))
        val connection = (URL(url).openConnection() as HttpURLConnection).apply {
            connectTimeout = 20000
            readTimeout = 60000
            requestMethod = "GET"
            instanceFollowRedirects = true
        }
        val digest = MessageDigest.getInstance("SHA-256")
        try {
            if (connection.responseCode !in 200..299) error("APK download failed (${connection.responseCode}).")
            val total = connection.contentLengthLong
            var downloaded = 0L
            connection.inputStream.use { input ->
                FileOutputStream(target).use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        val count = input.read(buffer)
                        if (count <= 0) break
                        output.write(buffer, 0, count)
                        digest.update(buffer, 0, count)
                        downloaded += count
                        val percent = if (total > 0) ((downloaded * 100) / total).toInt().coerceIn(0, 99) else -1
                        emitProgress(
                            JSONObject()
                                .put("stage", "downloading")
                                .put("percent", if (percent >= 0) percent else JSONObject.NULL)
                                .put("downloadedBytes", downloaded)
                                .put("totalBytes", if (total > 0) total else JSONObject.NULL)
                                .put("message", if (percent >= 0) "Downloading update… $percent%" else "Downloading update…"),
                        )
                    }
                }
            }
        } catch (error: Exception) {
            target.delete()
            throw error
        } finally {
            connection.disconnect()
        }

        emitProgress(JSONObject().put("stage", "verifying").put("percent", 100).put("message", "Verifying SHA-256…"))
        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        if (!actual.equals(expectedSha, ignoreCase = true)) {
            target.delete()
            error("APK verification failed. Expected $expectedSha, got $actual.")
        }
        return actual
    }

    private fun openInstaller(apkFile: File) {
        activity.runOnUiThread {
            val authority = "${activity.packageName}.update-provider"
            val uri = FileProvider.getUriForFile(activity, authority, apkFile)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            activity.startActivity(intent)
        }
    }

    private fun resolve(requestId: String, payload: JSONObject) {
        val js = "window.__epsAndroidUpdaterResolve && window.__epsAndroidUpdaterResolve(${JSONObject.quote(requestId)}, ${JSONObject.quote(payload.toString())});"
        activity.runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    private fun emitProgress(payload: JSONObject) {
        val js = "window.__epsAndroidUpdaterProgress && window.__epsAndroidUpdaterProgress(${JSONObject.quote(payload.toString())});"
        activity.runOnUiThread { webView.evaluateJavascript(js, null) }
    }

    private fun isNewerVersion(latest: String, current: String): Boolean {
        val left = latest.removePrefix("v").split('.').map { it.toIntOrNull() ?: 0 }
        val right = current.removePrefix("v").split('.').map { it.toIntOrNull() ?: 0 }
        val length = maxOf(left.size, right.size)
        repeat(length) { index ->
            val a = left.getOrElse(index) { 0 }
            val b = right.getOrElse(index) { 0 }
            if (a > b) return true
            if (a < b) return false
        }
        return false
    }
}
