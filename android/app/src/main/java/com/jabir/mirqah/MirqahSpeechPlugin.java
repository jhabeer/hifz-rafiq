package com.jabir.mirqah;

import android.content.Context;
import android.media.AudioAttributes;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Native Arabic text to speech for the Arabic Tutor tab (Hear letter, Hear word, vowels, joining words, quiz).
 *
 * Android WebView has no window.speechSynthesis, so the web app asks this plugin to speak instead.
 * TextToSpeech starts up asynchronously, so speak requests that arrive before onInit() are queued
 * and played as soon as the engine is ready (the very first tap works).
 *
 * Results are resolved when the utterance finishes, so the web app can tell a real playback
 * failure (for example a network only voice while offline) from success and use its fallback.
 *
 * Result shape: { spoken: boolean, reason?: "missing_arabic_voice" | "tts_unavailable" | "speak_failed" | "stopped" | "empty", engine?: string, voice?: string }
 */
@CapacitorPlugin(name = "MirqahSpeech")
public class MirqahSpeechPlugin extends Plugin implements TextToSpeech.OnInitListener {

    private static final float DEFAULT_RATE = 0.82f;
    private static final long READY_TIMEOUT_MS = 8000L;

    private TextToSpeech tts;
    private boolean initializing = false;
    private boolean ready = false;
    private boolean initFailed = false;
    private boolean arabicAvailable = false;
    private String arabicVoiceName = "";

    private final List<Pending> queue = new ArrayList<>();
    private int utteranceCounter = 0;
    private String currentUtteranceId = null;
    private PluginCall currentCall = null;

    private static class Pending {
        final PluginCall call;
        final String text;
        final float rate;
        Pending(PluginCall call, String text, float rate) { this.call = call; this.text = text; this.rate = rate; }
    }

    @Override
    public void load() {
        // Start the engine early so it is ready by the time the child opens the Arabic tab.
        runOnMain(this::ensureEngine);
    }

    private void runOnMain(Runnable r) {
        if (getActivity() != null) getActivity().runOnUiThread(r);
        else r.run();
    }

    private void ensureEngine() {
        if (tts != null || initializing) return;
        initializing = true;
        initFailed = false;
        try {
            Context ctx = getContext().getApplicationContext();
            tts = new TextToSpeech(ctx, this);
        } catch (Exception e) {
            initializing = false;
            initFailed = true;
            tts = null;
            failQueue("tts_unavailable");
        }
    }

