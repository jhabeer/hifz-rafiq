package com.jabir.mirqah;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Foreground media service for Quran recitation playback.
 * Keeps audio playing smoothly when the screen turns off or the user switches apps,
 * handles ayah-by-ayah auto-advance and per-ayah repeat natively, shows lock screen
 * media controls, auto-resumes after transient interruptions (calls, Adhan, notifications),
 * and preserves the exact ayah and millisecond position across pauses and interruptions.
 */
public class MirqahRecitationService extends Service {

    public static final String ACTION_PLAY_QUEUE = "com.jabir.mirqah.action.RECITATION_PLAY_QUEUE";
    public static final String ACTION_PLAY_PAUSE = "com.jabir.mirqah.action.RECITATION_PLAY_PAUSE";
    public static final String ACTION_PAUSE = "com.jabir.mirqah.action.RECITATION_PAUSE";
    public static final String ACTION_RESUME = "com.jabir.mirqah.action.RECITATION_RESUME";
    public static final String ACTION_NEXT = "com.jabir.mirqah.action.RECITATION_NEXT";
    public static final String ACTION_PREV = "com.jabir.mirqah.action.RECITATION_PREV";
    public static final String ACTION_STOP = "com.jabir.mirqah.action.RECITATION_STOP";
    public static final String ACTION_SET_SPEED = "com.jabir.mirqah.action.RECITATION_SET_SPEED";
    public static final String ACTION_SEEK_TO = "com.jabir.mirqah.action.RECITATION_SEEK_TO";

    public static final String EXTRA_ITEMS_JSON = "itemsJson";
    public static final String EXTRA_START_INDEX = "startIndex";
    public static final String EXTRA_START_REPEAT = "startRepeat";
    public static final String EXTRA_START_POSITION_MS = "startPositionMs";
    public static final String EXTRA_SPEED = "speed";
    public static final String EXTRA_REPEAT_EACH = "repeatEach";
    public static final String EXTRA_REPEAT_QUEUE = "repeatQueue";
    public static final String EXTRA_QUEUE_ID = "queueId";
    public static final String EXTRA_POSITION_MS = "positionMs";

    private static final String CHANNEL_ID = "mirqah_recitation_v1";
    private static final int NOTIF_ID = 42002;
    private static final long WAKELOCK_TIMEOUT_MS = 4L * 60L * 60L * 1000L; // 4 hours, refreshed per track
    private static final long VERSE_GAP_MS = 1200L; // natural breath pause between consecutive verses

    public interface StateListener {
        void onPlaybackState(JSObject state);
        void onTrackChanged(JSObject state);
    }

    public static class Track {
        public final String url;
        public final int surah;
        public final int ayah;
        public final boolean bismillah;
        public final String title;
        public final String subtitle;
        public final String kind;

        public Track(String url, int surah, int ayah, boolean bismillah, String title, String subtitle, String kind) {
            this.url = url;
            this.surah = surah;
            this.ayah = ayah;
            this.bismillah = bismillah;
            this.title = title;
            this.subtitle = subtitle;
            this.kind = kind;
        }

        public JSObject toJSObject() {
            JSObject o = new JSObject();
            o.put("url", url);
            o.put("surah", surah);
            o.put("ayah", ayah);
            o.put("bismillah", bismillah);
            o.put("title", title);
            o.put("subtitle", subtitle);
            o.put("kind", kind);
            return o;
        }
    }

    private static volatile MirqahRecitationService instance;
    private static volatile StateListener listener;
    private static volatile String stagedItemsJson = null;

    public static void stageQueue(String itemsJson) {
        stagedItemsJson = itemsJson;
    }

    public static boolean hasActiveQueue() {
        MirqahRecitationService svc = instance;
        return svc != null && !svc.queue.isEmpty();
    }

    public static void setStateListener(StateListener l) {
        listener = l;
    }

