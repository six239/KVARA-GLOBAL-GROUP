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
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Locale
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

private val Black = Color(0xFF050505)
private val CardBlack = Color(0xFF111111)
private val Raised = Color(0xFF1B1B1B)
private val White = Color(0xFFF5F5F5)
private val Muted = Color(0xFF9A9A9A)
private val Border = Color(0xFF383838)

private enum class AuthChoice(val label: String) {
    FINGERPRINT("Fingerprint"),
    VOICE("Voice"),
    BOTH("Fingerprint + Voice")
}

class MainActivity : ComponentActivity() {
    private var status by mutableStateOf("Choose how you want to protect KVARA LOCK.")
    private var phraseHash by mutableStateOf("")
    private var unlocked by mutableStateOf(false)
    private var choice by mutableStateOf<AuthChoice?>(null)
    private var setupDone by mutableStateOf(false)
    private var speechRecognizer: SpeechRecognizer? = null

    private val audioPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startVoiceRecognition()
        else status = "Microphone permission is needed for voice passphrase recognition."
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        choice = AuthSettings.read(this)
        setupDone = choice != null
        phraseHash = VoicePhraseStore.read(this)
        BackendClient.register(this)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(
                primary = White, onPrimary = Black, secondary = Muted,
                background = Black, surface = CardBlack, onSurface = White
            )) {
                KvaraLockScreen(
                    setupDone = setupDone,
                    choice = choice,
                    status = status,
                    hasPhrase = phraseHash.isNotBlank(),
                    unlocked = unlocked,
                    onChoose = { selected ->
                        choice = selected
                        AuthSettings.save(this, selected)
                        setupDone = true
                        status = if (selected == AuthChoice.VOICE || selected == AuthChoice.BOTH) {
                            "Authentication method saved. Set your voice passphrase below."
                        } else "Fingerprint authentication selected."
                    },
                    onChangeChoice = {
                        setupDone = false
                        unlocked = false
                        status = "Choose your preferred authentication method."
                    },
                    onFingerprint = { authenticateFingerprint() },
                    onSetPhrase = { value ->
                        VoicePhraseStore.save(this, value)
                        phraseHash = VoicePhraseStore.read(this)
                        status = "Voice passphrase saved on this device."
                    },
                    onVoice = {
                        if (phraseHash.isBlank()) status = "Set a voice passphrase first."
                        else if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) startVoiceRecognition()
                        else audioPermission.launch(Manifest.permission.RECORD_AUDIO)
                    },
                    onLock = { unlocked = false; status = "KVARA LOCK is protected." }
                )
            }
        }
    }

    private fun authenticateFingerprint() {
        val manager = BiometricManager.from(this)
        if (manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) != BiometricManager.BIOMETRIC_SUCCESS) {
            status = "A compatible enrolled biometric sensor is not available."
            return
        }
        val prompt = BiometricPrompt(this, ContextCompat.getMainExecutor(this),
            object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    unlocked = true
                    BackendClient.logEvent(this@MainActivity, "fingerprint_success")
                    status = "Fingerprint verified by Android."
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
            .setSubtitle("Verify using your device biometric")
            .setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            .setNegativeButtonText("Cancel")
            .build()
        prompt.authenticate(info)
    }

    private fun startVoiceRecognition() {
        if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(this)) {
            status = "On-device speech recognition is unavailable. Voice unlock cannot start."
            return
        }
        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(this)
        speechRecognizer?.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { status = "Listening. Say your saved passphrase." }
            override fun onBeginningOfSpeech() {}
            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}
            override fun onEndOfSpeech() { status = "Checking passphrase…" }
            override fun onError(error: Int) {
                BackendClient.logEvent(this@MainActivity, "voice_phrase_failed")
                status = "Voice recognition failed. Please try again."
            }
            override fun onResults(results: Bundle?) {
                val spoken = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                if (VoicePhraseStore.matches(this@MainActivity, spoken)) {
                    unlocked = true
                    BackendClient.logEvent(this@MainActivity, "voice_phrase_success")
                    status = "Passphrase recognized. This checks words, not speaker identity."
                } else {
                    BackendClient.logEvent(this@MainActivity, "voice_phrase_failed")
                    status = "Passphrase did not match."
                }
            }
            override fun onPartialResults(partialResults: Bundle?) {}
            override fun onEvent(eventType: Int, params: Bundle?) {}
        })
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

