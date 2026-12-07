package com.mteps.topik

import android.content.Context
import android.util.Base64
import fi.iki.elonen.NanoHTTPD
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.URI
import java.net.URLEncoder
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
                session.method == Method.POST && session.uri == "/api/provider-models" -> handleProviderModels(session)
                session.method == Method.POST && session.uri == "/api/provider-chat" -> handleProviderChat(session)
                session.method == Method.POST && session.uri == "/api/telegram-direct" -> handleTelegramDirect(session)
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

    private fun resolveProviderBaseUrl(provider: String, customBaseUrl: String): String? {
        return when (provider) {
            "gemini" -> "https://generativelanguage.googleapis.com/v1beta"
            "nvidia" -> NVIDIA_API_BASE_URL
            "openai" -> "https://api.openai.com/v1"
            "openrouter" -> "https://openrouter.ai/api/v1"
            "deepseek" -> "https://api.deepseek.com/v1"
            "groq" -> "https://api.groq.com/openai/v1"
            "anthropic" -> "https://api.anthropic.com/v1"
            "custom" -> sanitizeCustomBaseUrl(customBaseUrl)
            else -> null
        }
    }

    private fun sanitizeCustomBaseUrl(raw: String): String? {
        val trimmed = raw.trim().trimEnd('/')
        if (trimmed.isBlank()) return null
        val uri = try { URI(trimmed) } catch (_: Exception) { return null }
        if (!uri.scheme.equals("https", ignoreCase = true) || !uri.userInfo.isNullOrBlank()) return null
        val host = uri.host?.lowercase() ?: return null
        if (host == "localhost" || host == "metadata.google.internal" || host.endsWith(".local") || host.endsWith(".internal")) return null
        if (PRIVATE_HOST_PATTERN.containsMatchIn(host)) return null
        return trimmed
    }

    private fun isChatModel(id: String): Boolean {
        if (!PROVIDER_MODEL_PATTERN.matches(id)) return false
        val lower = id.lowercase()
        return NON_CHAT_MARKERS.none { lower.contains(it) }
    }

    private fun modelScore(id: String): List<Double> {
        val nums = Regex("\\d+(?:\\.\\d+)?").findAll(id).take(4).map { it.value.toDoubleOrNull() ?: 0.0 }.toMutableList()
        while (nums.size < 4) nums.add(0.0)
        return nums
    }

    private fun sortLatestModels(rawIds: List<String>): List<String> {
        return rawIds.map { it.trim() }
            .distinct()
            .filter { isChatModel(it) }
            .sortedWith { a, b ->
                val sa = modelScore(a)
                val sb = modelScore(b)
                var cmp = 0
                for (i in 0..3) {
                    if (sb[i] != sa[i]) {
                        cmp = sb[i].compareTo(sa[i])
                        break
                    }
                }
                if (cmp != 0) cmp else a.compareTo(b)
            }
    }

    private fun handleProviderModels(session: IHTTPSession): Response {
        val body = requestJson(session)
        val provider = body.optString("provider").trim()
        val apiKey = body.optString("apiKey").replace(Regex("[^\\x20-\\x7E]"), "").trim()
        val baseUrl = resolveProviderBaseUrl(provider, body.optString("baseUrl"))
            ?: return json(400, JSONObject().put("error", "Unsupported provider or invalid https:// base URL."))

        val url = when (provider) {
            "gemini" -> {
                if (apiKey.isBlank()) return json(400, JSONObject().put("error", "Enter your Gemini API key first."))
                "$baseUrl/models?pageSize=200"
            }
            "anthropic" -> {
                if (apiKey.isBlank()) return json(400, JSONObject().put("error", "Enter your Anthropic API key first."))
                "$baseUrl/models?limit=100"
            }
            else -> {
                if (provider !in listOf("nvidia", "openrouter") && apiKey.isBlank()) {
                    return json(400, JSONObject().put("error", "Enter your $provider API key first."))
                }
                "$baseUrl/models"
            }
        }

        val requestBuilder = Request.Builder().url(url).get()
        when (provider) {
            "gemini" -> requestBuilder.header("x-goog-api-key", apiKey)
            "anthropic" -> {
                requestBuilder.header("x-api-key", apiKey)
                requestBuilder.header("anthropic-version", "2023-06-01")
            }
            else -> if (apiKey.isNotBlank()) requestBuilder.header("Authorization", "Bearer $apiKey")
        }

        http.newCall(requestBuilder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                return json(response.code, JSONObject().put("error", "$provider model list failed (${response.code}): ${text.take(400)}"))
            }
            val parsed = JSONObject(text)
            val rawIds = mutableListOf<String>()
            if (provider == "gemini") {
                val arr = parsed.optJSONArray("models") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val methods = obj.optJSONArray("supportedGenerationMethods")
                    var supportsGen = methods == null
                    if (methods != null) {
                        for (m in 0 until methods.length()) {
                            if (methods.optString(m) == "generateContent") supportsGen = true
                        }
                    }
                    if (supportsGen) rawIds.add(obj.optString("name").removePrefix("models/"))
                }
            } else {
                val arr = parsed.optJSONArray("data") ?: parsed.optJSONArray("models") ?: JSONArray()
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val id = obj.optString("id").ifBlank { obj.optString("name") }
                    if (id.isNotBlank()) rawIds.add(id)
                }
            }
            val sorted = sortLatestModels(rawIds)
            val outModels = JSONArray()
            sorted.forEach { outModels.put(it) }
            return json(200, JSONObject()
                .put("provider", provider)
                .put("baseUrl", baseUrl)
                .put("models", outModels)
                .put("latestModel", sorted.firstOrNull() ?: ""))
        }
    }

    private fun handleProviderChat(session: IHTTPSession): Response {
        val body = requestJson(session)
        val provider = body.optString("provider").trim()
        val apiKey = body.optString("apiKey").replace(Regex("[^\\x20-\\x7E]"), "").trim()
        val model = body.optString("model").trim()
        val prompt = body.optString("prompt").trim()
        val systemPrompt = body.optString("systemPrompt").trim()
        val jsonMode = body.optBoolean("jsonMode", false)

        if (apiKey.isBlank()) return json(400, JSONObject().put("error", "Missing $provider API key."))
        if (prompt.isBlank()) return json(400, JSONObject().put("error", "Missing prompt."))
        if (!PROVIDER_MODEL_PATTERN.matches(model)) return json(400, JSONObject().put("error", "Invalid model ID."))
        val baseUrl = resolveProviderBaseUrl(provider, body.optString("baseUrl"))
            ?: return json(400, JSONObject().put("error", "Unsupported provider or invalid https:// base URL."))

        val req: Request = when (provider) {
            "gemini" -> {
                val encodedModel = URLEncoder.encode(model, "UTF-8").replace("+", "%20")
                val genCfg = JSONObject().put("temperature", if (jsonMode) 0.35 else 0.4)
                if (jsonMode) genCfg.put("responseMimeType", "application/json")
                val payload = JSONObject()
                    .put("contents", JSONArray().put(JSONObject().put("role", "user").put("parts", JSONArray().put(JSONObject().put("text", prompt)))))
                    .put("generationConfig", genCfg)
                if (systemPrompt.isNotBlank()) {
                    payload.put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", systemPrompt))))
                }
                Request.Builder()
                    .url("$baseUrl/models/$encodedModel:generateContent")
                    .header("x-goog-api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .post(payload.toString().toRequestBody("application/json".toMediaType()))
                    .build()
            }
            "anthropic" -> {
                val payload = JSONObject()
                    .put("model", model)
                    .put("max_tokens", 4096)
                    .put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", prompt)))
                if (systemPrompt.isNotBlank()) payload.put("system", systemPrompt)
                Request.Builder()
                    .url("$baseUrl/messages")
                    .header("x-api-key", apiKey)
                    .header("anthropic-version", "2023-06-01")
                    .header("Content-Type", "application/json")
                    .post(payload.toString().toRequestBody("application/json".toMediaType()))
                    .build()
            }
            else -> {
                val messages = JSONArray()
                if (systemPrompt.isNotBlank()) messages.put(JSONObject().put("role", "system").put("content", systemPrompt))
                messages.put(JSONObject().put("role", "user").put("content", prompt))
                val payload = JSONObject().put("model", model).put("messages", messages)
                if (jsonMode && provider in listOf("openai", "deepseek", "groq")) {
                    payload.put("response_format", JSONObject().put("type", "json_object"))
                }
                Request.Builder()
                    .url("$baseUrl/chat/completions")
                    .header("Authorization", "Bearer $apiKey")
                    .header("Content-Type", "application/json")
                    .post(payload.toString().toRequestBody("application/json".toMediaType()))
                    .build()
            }
        }

        http.newCall(req).execute().use { response ->
            val raw = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                return json(response.code, JSONObject().put("error", "$provider API failed (${response.code}): ${raw.take(500)}"))
            }
            val parsed = JSONObject(raw)
            val contentText = when (provider) {
                "gemini" -> {
                    val parts = parsed.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
                    val sb = StringBuilder()
                    if (parts != null) {
                        for (i in 0 until parts.length()) sb.append(parts.optJSONObject(i)?.optString("text").orEmpty())
                    }
                    sb.toString().trim()
                }
                "anthropic" -> {
                    val content = parsed.optJSONArray("content")
                    val sb = StringBuilder()
                    if (content != null) {
                        for (i in 0 until content.length()) {
                            val block = content.optJSONObject(i)
                            if (block?.optString("type") == "text") sb.append(block.optString("text"))
                        }
                    }
                    sb.toString().trim()
                }
                else -> parsed.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content").orEmpty().trim()
            }
            if (contentText.isBlank()) {
                return json(502, JSONObject().put("error", "$provider returned an empty response."))
            }
            return json(200, JSONObject()
                .put("provider", provider)
                .put("model", model)
                .put("text", contentText)
                .put("choices", JSONArray().put(JSONObject().put("message", JSONObject().put("content", contentText)))))
        }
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
            .put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", prompt)))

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
            val data = JSONObject(text).optJSONArray("data") ?: JSONArray()
            val models = JSONArray()
            for (index in 0 until data.length()) {
                val id = data.optJSONObject(index)?.optString("id").orEmpty()
                if (NVIDIA_MODEL_PATTERN.matches(id)) models.put(id)
            }
            return json(200, JSONObject().put("baseUrl", NVIDIA_API_BASE_URL).put("models", models))
        }
    }

    companion object {
        private const val NVIDIA_API_BASE_URL = "https://integrate.api.nvidia.com/v1"
        private const val DEFAULT_NVIDIA_MODEL = "google/gemma-4-31b-it"
        private val NVIDIA_MODEL_PATTERN = Regex("^[A-Za-z0-9._/-]{3,128}$")
        private val PROVIDER_MODEL_PATTERN = Regex("^[A-Za-z0-9._:/-]{2,140}$")
        private val PRIVATE_HOST_PATTERN = Regex("^(127\\.|10\\.|0\\.|169\\.254\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.|::1$|fc|fd|fe80)", RegexOption.IGNORE_CASE)
        private val NON_CHAT_MARKERS = listOf(
            "embed", "rerank", "translate", "tts", "whisper", "audio", "speech", "voice", "speaker",
            "safety", "guard", "moderation", "detector", "video", "sora", "dall-e", "imagen", "veo",
            "streampetr", "sparsedrive", "bevformer", "cosmos-transfer", "esm", "ising-calibration",
            "/bnr", "studiovoice", "muse-glimmer", "realtime", "transcribe"
        )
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

    private fun handleTelegramDirect(session: IHTTPSession): Response {
        val body = requestJson(session)
        val botToken = body.optString("botToken").trim()
        val chatId = body.optString("chatId").trim()
        val mode = if (body.optString("mode") == "quiz") "quiz" else "photo"
        if (!Regex("^\\d{6,16}:[A-Za-z0-9_-]{20,}$").matches(botToken)) {
            return json(400, JSONObject().put("error", "Invalid Telegram Bot Token. Save your bot token in Settings → Telegram first."))
        }
        if (chatId.isBlank()) {
            return json(400, JSONObject().put("error", "Missing Telegram Channel / Chat ID. Save your destination in Settings → Telegram first."))
        }

        val caption = body.optString("caption").take(1000)
        val audioRaw = body.optString("audioBase64").replace(Regex("^data:[^;]+;base64,"), "")
        var messageId = ""

        if (audioRaw.isNotBlank()) {
            val audioBytes = Base64.decode(audioRaw, Base64.DEFAULT)
            val filename = body.optString("audioFilename").ifBlank { "eps-topik-listening.wav" }
            val audioMulti = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("chat_id", chatId)
                .apply { if (caption.isNotBlank()) addFormDataPart("caption", caption) }
                .addFormDataPart("document", filename, audioBytes.toRequestBody("audio/wav".toMediaType()))
                .build()
            val req = Request.Builder().url("https://api.telegram.org/bot$botToken/sendDocument").post(audioMulti).build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                val parsed = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                if (!resp.isSuccessful || !parsed.optBoolean("ok", true)) {
                    return json(resp.code.coerceAtLeast(400), JSONObject().put("error", parsed.optString("description").ifBlank { "Telegram sendDocument failed (${resp.code})" }))
                }
                messageId = parsed.optJSONObject("result")?.optString("message_id").orEmpty()
            }
        }

        if (mode == "quiz") {
            val question = body.optString("questionText").trim().take(300)
            val passage = body.optString("passage").trim()
            val rawOptions = body.optJSONArray("options") ?: JSONArray()
            if (question.isBlank() || rawOptions.length() < 2) {
                return json(400, JSONObject().put("error", "Quiz poll requires a question and at least 2 options."))
            }
            val optionsArray = JSONArray()
            val limit = minOf(4, rawOptions.length())
            for (i in 0 until limit) {
                optionsArray.put(JSONObject().put("text", rawOptions.optString(i).trim().take(100)))
            }
            val correctIdx = body.optInt("correctOptionIndex", 0).coerceIn(0, limit - 1)
            val description = buildString {
                if (caption.isNotBlank()) append(caption)
                if (passage.isNotBlank()) {
                    if (isNotEmpty()) append("\n\n")
                    append(passage)
                }
            }.trim().take(1024)

            val payload = JSONObject()
                .put("chat_id", chatId)
                .put("question", question)
                .put("options", optionsArray)
                .put("type", "quiz")
                .put("correct_option_ids", JSONArray().put(correctIdx))
                .put("is_anonymous", true)
            if (description.isNotBlank()) payload.put("description", description)
            val explanation = body.optString("explanation").trim().take(200)
            if (explanation.isNotBlank()) payload.put("explanation", explanation)

            val req = Request.Builder()
                .url("https://api.telegram.org/bot$botToken/sendPoll")
                .post(payload.toString().toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                val parsed = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
                if (!resp.isSuccessful || !parsed.optBoolean("ok", true)) {
                    return json(resp.code.coerceAtLeast(400), JSONObject().put("error", parsed.optString("description").ifBlank { "Telegram sendPoll failed (${resp.code})" }))
                }
                val pollMsgId = parsed.optJSONObject("result")?.optString("message_id").orEmpty()
                if (pollMsgId.isNotBlank()) messageId = pollMsgId
            }
            return json(200, JSONObject().put("ok", true).put("messageId", messageId))
        }

        val imageRaw = body.optString("imageBase64").replace(Regex("^data:[^;]+;base64,"), "")
        if (imageRaw.isBlank()) {
            return json(400, JSONObject().put("error", "Missing imageBase64 for Main Template photo send."))
        }
        val imageBytes = Base64.decode(imageRaw, Base64.DEFAULT)
        val photoMulti = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("chat_id", chatId)
            .apply { if (caption.isNotBlank() && audioRaw.isBlank()) addFormDataPart("caption", caption) }
            .addFormDataPart("photo", "eps-topik.png", imageBytes.toRequestBody("image/png".toMediaType()))
            .build()
        val photoReq = Request.Builder().url("https://api.telegram.org/bot$botToken/sendPhoto").post(photoMulti).build()
        http.newCall(photoReq).execute().use { resp ->
            val raw = resp.body?.string().orEmpty()
            val parsed = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            if (!resp.isSuccessful || !parsed.optBoolean("ok", true)) {
                return json(resp.code.coerceAtLeast(400), JSONObject().put("error", parsed.optString("description").ifBlank { "Telegram sendPhoto failed (${resp.code})" }))
            }
            val photoMsgId = parsed.optJSONObject("result")?.optString("message_id").orEmpty()
            if (photoMsgId.isNotBlank()) messageId = photoMsgId
        }
        return json(200, JSONObject().put("ok", true).put("messageId", messageId))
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
