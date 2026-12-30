package com.kvaraglobal.kvaralock

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec
import java.util.Locale

private val Bg = Color(0xFF090711)
private val Panel = Color(0xFF171126)
private val Purple = Color(0xFF9B5CFF)
private val Pink = Color(0xFFFF4FCB)

class MainActivity : ComponentActivity() {
    private var status by mutableStateOf("Your device security is ready to configure.")
    private var phrase by mutableStateOf("")
    private var isUnlocked by mutableStateOf(false)
    private var speechRecognizer: SpeechRecognizer? = null

    private val audioPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startVoiceRecognition()
        else status = "Microphone permission is required for voice passphrase."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        phrase = VoicePhraseStore.read(this)
        BackendClient.register(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                primary = Purple, secondary = Pink, background = Bg, surface = Panel
            )) {
                KvaraLockScreen(
                    status = status,
                    savedPhrase = phrase.isNotBlank(),
                    unlocked = isUnlocked,
                    onFingerprint = { authenticateFingerprint() },
                    onSetPhrase = { value ->
                        VoicePhraseStore.save(this, value)
                        phrase = value
                        status = "Voice passphrase saved on this device."
                    },
                    onVoice = {
                        if (phrase.isBlank()) status = "Set a voice passphrase first."
                        else if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) startVoiceRecognition()
                        else audioPermission.launch(Manifest.permission.RECORD_AUDIO)
                    },
                    onLock = { isUnlocked = false; status = "KVARA LOCK is locked." }
                )
            }
        }
    }

    private fun authenticateFingerprint() {
        val manager = BiometricManager.from(this)
        if (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
            status = "A strong fingerprint or biometric sensor is not enrolled or available."
            return
        }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    isUnlocked = true
                    BackendClient.logEvent(this@MainActivity, "fingerprint_success")
                    status = "Fingerprint verified on this device."
                }
                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    status = errString.toString()
                }
                override fun onAuthenticationFailed() {
                    BackendClient.logEvent(this@MainActivity, "fingerprint_failed")
                    status = "Fingerprint not recognized. Try again."
                }
            })
        val info = BiometricPrompt.PromptInfo.Builder()
            .setTitle("Unlock KVARA LOCK")
            .setSubtitle("Verify with your device fingerprint")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButtonText("Cancel")
            .build()
        prompt.authenticate(info)
    }

    private fun startVoiceRecognition() {
        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            status = "On-device speech recognition is unavailable on this device. Voice unlock is disabled."
            return
        }
        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
        val listener = object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { status = "Listening for your voice passphrase…" }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() {}
            override fun onError(error: Int) { BackendClient.logEvent(this@MainActivity, "voice_phrase_failed"); status = "Voice recognition failed. Try again." }
            override fun onResults(results: Bundle?) {
                val spoken = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                if (VoicePhraseStore.matches(this@MainActivity, spoken)) {
                    isUnlocked = true
                    BackendClient.logEvent(this@MainActivity, "voice_phrase_success")
                    status = "Voice passphrase recognized. Remember: this is not speaker verification."
                } else { BackendClient.logEvent(this@MainActivity, "voice_phrase_failed"); status = "Passphrase did not match." }
            }
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        }
        speechRecognizer?.setRecognitionListener(listener)
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        speechRecognizer?.startListening(intent)
    }

    override fun onDestroy() {
        speechRecognizer?.destroy()
        speechRecognizer = null
        super.onDestroy()
    }
}

private object VoicePhraseStore {
    private const val PREFS = "kvara_lock_secure"
    private const val SALT = "voice_salt"
    private const val HASH = "voice_hash"

    fun save(context: Context, raw: String) {
        val normalized = raw.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")
        if (normalized.length < 6) return
        val salt = ByteArray(16).also { SecureRandom().nextBytes(it) }
        val digest = derive(normalized, salt)
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(SALT, salt.joinToString("") { "%02x".format(it) })
            .putString(HASH, digest.joinToString("") { "%02x".format(it) }).apply()
    }

    fun read(context: Context): String = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        .getString(HASH, "").orEmpty()

    fun matches(context: Context, spoken: String): Boolean {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val saltHex = prefs.getString(SALT, null) ?: return false
        val expected = prefs.getString(HASH, null) ?: return false
        val salt = saltHex.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        val normalized = spoken.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")
        val actual = derive(normalized, salt)
        val expectedBytes = expected.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        return MessageDigest.isEqual(expectedBytes, actual)
    }

    private fun derive(value: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(value.toCharArray(), salt, 120_000, 256)
        return try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally {
            spec.clearPassword()
        }
    }
}

@Composable
private fun KvaraLockScreen(
    status: String,
    savedPhrase: Boolean,
    unlocked: Boolean,
    onFingerprint: () -> Unit,
    onSetPhrase: (String) -> Unit,
    onVoice: () -> Unit,
    onLock: () -> Unit
) {
    var phraseInput by remember { mutableStateOf("") }
    Surface(modifier = Modifier.fillMaxSize(), color = Bg) {
        Column(
            modifier = Modifier.fillMaxSize().padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center
        ) {
            Text("KVARA", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold, letterSpacing = 6.sp)
            Text("LOCK", color = Purple, fontSize = 42.sp, fontWeight = FontWeight.ExtraBold)
            Text("PERSONAL SECURITY", color = Color.LightGray, fontSize = 11.sp, letterSpacing = 3.sp)
            Spacer(Modifier.height(30.dp))
            Card(colors = CardDefaults.cardColors(containerColor = Panel), shape = RoundedCornerShape(24.dp)) {
                Column(Modifier.padding(22.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(if (unlocked) "ACCESS GRANTED" else "SECURE ACCESS", color = if (unlocked) Pink else Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(10.dp))
                    Text(status, color = Color(0xFFCAC3D8), fontSize = 13.sp)
                    Spacer(Modifier.height(20.dp))
                    Button(onClick = onFingerprint, modifier = Modifier.fillMaxWidth()) { Text("UNLOCK WITH FINGERPRINT") }
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(onClick = onVoice, modifier = Modifier.fillMaxWidth()) { Text("UNLOCK WITH VOICE") }
                    Spacer(Modifier.height(18.dp))
                    OutlinedTextField(
                        value = phraseInput,
                        onValueChange = { phraseInput = it },
                        label = { Text("Create voice passphrase (6+ characters)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { onSetPhrase(phraseInput); phraseInput = "" },
                        enabled = phraseInput.trim().length >= 6,
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(if (savedPhrase) "UPDATE VOICE PASSPHRASE" else "SAVE VOICE PASSPHRASE") }
                    if (unlocked) {
                        Spacer(Modifier.height(10.dp))
                        TextButton(onClick = onLock) { Text("LOCK AGAIN", color = Pink) }
                    }
                }
            }
            Spacer(Modifier.height(18.dp))
            Text("Voice phrase checks words, not speaker identity. Use fingerprint for stronger security.", color = Color.Gray, fontSize = 11.sp)
        }
    }
}