private object AuthSettings {
    private const val PREFS = "kvara_lock_settings"
    private const val KEY = "auth_choice"
    fun save(context: Context, choice: AuthChoice) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, choice.name).apply()
    }
    fun read(context: Context): AuthChoice? {
        val value = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: return null
        return runCatching { AuthChoice.valueOf(value) }.getOrNull()
    }
}

private object VoicePhraseStore {
    private const val PREFS = "kvara_lock_secure"
    private const val SALT = "voice_salt"
    private const val HASH = "voice_hash"

    fun save(context: Context, raw: String) {
        val normalized = normalize(raw)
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
        val actual = derive(normalize(spoken), salt)
        val expectedBytes = expected.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
        return MessageDigest.isEqual(expectedBytes, actual)
    }

    private fun normalize(value: String) = value.trim().lowercase(Locale.ROOT).replace(Regex("\\s+"), " ")
    private fun derive(value: String, salt: ByteArray): ByteArray {
        val spec = PBEKeySpec(value.toCharArray(), salt, 120_000, 256)
        return try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally { spec.clearPassword() }
    }
}

@Composable
private fun KvaraLockScreen(
    setupDone: Boolean,
    choice: AuthChoice?,
    status: String,
    hasPhrase: Boolean,
    unlocked: Boolean,
    onChoose: (AuthChoice) -> Unit,
    onChangeChoice: () -> Unit,
    onFingerprint: () -> Unit,
    onSetPhrase: (String) -> Unit,
    onVoice: () -> Unit,
    onLock: () -> Unit
) {
    var phraseInput by remember { mutableStateOf("") }
    Surface(Modifier.fillMaxSize(), color = Black) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 22.dp, vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text("KVARA", color = White, fontSize = 13.sp, fontWeight = FontWeight.Bold, letterSpacing = 4.sp)
                    Text("GLOBAL GROUP", color = Muted, fontSize = 9.sp, letterSpacing = 2.sp)
                }
                StatusPill(if (unlocked) "UNLOCKED" else "PROTECTED")
            }
            Spacer(Modifier.height(34.dp))
            Text("KVARA LOCK", color = White, fontSize = 30.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 1.sp)
            Text("YOUR DEVICE. YOUR ACCESS.", color = Muted, fontSize = 10.sp, letterSpacing = 2.sp)
            Spacer(Modifier.height(26.dp))

            if (!setupDone || choice == null) {
                AppCard {
                    Text("CHOOSE UNLOCK METHOD", color = White, fontSize = 17.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                    Spacer(Modifier.height(8.dp))
                    Text("Select how you want to authenticate when using KVARA LOCK.", color = Muted, fontSize = 12.sp, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(18.dp))
                    ChoiceButton("◉", "FINGERPRINT", "Use your device biometric") { onChoose(AuthChoice.FINGERPRINT) }
                    Spacer(Modifier.height(10.dp))
                    ChoiceButton("◌", "VOICE", "Unlock with a saved passphrase") { onChoose(AuthChoice.VOICE) }
                    Spacer(Modifier.height(10.dp))
                    ChoiceButton("◉  +  ◌", "FINGERPRINT + VOICE", "Enable both methods") { onChoose(AuthChoice.BOTH) }
                }
            } else {
                AppCard {
                    Surface(Modifier.size(82.dp), shape = CircleShape, color = Raised, border = BorderStroke(1.dp, Border)) {
                        Box(contentAlignment = Alignment.Center) { Text("◇", color = White, fontSize = 44.sp) }
                    }
                    Spacer(Modifier.height(16.dp))
                    Text(if (unlocked) "ACCESS GRANTED" else "SECURE ACCESS", color = White, fontSize = 19.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                    Spacer(Modifier.height(7.dp))
                    Text(status, color = Muted, fontSize = 12.sp, lineHeight = 18.sp, textAlign = TextAlign.Center)
                    Spacer(Modifier.height(20.dp))
                    if (choice == AuthChoice.FINGERPRINT || choice == AuthChoice.BOTH) {
                        PrimaryButton("◉   UNLOCK WITH FINGERPRINT", onFingerprint)
                        Spacer(Modifier.height(10.dp))
                    }
                    if (choice == AuthChoice.VOICE || choice == AuthChoice.BOTH) {
                        SecondaryButton("◌   UNLOCK WITH VOICE", onVoice)
                        Spacer(Modifier.height(16.dp))
                        Text(if (hasPhrase) "VOICE PASSPHRASE: SET" else "VOICE PASSPHRASE: NOT SET", color = Muted, fontSize = 10.sp, letterSpacing = 1.sp)
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = phraseInput,
                            onValueChange = { phraseInput = it },
                            label = { Text("Create passphrase (6+ characters)") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(13.dp),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = White, unfocusedTextColor = White,
                                focusedBorderColor = White, unfocusedBorderColor = Border,
                                focusedLabelColor = White, unfocusedLabelColor = Muted,
                                cursorColor = White
                            )
                        )
                        Spacer(Modifier.height(9.dp))
                        SecondaryButton("SAVE VOICE PASSPHRASE", { onSetPhrase(phraseInput); phraseInput = "" }, enabled = phraseInput.trim().length >= 6)
                    }
                    if (unlocked) {
                        Spacer(Modifier.height(8.dp))
                        TextButton(onClick = onLock) { Text("LOCK AGAIN", color = White, letterSpacing = 1.sp) }
                    }
                }
                Spacer(Modifier.height(12.dp))
                TextButton(onClick = onChangeChoice) { Text("CHANGE AUTHENTICATION METHOD", color = Muted, fontSize = 10.sp, letterSpacing = 1.sp) }
            }
            Spacer(Modifier.height(18.dp))
            Text("Voice passphrases verify words, not the speaker. Fingerprint uses Android biometric authentication.", color = Muted, fontSize = 10.sp, lineHeight = 15.sp, textAlign = TextAlign.Center)
            Spacer(Modifier.height(14.dp))
            Text("KVARA GLOBAL GROUP  •  VERSION 1.0", color = Color(0xFF666666), fontSize = 9.sp, letterSpacing = 1.sp)
        }
    }
}