    @Override
    public void onInit(final int status) {
        runOnMain(() -> {
            initializing = false;
            if (status != TextToSpeech.SUCCESS || tts == null) {
                initFailed = true;
                ready = false;
                failQueue("tts_unavailable");
                return;
            }
            try {
                tts.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build());
            } catch (Exception ignored) { }
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String utteranceId) { }

                @Override public void onDone(String utteranceId) {
                    runOnMain(() -> finishUtterance(utteranceId, true));
                }

                @Override public void onError(String utteranceId) {
                    runOnMain(() -> finishUtterance(utteranceId, false));
                }

                @Override public void onError(String utteranceId, int errorCode) {
                    runOnMain(() -> finishUtterance(utteranceId, false));
                }

                @Override public void onStop(String utteranceId, boolean interrupted) {
                    runOnMain(() -> stopUtterance(utteranceId));
                }
            });
            arabicAvailable = selectArabicVoice();
            ready = true;
            drainQueue();
        });
    }

    /** Picks an Arabic voice: ar-SA, ar-EG, ar, then any installed voice whose language is Arabic. */
    private boolean selectArabicVoice() {
        if (tts == null) return false;
        Locale[] candidates = { new Locale("ar", "SA"), new Locale("ar", "EG"), new Locale("ar") };
        for (Locale loc : candidates) {
            try {
                int avail = tts.isLanguageAvailable(loc);
                if (avail >= TextToSpeech.LANG_AVAILABLE) {
                    int set = tts.setLanguage(loc);
                    if (set >= TextToSpeech.LANG_AVAILABLE) {
                        arabicVoiceName = loc.toLanguageTag();
                        return true;
                    }
                }
            } catch (Exception ignored) { }
        }
        try {
            Set<Voice> voices = tts.getVoices();
            if (voices != null) {
                Voice best = null;
                for (Voice v : voices) {
                    if (v == null || v.getLocale() == null) continue;
                    String lang = v.getLocale().getLanguage();
                    if (lang == null || !lang.toLowerCase(Locale.ROOT).startsWith("ar")) continue;
                    if (v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                    if (best == null) best = v;
                    if (!v.isNetworkConnectionRequired()) { best = v; break; }
                }
                if (best != null && tts.setVoice(best) == TextToSpeech.SUCCESS) {
                    arabicVoiceName = best.getName();
                    return true;
                }
            }
        } catch (Exception ignored) { }
        return false;
    }

    private JSObject result(boolean spoken, String reason) {
        JSObject ret = new JSObject();
        ret.put("spoken", spoken);
        if (reason != null) ret.put("reason", reason);
        try { if (tts != null) ret.put("engine", tts.getDefaultEngine()); } catch (Exception ignored) { }
        if (arabicVoiceName != null && !arabicVoiceName.isEmpty()) ret.put("voice", arabicVoiceName);
        return ret;
    }

    @PluginMethod
    public void speakArabic(final PluginCall call) {
        final String text = call.getString("text", "");
        Double rateD = call.getDouble("rate", (double) DEFAULT_RATE);
        float rate = rateD == null ? DEFAULT_RATE : rateD.floatValue();
        if (rate < 0.3f) rate = 0.3f;
        if (rate > 2.0f) rate = 2.0f;
        if (text == null || text.trim().isEmpty()) {
            call.resolve(result(false, "empty"));
            return;
        }
        final float fRate = rate;
        // Keep the call alive until the utterance finishes or fails.
        call.setKeepAlive(true);
        runOnMain(() -> {
            if (ready && tts != null) {
                speakNow(call, text, fRate);
                return;
            }
            queue.add(new Pending(call, text, fRate));
            if (initFailed) {
                // Try once more in case the engine was installed or enabled since the last attempt.
                shutdownEngine();
            }
            ensureEngine();
            // Safety net: never leave the web app waiting forever.
            android.os.Handler h = new android.os.Handler(android.os.Looper.getMainLooper());
            h.postDelayed(() -> {
                for (int i = 0; i < queue.size(); i++) {
                    if (queue.get(i).call == call) {
                        queue.remove(i);
                        call.resolve(result(false, "tts_unavailable"));
                        break;
                    }
                }
            }, READY_TIMEOUT_MS);
        });
    }

    private void speakNow(PluginCall call, String text, float rate) {
        // Re-check the Arabic voice each time: the user may have installed it in Settings meanwhile.
        if (!arabicAvailable) arabicAvailable = selectArabicVoice();
        if (!arabicAvailable) {
            call.resolve(result(false, "missing_arabic_voice"));
            return;
        }
        // A new tap replaces whatever is speaking or waiting.
        resolveCurrent("stopped");
        try {
            tts.setSpeechRate(rate);
            String id = "mirqah_ar_" + (++utteranceCounter);
            currentUtteranceId = id;
            currentCall = call;
            Bundle params = new Bundle();
            int r = tts.speak(text, TextToSpeech.QUEUE_FLUSH, params, id);
            if (r != TextToSpeech.SUCCESS) {
                currentUtteranceId = null;
                currentCall = null;
                call.resolve(result(false, "speak_failed"));
            }
        } catch (Exception e) {
            currentUtteranceId = null;
            currentCall = null;
            call.resolve(result(false, "speak_failed"));
        }
    }

    private void resolveCurrent(String reason) {
        PluginCall c = currentCall;
        currentCall = null;
        currentUtteranceId = null;
        if (c != null) c.resolve(result(false, reason));
    }

    private void finishUtterance(String utteranceId, boolean ok) {
        if (utteranceId == null || !utteranceId.equals(currentUtteranceId)) return;
        PluginCall c = currentCall;
        currentCall = null;
        currentUtteranceId = null;
        if (c != null) c.resolve(ok ? result(true, null) : result(false, "speak_failed"));
    }

    private void stopUtterance(String utteranceId) {
        if (utteranceId == null || !utteranceId.equals(currentUtteranceId)) return;
        resolveCurrent("stopped");
    }

    private void drainQueue() {
        if (queue.isEmpty()) return;
        List<Pending> copy = new ArrayList<>(queue);
        queue.clear();
        // Only the latest request matters for a child tapping letters; older queued ones are replaced.
        for (int i = 0; i < copy.size() - 1; i++) copy.get(i).call.resolve(result(false, "stopped"));
        Pending last = copy.get(copy.size() - 1);
        speakNow(last.call, last.text, last.rate);
    }

    private void failQueue(String reason) {
        List<Pending> copy = new ArrayList<>(queue);
        queue.clear();
        for (Pending p : copy) p.call.resolve(result(false, reason));
    }

    private void shutdownEngine() {
        if (tts != null) {
            try { tts.stop(); } catch (Exception ignored) { }
            try { tts.shutdown(); } catch (Exception ignored) { }
        }
        tts = null;
        ready = false;
        initializing = false;
    }

    @PluginMethod
    public void stopSpeech(final PluginCall call) {
        runOnMain(() -> {
            failQueue("stopped");
            resolveCurrent("stopped");
            if (tts != null) { try { tts.stop(); } catch (Exception ignored) { } }
            JSObject ret = new JSObject();
            ret.put("stopped", true);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void getSpeechStatus(final PluginCall call) {
        runOnMain(() -> {
            if (ready && !arabicAvailable) arabicAvailable = selectArabicVoice();
            JSObject ret = result(false, null);
            ret.remove("spoken");
            ret.put("ready", ready);
            ret.put("arabicAvailable", arabicAvailable);
            call.resolve(ret);
        });
    }

    @Override
    protected void handleOnDestroy() {
        failQueue("stopped");
        resolveCurrent("stopped");
        shutdownEngine();
        super.handleOnDestroy();
    }
}
