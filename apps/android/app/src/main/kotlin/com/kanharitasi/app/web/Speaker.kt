package com.kanharitasi.app.web

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import java.util.Locale

/**
 * Yazıyı telefonun kendi seslendirme motoruyla okur.
 *
 * Gizlilik: yalnızca cihaza İNDİRİLMİŞ ve internet gerektirmeyen Türkçe ses seçilir; yoksa özellik
 * "yok" sayılır. Metin loglanmaz. Motor ancak ilk istekte başlatılır.
 */
class Speaker(context: Context) {
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var ready: Boolean? = null
    private val waiting = mutableListOf<(Boolean) -> Unit>()
    private var current: Pair<String, (Boolean) -> Unit>? = null
    private var counter = 0

    /** Ana iş parçacığında çağrılır. */
    fun status(done: (Boolean) -> Unit) {
        // Ses bulunamadıysa her istekte yeniden bakılır: kişi bu arada Türkçe sesi indirmiş olabilir
        if (ready == true) return done(true)
        waiting += done
        if (ready == false) {
            engine?.shutdown()
            engine = null
            ready = null
        }
        if (engine != null) return
        engine = TextToSpeech(app) { result -> main.post { started(result == TextToSpeech.SUCCESS) } }
    }

    fun speak(text: String, done: (Boolean) -> Unit) = status { ok ->
        val tts = engine
        if (!ok || tts == null) {
            done(false)
        } else {
            finish(false)
            val id = "u${++counter}"
            current = id to done
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) finish(false)
        }
    }

    fun stop() {
        engine?.stop()
        finish(false)
    }

    fun shutdown() {
        stop()
        engine?.shutdown()
        engine = null
        ready = null
    }

    private fun started(ok: Boolean) {
        val tts = engine
        val voice = if (ok && tts != null) offlineTurkish(tts) else null
        val usable = voice != null && tts?.setVoice(voice) == TextToSpeech.SUCCESS
        if (usable) {
            tts?.setSpeechRate(0.95f)
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) = Unit
                override fun onDone(utteranceId: String?) = end(utteranceId, true)
                override fun onStop(utteranceId: String?, interrupted: Boolean) = end(utteranceId, false)

                @Deprecated("Eski arayüz")
                override fun onError(utteranceId: String?) = end(utteranceId, false)
                override fun onError(utteranceId: String?, errorCode: Int) = end(utteranceId, false)
            })
        }
        ready = usable
        waiting.toList().also { waiting.clear() }.forEach { it(usable) }
    }

    private fun offlineTurkish(tts: TextToSpeech): Voice? = runCatching {
        tts.voices.orEmpty()
            .filter {
                it.locale.language == Locale("tr").language &&
                    !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
            }
            .maxByOrNull { it.quality }
    }.getOrNull()

    private fun end(id: String?, finished: Boolean) {
        main.post { if (current?.first == id) finish(finished) }
    }

    private fun finish(finished: Boolean) {
        val done = current?.second
        current = null
        done?.invoke(finished)
    }

    companion object {
        const val MAX_CHARS = 3500
    }
}
