package com.mteps.topik

import android.content.Context
import android.util.Base64
import fi.iki.elonen.NanoHTTPD
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.util.concurrent.TimeUnit

class LocalAppServer(
    private val context: Context,
    port: Int,
) : NanoHTTPD("127.0.0.1", port) {

    private val http = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .writeTimeout(90, TimeUnit.SECONDS)
        .followRedirects(true)
        .build()

    override fun serve(session: IHTTPSession): Response {
        return try {
            when {
                session.method == Method.GET && session.uri == "/api/health" -> json(200, JSONObject().put("ok", true).put("runtime", "android"))
                session.method == Method.POST && session.uri == "/api/nvidia-models" -> handleNvidiaModels(session)
                session.method == Method.POST && session.uri == "/api/glm-chat" -> handleGlm(session)
                session.method == Method.POST && session.uri == "/api/generate-image" -> handleCloudflare(session)
                else -> serveWebAsset(session.uri)
            }
        } catch (error: Exception) {
            json(500, JSONObject().put("error", error.message ?: "Internal Android server error"))
        }
    }

    private fun requestJson(session: IHTTPSession): JSONObject {
        val files = HashMap<String, String>()
        session.parseBody(files)
        val body = files["postData"].orEmpty()
        if (body.isBlank()) error("Missing JSON request body")
        return JSONObject(body)
    }

    private fun handleGlm(session: IHTTPSession): Response {
        val body = requestJson(session)
        val apiKey = body.optString("apiKey").trim()
        val prompt = body.optString("prompt").trim()
        val model = body.optString("model", DEFAULT_NVIDIA_MODEL).trim()
        if (apiKey.isBlank()) return json(400, JSONObject().put("error", "Missing Nvidia API Key"))
        if (prompt.isBlank()) return json(400, JSONObject().put("error", "Missing prompt"))
        if (!NVIDIA_MODEL_PATTERN.matches(model)) return json(400, JSONObject().put("error", "Invalid NVIDIA model ID"))

        val payload = JSONObject()
            .put("model", model)
            .put("messages", org.json.JSONArray().put(JSONObject().put("role", "user").put("content", prompt)))

        val request = Request.Builder()
            .url("$NVIDIA_API_BASE_URL/chat/completions")
            .header("Authorization", "Bearer $apiKey")
            .header("Content-Type", "application/json")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()

        http.newCall(request).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                return json(response.code, JSONObject().put("error", "Nvidia API Failed: ${response.code} $text"))
            }
            return newFixedLengthResponse(Response.Status.OK, "application/json; charset=utf-8", text)
        }
    }

    private fun handleNvidiaModels(session: IHTTPSession): Response {
        val body = requestJson(session)
        val apiKey = body.optString("apiKey").trim()
        val request = Request.Builder()
            .url("$NVIDIA_API_BASE_URL/models")
            .apply { if (apiKey.isNotBlank()) header("Authorization", "Bearer $apiKey") }
            .get()
            .build()

        http.newCall(request).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) return json(response.code, JSONObject().put("error", "NVIDIA model list failed: ${response.code} $text"))
            val data = JSONObject(text).optJSONArray("data") ?: org.json.JSONArray()
            val models = org.json.JSONArray()
            for (index in 0 until data.length()) {
                val id = data.optJSONObject(index)?.optString("id").orEmpty()
                if (NVIDIA_MODEL_PATTERN.matches(id)) models.put(id)
            }
            return json(200, JSONObject().put("baseUrl", NVIDIA_API_BASE_URL).put("models", models))
        }
    }

    companion object {
        private const val NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1"
        private const val DEFAULT_NVIDIA_MODEL = "nvidia/nemotron-3-super-120b-a12b"
        private val NVIDIA_MODEL_PATTERN = Regex("^[A-Za-z0-9._/-]{3,128}$")
    }

    private fun handleCloudflare(session: IHTTPSession): Response {
        val body = requestJson(session)
        val prompt = body.optString("prompt").trim()
        val accountId = body.optString("accountId").trim()
        val apiToken = body.optString("apiToken").trim()
        val imageBase64 = body.optString("imageBase64").trim()

        if (prompt.isBlank()) return json(400, JSONObject().put("error", "Missing prompt"))
        if (accountId.isBlank() || apiToken.isBlank()) {
            return json(400, JSONObject().put("error", "Missing Cloudflare Account ID or API Token"))
        }

        val models = listOf(
            "@cf/black-forest-labs/flux-2-klein-4b",
            "@cf/black-forest-labs/flux-1-schnell",
        )
        var lastError = "Cloudflare image generation failed"

        for (model in models) {
            val multipart = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("prompt", prompt)
                .addFormDataPart("width", "1024")
                .addFormDataPart("height", "1024")

            if (imageBase64.isNotBlank()) {
                val decoded = Base64.decode(imageBase64, Base64.DEFAULT)
                multipart.addFormDataPart("input_image_0", "image.png", decoded.toRequestBody("image/png".toMediaType()))
            }

            val request = Request.Builder()
                .url("https://api.cloudflare.com/client/v4/accounts/$accountId/ai/run/$model")
                .header("Authorization", "Bearer $apiToken")
                .post(multipart.build())
                .build()

            http.newCall(request).execute().use { response ->
                val bytes = response.body?.bytes() ?: ByteArray(0)
                if (!response.isSuccessful) {
                    lastError = "Cloudflare API failed (${response.code}) on $model: ${bytes.toString(Charsets.UTF_8)}"
                    return@use
                }

                val contentType = response.header("content-type").orEmpty()
                if (contentType.contains("application/json", ignoreCase = true)) {
                    val parsed = JSONObject(bytes.toString(Charsets.UTF_8))
                    val result = parsed.optJSONObject("result")
                    val image = result?.optString("image").orEmpty()
                    if (parsed.optBoolean("success") && image.isNotBlank()) {
                        return json(200, JSONObject().put("image", image))
                    }
                    lastError = "Invalid Cloudflare JSON response: $parsed"
                    return@use
                }

                if (bytes.isNotEmpty()) {
                    return json(200, JSONObject().put("image", Base64.encodeToString(bytes, Base64.NO_WRAP)))
                }
            }
        }

        return json(502, JSONObject().put("error", lastError))
    }

    private fun serveWebAsset(rawUri: String): Response {
        val clean = rawUri.substringBefore('?').removePrefix("/")
        if (clean.contains("..")) return newFixedLengthResponse(Response.Status.FORBIDDEN, "text/plain", "Forbidden")

        val relative = if (clean.isBlank()) "index.html" else clean
        val direct = readAsset("web/$relative")
        if (direct != null) return binaryResponse(relative, direct)

        val fallback = readAsset("web/index.html") ?: return newFixedLengthResponse(Response.Status.NOT_FOUND, "text/plain", "Android web bundle is missing")
        return binaryResponse("index.html", fallback)
    }

    private fun readAsset(path: String): ByteArray? = try {
        context.assets.open(path).use { it.readBytes() }
    } catch (_: Exception) {
        null
    }

    private fun binaryResponse(path: String, bytes: ByteArray): Response {
        val mime = when {
            path.endsWith(".html", true) -> "text/html; charset=utf-8"
            path.endsWith(".js", true) -> "application/javascript; charset=utf-8"
            path.endsWith(".css", true) -> "text/css; charset=utf-8"
            path.endsWith(".json", true) -> "application/json; charset=utf-8"
            path.endsWith(".svg", true) -> "image/svg+xml"
            path.endsWith(".png", true) -> "image/png"
            path.endsWith(".jpg", true) || path.endsWith(".jpeg", true) -> "image/jpeg"
            path.endsWith(".webp", true) -> "image/webp"
            path.endsWith(".woff2", true) -> "font/woff2"
            else -> "application/octet-stream"
        }
        return newFixedLengthResponse(Response.Status.OK, mime, ByteArrayInputStream(bytes), bytes.size.toLong()).apply {
            addHeader("Cache-Control", if (path == "index.html") "no-cache" else "public, max-age=31536000, immutable")
        }
    }

    private fun json(status: Int, body: JSONObject): Response {
        val responseStatus = when (status) {
            200 -> Response.Status.OK
            400 -> Response.Status.BAD_REQUEST
            401 -> Response.Status.UNAUTHORIZED
            403 -> Response.Status.FORBIDDEN
            404 -> Response.Status.NOT_FOUND
            else -> Response.Status.INTERNAL_ERROR
        }
        return newFixedLengthResponse(responseStatus, "application/json; charset=utf-8", body.toString())
    }
}