    public static JSObject getCurrentState() {
        MirqahRecitationService svc = instance;
        if (svc == null) {
            JSObject o = new JSObject();
            o.put("state", "idle");
            o.put("index", 0);
            o.put("repeat", 1);
            o.put("repeatEach", 1);
            o.put("repeatQueue", false);
            o.put("positionMs", 0);
            o.put("durationMs", 0);
            o.put("speed", 1.0);
            o.put("queueId", "");
            o.put("hasQueue", false);
            o.put("item", JSObject.NULL);
            return o;
        }
        return svc.buildStateObject(null);
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final List<Track> queue = new ArrayList<>();
    private int currentIndex = 0;
    private int currentRepeat = 1;
    private int repeatEach = 1;
    private boolean repeatQueue = false;
    private float speed = 1.0f;
    private String queueId = "";

    private String state = "idle"; // idle | loading | playing | paused | ended | error
    private int savedPositionMs = 0;
    private int durationMs = 0;
    private int pendingSeekMs = 0;
    private boolean startWhenPrepared = true;
    private boolean isPrepared = false;
    private int playGen = 0;
    private int consecutiveErrors = 0;
    private Runnable pendingAdvanceRunnable = null;

    private void cancelPendingAdvance() {
        if (pendingAdvanceRunnable != null) {
            mainHandler.removeCallbacks(pendingAdvanceRunnable);
            pendingAdvanceRunnable = null;
        }
    }

    private boolean resumeOnFocusGain = false;
    private boolean ducked = false;
    private boolean noisyRegistered = false;

    private MediaPlayer mediaPlayer;
    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                mainHandler.post(() -> {
                    if ("playing".equals(state) || "loading".equals(state)) {
                        resumeOnFocusGain = false;
                        pauseInternal("noisy");
                    }
                });
            }
        }
    };

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> mainHandler.post(() -> {
        switch (focusChange) {
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                // Phone call, voice note, Adhan, or transient interruption: pause & auto-resume when focus returns.
                if ("playing".equals(state) || "loading".equals(state)) {
                    resumeOnFocusGain = true;
                    pauseInternal("interrupted_transient");
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                ducked = true;
                if (mediaPlayer != null && isPrepared) {
                    try { mediaPlayer.setVolume(0.25f, 0.25f); } catch (Exception ignored) { }
                }
                break;
            case AudioManager.AUDIOFOCUS_GAIN:
                if (ducked) {
                    ducked = false;
                    if (mediaPlayer != null && isPrepared) {
                        try { mediaPlayer.setVolume(1.0f, 1.0f); } catch (Exception ignored) { }
                    }
                }
                if (resumeOnFocusGain && "paused".equals(state)) {
                    resumeOnFocusGain = false;
                    resumeInternal();
                }
                break;
            case AudioManager.AUDIOFOCUS_LOSS:
                // Permanent focus loss (e.g. user started another media app): pause and preserve exact spot.
                resumeOnFocusGain = false;
                if ("playing".equals(state) || "loading".equals(state)) {
                    pauseInternal("interrupted");
                }
                break;
            default:
                break;
        }
    });

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        ensureChannel();
        initMediaSession();
        registerNoisyReceiver();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_NOT_STICKY;
        }
        String action = intent.getAction();
        switch (action) {
            case ACTION_PLAY_QUEUE:
                handlePlayQueue(intent);
                break;
            case ACTION_PLAY_PAUSE:
                if ("playing".equals(state) || "loading".equals(state)) {
                    resumeOnFocusGain = false;
                    pauseInternal("user");
                } else {
                    resumeInternal();
                }
                break;
            case ACTION_PAUSE:
                resumeOnFocusGain = false;
                pauseInternal("user");
                break;
            case ACTION_RESUME:
                resumeInternal();
                break;
            case ACTION_NEXT:
                skipNextInternal();
                break;
            case ACTION_PREV:
                skipPrevInternal();
                break;
            case ACTION_SET_SPEED:
                setSpeedInternal(intent.getFloatExtra(EXTRA_SPEED, 1.0f));
                break;
            case ACTION_SEEK_TO:
                seekToInternal(intent.getIntExtra(EXTRA_POSITION_MS, 0));
                break;
            case ACTION_STOP:
                stopInternal(true);
                break;
            default:
                break;
        }
        return START_NOT_STICKY;
    }

    private void handlePlayQueue(Intent intent) {
        String itemsJson = stagedItemsJson != null ? stagedItemsJson : intent.getStringExtra(EXTRA_ITEMS_JSON);
        stagedItemsJson = null;
        List<Track> parsed = parseTracks(itemsJson);
        if (parsed.isEmpty()) {
            stopInternal(true);
            return;
        }
        queue.clear();
        queue.addAll(parsed);
        repeatEach = Math.max(1, intent.getIntExtra(EXTRA_REPEAT_EACH, 1));
        repeatQueue = intent.getBooleanExtra(EXTRA_REPEAT_QUEUE, false);
        speed = clampSpeed(intent.getFloatExtra(EXTRA_SPEED, 1.0f));
        queueId = intent.getStringExtra(EXTRA_QUEUE_ID);
        if (queueId == null) queueId = "";

        int startIdx = intent.getIntExtra(EXTRA_START_INDEX, 0);
        if (startIdx < 0 || startIdx >= queue.size()) startIdx = 0;
        int startRep = Math.max(1, Math.min(repeatEach, intent.getIntExtra(EXTRA_START_REPEAT, 1)));
        int startPos = Math.max(0, intent.getIntExtra(EXTRA_START_POSITION_MS, 0));

        consecutiveErrors = 0;
        resumeOnFocusGain = false;
        ducked = false;

        // Promote to foreground immediately on startForegroundService() so Android 12+ never times out.
        startForegroundSafe(buildNotification(queue.get(startIdx), true));
        playTrackAt(startIdx, startRep, startPos, true);
    }

    private List<Track> parseTracks(String json) {
        List<Track> list = new ArrayList<>();
        if (json == null || json.isEmpty()) return list;
        try {
            JSONArray arr = new JSONArray(json);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                String url = o.optString("url", "");
                if (url.isEmpty()) continue;
                int surah = o.optInt("surah", 1);
                int ayah = o.optInt("ayah", 1);
                boolean bismillah = o.optBoolean("bismillah", false);
                String title = o.optString("title", "Mirqah Recitation");
                String subtitle = o.optString("subtitle", "");
                String kind = o.optString("kind", "");
                list.add(new Track(url, surah, ayah, bismillah, title, subtitle, kind));
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    private void playTrackAt(int index, int repeatNum, int startPosMs, boolean autoStart) {
        playTrackAt(index, repeatNum, startPosMs, autoStart, 0L);
    }

    private void playTrackAt(int index, int repeatNum, int startPosMs, boolean autoStart, final long earliestStartUptimeMs) {
        cancelPendingAdvance();
        if (queue.isEmpty()) {
            stopInternal(true);
            return;
        }
        if (index < 0) index = 0;
        if (index >= queue.size()) {
            handleQueueFinished();
            return;
        }

        currentIndex = index;
        Track track = queue.get(currentIndex);
        currentRepeat = track.bismillah ? 1 : Math.max(1, Math.min(repeatEach, repeatNum));
        savedPositionMs = Math.max(0, startPosMs);
        pendingSeekMs = savedPositionMs;
        durationMs = 0;
        startWhenPrepared = autoStart;
        isPrepared = false;
        state = autoStart ? "loading" : "paused";

        final int gen = ++playGen;
        releasePlayer();

        if (autoStart) {
            if (!requestAudioFocus()) {
                // Could not gain audio focus right now; stay paused at exact spot so user can resume.
                state = "paused";
                updateMediaSession(track);
                updateNotification(track, false);
                emitState(true, "focus_denied");
                return;
            }
            acquireWakeLock();
        }

        updateMediaSession(track);
        startForegroundSafe(buildNotification(track, autoStart));
        emitState(true, null);

        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            mp.setAudioAttributes(attrs);
            mp.setDataSource(track.url);
            mp.setOnPreparedListener(player -> mainHandler.post(() -> {
                if (gen != playGen || player != mediaPlayer) return;
                isPrepared = true;
                durationMs = Math.max(0, player.getDuration());
                applySpeed(player, speed);
                if (pendingSeekMs > 0 && (durationMs <= 0 || pendingSeekMs < durationMs - 250)) {
                    try { player.seekTo(pendingSeekMs); } catch (Exception ignored) { }
                }
                pendingSeekMs = 0;
                float vol = ducked ? 0.25f : 1.0f;
                try { player.setVolume(vol, vol); } catch (Exception ignored) { }
                if (startWhenPrepared) {
                    long delayMs = earliestStartUptimeMs > 0L ? (earliestStartUptimeMs - SystemClock.uptimeMillis()) : 0L;
                    if (delayMs > 0L) {
                        state = "playing";
                        consecutiveErrors = 0;
                        pendingAdvanceRunnable = () -> {
                            pendingAdvanceRunnable = null;
                            if (gen != playGen || player != mediaPlayer || !startWhenPrepared) return;
                            try {
                                player.start();
                                state = "playing";
                                Track cur2 = currentTrack();
                                if (cur2 != null) {
                                    updateMediaSession(cur2);
                                    updateNotification(cur2, true);
                                }
                                emitState(false, null);
                            } catch (Exception e) {
                                handlePlaybackError(gen);
                            }
                        };
                        mainHandler.postDelayed(pendingAdvanceRunnable, delayMs);
                    } else {
                        try {
                            player.start();
                            state = "playing";
                            consecutiveErrors = 0;
                        } catch (Exception e) {
                            handlePlaybackError(gen);
                            return;
                        }
                    }
                } else {
                    state = "paused";
                    releaseWakeLock();
                }
                Track cur = currentTrack();
                if (cur != null) {
                    updateMediaSession(cur);
                    updateNotification(cur, "playing".equals(state));
                }
                emitState(false, null);
            }));
            mp.setOnCompletionListener(player -> mainHandler.post(() -> {
                if (gen != playGen || player != mediaPlayer) return;
                handleTrackCompleted(gen);
            }));
            mp.setOnErrorListener((player, what, extra) -> {
                mainHandler.post(() -> {
                    if (gen != playGen || player != mediaPlayer) return;
                    handlePlaybackError(gen);
                });
                return true;
            });
            mediaPlayer = mp;
            mp.prepareAsync();
        } catch (Exception e) {
            handlePlaybackError(gen);
        }
    }

    private void handleTrackCompleted(int gen) {
        if (gen != playGen) return;
        Track track = currentTrack();
        if (track == null) {
            handleQueueFinished();
            return;
        }
        consecutiveErrors = 0;
        savedPositionMs = 0;

        // Repeat the same ayah natively after a natural 1.2s pause without refetching over the network.
        if (!track.bismillah && currentRepeat < repeatEach && mediaPlayer != null && isPrepared) {
            currentRepeat++;
            final MediaPlayer mpRef = mediaPlayer;
            final Track repeatTrack = track;
            cancelPendingAdvance();
            acquireWakeLock();
            state = "playing";
            updateMediaSession(repeatTrack);
            updateNotification(repeatTrack, true);
            emitState(true, null);
            pendingAdvanceRunnable = () -> {
                pendingAdvanceRunnable = null;
                if (gen != playGen || mpRef != mediaPlayer || !"playing".equals(state)) return;
                try {
                    mpRef.seekTo(0);
                    applySpeed(mpRef, speed);
                    mpRef.start();
                    updateMediaSession(repeatTrack);
                    emitState(false, null);
                } catch (Exception ignored) {
                    playTrackAt(currentIndex, currentRepeat, 0, true);
                }
            };
            mainHandler.postDelayed(pendingAdvanceRunnable, VERSE_GAP_MS);
            return;
        }

        long nextStartAt = SystemClock.uptimeMillis() + VERSE_GAP_MS;

        // Advance to next track natively even while screen is locked (buffers during the 1.2s pause).
        if (currentIndex + 1 < queue.size()) {
            playTrackAt(currentIndex + 1, 1, 0, true, nextStartAt);
            return;
        }

        // Loop whole queue if repeatQueue is enabled.
        if (repeatQueue && !queue.isEmpty()) {
            playTrackAt(0, 1, 0, true, nextStartAt);
            return;
        }

        handleQueueFinished();
    }

    private void handleQueueFinished() {
        playGen++;
        state = "ended";
        savedPositionMs = 0;
        releasePlayer();
        abandonAudioFocus();
        releaseWakeLock();
        updateMediaSession(null);
        emitState(false, null);
        stopForeground(true);
        stopSelf();
    }

    private void handlePlaybackError(int gen) {
        if (gen != playGen) return;
        consecutiveErrors++;
        releasePlayer();
        if (consecutiveErrors < 3 && currentIndex + 1 < queue.size()) {
            emitState(false, "ayah_skipped");
            playTrackAt(currentIndex + 1, 1, 0, true);
            return;
        }
        state = "error";
        abandonAudioFocus();
        releaseWakeLock();
        updateMediaSession(currentTrack());
        emitState(false, "Audio could not load. Audio needs an internet connection.");
        stopForeground(true);
        stopSelf();
    }

    private void pauseInternal(String reason) {
        cancelPendingAdvance();
        startWhenPrepared = false;
        if (mediaPlayer != null && isPrepared) {
            try {
                savedPositionMs = Math.max(0, mediaPlayer.getCurrentPosition());
            } catch (Exception ignored) {
            }
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.pause();
            } catch (Exception ignored) {
            }
        }
        if (!"idle".equals(state) && !"ended".equals(state)) {
            state = "paused";
        }
        releaseWakeLock();
        Track cur = currentTrack();
        updateMediaSession(cur);
        if (cur != null) {
            updateNotification(cur, false);
        }
        emitState(false, reason);
    }

    private void resumeInternal() {
        cancelPendingAdvance();
        if (queue.isEmpty()) { stopSelf(); return; }
        resumeOnFocusGain = false;
        if (mediaPlayer != null && isPrepared) {
            if (!requestAudioFocus()) {
                emitState(false, "focus_denied");
                return;
            }
            acquireWakeLock();
            try {
                applySpeed(mediaPlayer, speed);
                float vol = ducked ? 0.25f : 1.0f;
                mediaPlayer.setVolume(vol, vol);
                mediaPlayer.start();
                state = "playing";
                Track cur = currentTrack();
                if (cur != null) {
                    updateMediaSession(cur);
                    startForegroundSafe(buildNotification(cur, true));
                }
                emitState(false, null);
                return;
            } catch (Exception ignored) {
            }
        }
        // Player not prepared or released: reload exact track & savedPositionMs so playback continues from exact spot.
        playTrackAt(currentIndex, currentRepeat, savedPositionMs, true);
    }

    private void skipNextInternal() {
        if (queue.isEmpty()) return;
        if (currentIndex + 1 < queue.size()) {
            playTrackAt(currentIndex + 1, 1, 0, true);
        } else if (repeatQueue) {
            playTrackAt(0, 1, 0, true);
        }
    }

    private void skipPrevInternal() {
        if (queue.isEmpty()) return;
        int pos = livePositionMs();
        if (pos > 3000 && mediaPlayer != null && isPrepared) {
            seekToInternal(0);
            return;
        }
        if (currentIndex > 0) {
            playTrackAt(currentIndex - 1, 1, 0, true);
        } else {
            playTrackAt(0, 1, 0, true);
        }
    }

    private void setSpeedInternal(float newSpeed) {
        speed = clampSpeed(newSpeed);
        if (mediaPlayer != null && isPrepared) {
            applySpeed(mediaPlayer, speed);
        }
        updateMediaSession(currentTrack());
        emitState(false, null);
    }

    private void seekToInternal(int posMs) {
        int clamped = Math.max(0, posMs);
        if (durationMs > 0 && clamped > durationMs) clamped = durationMs;
        savedPositionMs = clamped;
        if (mediaPlayer != null && isPrepared) {
            try { mediaPlayer.seekTo(clamped); } catch (Exception ignored) { }
        } else {
            pendingSeekMs = clamped;
        }
        updateMediaSession(currentTrack());
        emitState(false, null);
    }

    private void stopInternal(boolean clearQueue) {
        cancelPendingAdvance();
        playGen++;
        resumeOnFocusGain = false;
        ducked = false;
        startWhenPrepared = false;
        state = "idle";
        savedPositionMs = 0;
        durationMs = 0;
        if (clearQueue) {
            queue.clear();
            currentIndex = 0;
            currentRepeat = 1;
            queueId = "";
        }
        releasePlayer();
        abandonAudioFocus();
        releaseWakeLock();
        updateMediaSession(null);
        emitState(false, "stopped");
        stopForeground(true);
        stopSelf();
    }

    private Track currentTrack() {
        if (currentIndex >= 0 && currentIndex < queue.size()) {
            return queue.get(currentIndex);
        }
        return null;
    }

    private int livePositionMs() {
        if (mediaPlayer != null && isPrepared) {
            try {
                int p = mediaPlayer.getCurrentPosition();
                if (p >= 0) savedPositionMs = p;
            } catch (Exception ignored) {
            }
        }
        return savedPositionMs;
    }

    private float clampSpeed(float s) {
        if (Float.isNaN(s) || s <= 0f) return 1.0f;
        if (s < 0.5f) return 0.5f;
        if (s > 2.0f) return 2.0f;
        return s;
    }

    private void applySpeed(MediaPlayer mp, float s) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || mp == null) return;
        try {
            PlaybackParams params = mp.getPlaybackParams();
            if (params == null) params = new PlaybackParams();
            params.setSpeed(s);
            mp.setPlaybackParams(params);
        } catch (Exception ignored) {
        }
    }

    private JSObject buildStateObject(String reason) {
        JSObject o = new JSObject();
        o.put("state", state);
        o.put("index", currentIndex);
        o.put("repeat", currentRepeat);
        o.put("repeatEach", repeatEach);
        o.put("repeatQueue", repeatQueue);
        o.put("positionMs", livePositionMs());
        o.put("durationMs", durationMs);
        o.put("speed", (double) speed);
        o.put("queueId", queueId);
        o.put("hasQueue", !queue.isEmpty());
        if (reason != null && !reason.isEmpty()) o.put("reason", reason);
        Track cur = currentTrack();
        o.put("item", cur != null ? cur.toJSObject() : JSObject.NULL);
        return o;
    }

    private void emitState(boolean trackChanged, String reason) {
        StateListener l = listener;
        if (l == null) return;
        JSObject payload = buildStateObject(reason);
        try {
            l.onPlaybackState(payload);
            if (trackChanged) l.onTrackChanged(payload);
        } catch (Exception ignored) {
        }
    }

    private void initMediaSession() {
        try {
            mediaSession = new MediaSession(this, "MirqahRecitation");
            mediaSession.setCallback(new MediaSession.Callback() {
                @Override public void onPlay() { mainHandler.post(() -> resumeInternal()); }
                @Override public void onPause() { mainHandler.post(() -> { resumeOnFocusGain = false; pauseInternal("media_session"); }); }
                @Override public void onSkipToNext() { mainHandler.post(() -> skipNextInternal()); }
                @Override public void onSkipToPrevious() { mainHandler.post(() -> skipPrevInternal()); }
                @Override public void onStop() { mainHandler.post(() -> stopInternal(true)); }
                @Override public void onSeekTo(long pos) { mainHandler.post(() -> seekToInternal((int) pos)); }
            });
            mediaSession.setActive(true);
        } catch (Exception ignored) {
        }
    }

    private void updateMediaSession(Track track) {
        if (mediaSession == null) return;
        try {
            if (track != null) {
                String sub = track.subtitle;
                if (!track.bismillah && repeatEach > 1) {
                    sub = (sub.isEmpty() ? "" : sub + " · ") + "Repeat " + currentRepeat + "/" + repeatEach;
                }
                MediaMetadata meta = new MediaMetadata.Builder()
                    .putString(MediaMetadata.METADATA_KEY_TITLE, track.title)
                    .putString(MediaMetadata.METADATA_KEY_ARTIST, sub.isEmpty() ? "Mirqah" : sub)
                    .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs > 0 ? durationMs : -1L)
                    .build();
                mediaSession.setMetadata(meta);
            }
            int pbState;
            if ("playing".equals(state)) pbState = PlaybackState.STATE_PLAYING;
            else if ("loading".equals(state)) pbState = PlaybackState.STATE_BUFFERING;
            else if ("paused".equals(state)) pbState = PlaybackState.STATE_PAUSED;
            else pbState = PlaybackState.STATE_STOPPED;

            long actions = PlaybackState.ACTION_PLAY
                | PlaybackState.ACTION_PAUSE
                | PlaybackState.ACTION_PLAY_PAUSE
                | PlaybackState.ACTION_SKIP_TO_NEXT
                | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                | PlaybackState.ACTION_STOP
                | PlaybackState.ACTION_SEEK_TO;
            PlaybackState ps = new PlaybackState.Builder()
                .setActions(actions)
                .setState(pbState, livePositionMs(), "playing".equals(state) ? speed : 0f)
                .build();
            mediaSession.setPlaybackState(ps);
            mediaSession.setActive(!"idle".equals(state) && !"ended".equals(state) && !"error".equals(state));
        } catch (Exception ignored) {
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Mirqah Recitation",
            NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Controls for Quran recitation playback while the screen is off.");
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setShowBadge(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private PendingIntent serviceActionPi(String action, int reqCode) {
        Intent i = new Intent(this, MirqahRecitationService.class);
        i.setAction(action);
        return PendingIntent.getService(
            this,
            reqCode,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private Notification buildNotification(Track track, boolean playingOrLoading) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
            this,
            200,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = track != null ? track.title : "Mirqah Recitation";
        String sub = track != null ? track.subtitle : "";
        if (track != null && !track.bismillah && repeatEach > 1) {
            sub = (sub.isEmpty() ? "" : sub + " · ") + "Repeat " + currentRepeat + "/" + repeatEach;
        }
        if ("loading".equals(state)) {
            sub = sub.isEmpty() ? "Loading audio..." : sub + " · Loading...";
        } else if ("paused".equals(state)) {
            sub = sub.isEmpty() ? "Paused" : sub + " · Paused";
        }

        Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        nb.setSmallIcon(R.drawable.ic_stat_hifz)
            .setContentTitle(title)
            .setContentText(sub.isEmpty() ? "Quran recitation" : sub)
            .setContentIntent(contentPi)
            .setOngoing(playingOrLoading)
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setCategory(Notification.CATEGORY_TRANSPORT);

        Notification.Action prevAct = new Notification.Action.Builder(
            android.R.drawable.ic_media_previous,
            "Previous",
            serviceActionPi(ACTION_PREV, 201)
        ).build();

        Notification.Action playPauseAct = new Notification.Action.Builder(
            playingOrLoading ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
            playingOrLoading ? "Pause" : "Play",
            serviceActionPi(ACTION_PLAY_PAUSE, 202)
        ).build();

        Notification.Action nextAct = new Notification.Action.Builder(
            android.R.drawable.ic_media_next,
            "Next",
            serviceActionPi(ACTION_NEXT, 203)
        ).build();

        Notification.Action stopAct = new Notification.Action.Builder(
            android.R.drawable.ic_menu_close_clear_cancel,
            "Stop",
            serviceActionPi(ACTION_STOP, 204)
        ).build();

        nb.addAction(prevAct)
            .addAction(playPauseAct)
            .addAction(nextAct)
            .addAction(stopAct);

        Notification.MediaStyle style = new Notification.MediaStyle()
            .setShowActionsInCompactView(0, 1, 2);
        if (mediaSession != null) {
            style.setMediaSession(mediaSession.getSessionToken());
        }
        nb.setStyle(style);
        return nb.build();
    }

    private void startForegroundSafe(Notification notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIF_ID, notification);
            }
        } catch (Exception ignored) {
        }
    }

    private void updateNotification(Track track, boolean playingOrLoading) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.notify(NOTIF_ID, buildNotification(track, playingOrLoading));
            }
        } catch (Exception ignored) {
        }
    }

    private boolean requestAudioFocus() {
        try {
            if (audioManager == null) return true;
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();
            int res;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(false)
                    .setOnAudioFocusChangeListener(focusListener)
                    .build();
                res = audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                res = audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            }
            return res == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } catch (Exception e) {
            return true;
        }
    }

    private void abandonAudioFocus() {
        try {
            if (audioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                } else {
                    audioManager.abandonAudioFocus(focusListener);
                }
            }
        } catch (Exception ignored) {
        }
        audioFocusRequest = null;
    }

    private void acquireWakeLock() {
        releaseWakeLock();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Mirqah:RecitationWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(WAKELOCK_TIMEOUT_MS);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {
        }
        wakeLock = null;
    }

    private void releasePlayer() {
        isPrepared = false;
        if (mediaPlayer != null) {
            try { mediaPlayer.setOnPreparedListener(null); } catch (Exception ignored) { }
            try { mediaPlayer.setOnCompletionListener(null); } catch (Exception ignored) { }
            try { mediaPlayer.setOnErrorListener(null); } catch (Exception ignored) { }
            try { if (mediaPlayer.isPlaying()) mediaPlayer.stop(); } catch (Exception ignored) { }
            try { mediaPlayer.release(); } catch (Exception ignored) { }
            mediaPlayer = null;
        }
    }

    private void registerNoisyReceiver() {
        if (noisyRegistered) return;
        try {
            ContextCompat.registerReceiver(
                this,
                noisyReceiver,
                new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
                ContextCompat.RECEIVER_NOT_EXPORTED
            );
            noisyRegistered = true;
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onDestroy() {
        cancelPendingAdvance();
        playGen++;
        releasePlayer();
        abandonAudioFocus();
        releaseWakeLock();
        if (noisyRegistered) {
            try { unregisterReceiver(noisyReceiver); } catch (Exception ignored) { }
            noisyRegistered = false;
        }
        if (mediaSession != null) {
            try { mediaSession.setActive(false); mediaSession.release(); } catch (Exception ignored) { }
            mediaSession = null;
        }
        if (instance == this) instance = null;
        super.onDestroy();
    }
}
