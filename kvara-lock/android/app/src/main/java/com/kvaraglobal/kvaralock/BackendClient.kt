package com.kvaraglobal.kvaralock

import android.content.Context
import android.os.Build
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

object BackendClient {
    private const val BASE_URL = "https://kvara-lock-api.kvaraglobal.workers.dev"
    private const val PREFS = "kvara_lock_device"
    private const val DEVICE_ID = "device_id"
    private val executor = Executors.newSingleThreadExecutor()

    private fun deviceId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val existing = prefs.getString(DEVICE_ID, null)
        if (existing != null) return existing
        val created = UUID.randomUUID().toString()
        prefs.edit().putString(DEVICE_ID, created).apply()
        return created
    }

    fun register(context: Context) {
        val appContext = context.applicationContext
        executor.execute {
            post("/v1/devices", JSONObject().apply {
                put("device_id", deviceId(appContext))
                put("device_name", Build.MODEL ?: "Android device")
            })
            post("/v1/events", JSONObject().apply {
                put("device_id", deviceId(appContext))
                put("event_type", "app_opened")
            })
        }
    }

    fun logEvent(context: Context, eventType: String) {
        val appContext = context.applicationContext
        executor.execute {
            post("/v1/events", JSONObject().apply {
                put("device_id", deviceId(appContext))
                put("event_type", eventType)
            })
        }
    }

    private fun post(path: String, body: JSONObject) {
        var connection: HttpURLConnection? = null
        try {
            connection = (URL(BASE_URL + path).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            connection.inputStream.close()
        } catch (_: Exception) {
            // Backend is optional for local unlock; never block authentication on network failure.
        } finally {
            connection?.disconnect()
        }
    }
}