@Composable
private fun AppCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(
        Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(25.dp),
        color = CardBlack,
        border = BorderStroke(1.dp, Border)
    ) {
        Column(Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally, content = content)
    }
}

@Composable
private fun StatusPill(label: String) {
    Surface(shape = RoundedCornerShape(50), color = Raised, border = BorderStroke(1.dp, Border)) {
        Text(label, Modifier.padding(horizontal = 12.dp, vertical = 8.dp), color = White, fontSize = 9.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
    }
}

@Composable
private fun ChoiceButton(icon: String, title: String, subtitle: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(15.dp),
        color = Raised,
        border = BorderStroke(1.dp, Border)
    ) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(icon, color = White, fontSize = 23.sp, modifier = Modifier.width(58.dp), textAlign = TextAlign.Center)
            Column {
                Text(title, color = White, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.6.sp)
                Spacer(Modifier.height(3.dp))
                Text(subtitle, color = Muted, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun PrimaryButton(label: String, onClick: () -> Unit) {
    Button(
        onClick = onClick, modifier = Modifier.fillMaxWidth().height(52.dp),
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(containerColor = White, contentColor = Black)
    ) { Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.4.sp) }
}

@Composable
private fun SecondaryButton(label: String, onClick: () -> Unit, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().height(52.dp),
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, Border),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = White, disabledContentColor = Muted)
    ) { Text(label, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.4.sp) }
}
