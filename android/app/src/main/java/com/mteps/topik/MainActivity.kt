package com.mteps.topik

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private var localServer: LocalAppServer? = null

    companion object {
        private const val LOCAL_PORT = 38111
        private const val LOCAL_ORIGIN = "http://127.0.0.1:$LOCAL_PORT"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        localServer = LocalAppServer(this, LOCAL_PORT).also { it.start(5000, false) }
        val versionName = try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "0.0.0"
        } catch (_: Exception) {
            "0.0.0"
        }

        webView = WebView(this).apply {
            setBackgroundColor(Color.rgb(245, 247, 251))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.userAgentString = "${settings.userAgentString} MT-EPS-TOPIK-Android/$versionName"
            addJavascriptInterface(EpsAndroidNative(this@MainActivity, this), "EpsAndroidNative")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val url = request?.url?.toString().orEmpty()
                    if (url.startsWith(LOCAL_ORIGIN)) return false
                    if (url.startsWith("https://") || url.startsWith("http://")) {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                        return true
                    }
                    return false
                }
            }
        }

        setContentView(webView)
        webView.loadUrl(LOCAL_ORIGIN)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("EpsAndroidNative")
            webView.destroy()
        }
        localServer?.stop()
        localServer = null
        super.onDestroy()
    }
}
