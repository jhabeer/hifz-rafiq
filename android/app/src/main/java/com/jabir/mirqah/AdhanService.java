package com.jabir.mirqah;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Foreground service that plays the full-length Adhan MP3 even when the screen is locked
 * or the app is closed, with a Stop Adhan button on the lock screen notification.
 */
public class AdhanService extends Service {

    public static final String ACTION_PLAY = "com.jabir.mirqah.ACTION_PLAY_ADHAN";
    public static final String ACTION_STOP = "com.jabir.mirqah.ACTION_STOP_ADHAN";

    public static final String EXTRA_PRAYER = "prayer";
    public static final String EXTRA_LABEL = "label";
    public static final String EXTRA_TIME_TEXT = "timeText";
    public static final String EXTRA_SOUND = "sound";

    private static final String CHANNEL_ID = "mirqah_adhan_playback";
    private static final int NOTIF_ID = 42001;
    private static final long WAKELOCK_TIMEOUT_MS = 5 * 60 * 1000L; // 5 minutes safety cap

    private static volatile boolean playing = false;

    private MediaPlayer mediaPlayer;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;

    public static boolean isPlaying() {
        return playing;
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopPlaybackAndSelf();
            return START_NOT_STICKY;
        }

        String label = intent != null ? intent.getStringExtra(EXTRA_LABEL) : null;
        String timeText = intent != null ? intent.getStringExtra(EXTRA_TIME_TEXT) : null;
        String sound = intent != null ? intent.getStringExtra(EXTRA_SOUND) : null;

        if (label == null || label.trim().isEmpty()) {
            label = "Prayer";
        }
        String safeSound = sanitizeSound(sound);

        ensureChannel();
        Notification notification = buildNotification(label, timeText, safeSound);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, notification);
        }

        startPlayback(safeSound);
        return START_NOT_STICKY;
    }

    private String sanitizeSound(String sound) {
        if ("adhan_madinah".equals(sound) || "adhan_mishary".equals(sound) || "adhan_fajr".equals(sound) || "adhan_makkah".equals(sound)) {
            return sound;
        }
        return "adhan_makkah";
    }

    private String voiceLabel(String sound) {
        if ("adhan_madinah".equals(sound)) return "Madinah Adhan";
        if ("adhan_mishary".equals(sound)) return "Mishary Alafasy Adhan";
        if ("adhan_fajr".equals(sound)) return "Fajr Adhan";
        return "Makkah Adhan";
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Mirqah Full Adhan",
            NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Plays the full Adhan at prayer times with a Stop Adhan button.");
        ch.setSound(null, null); // MediaPlayer plays the full Adhan audio directly
        ch.enableVibration(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification(String label, String timeText, String sound) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
            this,
            100,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, AdhanStopReceiver.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getBroadcast(
            this,
            101,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String title = label.toLowerCase().contains("test") ? label : "Time for " + label;
        String text = voiceLabel(sound);
        if (timeText != null && !timeText.trim().isEmpty()) {
            text = text + " (" + timeText.trim() + ")";
        }

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_hifz)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(contentPi)
            .setOngoing(true)
            .setAutoCancel(false)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .addAction(0, "Stop Adhan", stopPi)
            .build();
    }

    private void startPlayback(String safeSound) {
        releasePlayer();
        acquireWakeLock();
        requestAudioFocus();

        int resId = getResources().getIdentifier(safeSound, "raw", getPackageName());
        if (resId == 0) {
            resId = getResources().getIdentifier("adhan_makkah", "raw", getPackageName());
        }
        if (resId == 0) {
            stopPlaybackAndSelf();
            return;
        }

        try {
            mediaPlayer = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            mediaPlayer.setAudioAttributes(attrs);
            Uri uri = Uri.parse("android.resource://" + getPackageName() + "/" + resId);
            mediaPlayer.setDataSource(getApplicationContext(), uri);
            mediaPlayer.setLooping(false);
            mediaPlayer.setOnCompletionListener(mp -> stopPlaybackAndSelf());
            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                stopPlaybackAndSelf();
                return true;
            });
            mediaPlayer.prepare();
            playing = true;
            mediaPlayer.start();
        } catch (Exception e) {
            stopPlaybackAndSelf();
        }
    }

    private void acquireWakeLock() {
        releaseWakeLock();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Mirqah:AdhanWakeLock");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(WAKELOCK_TIMEOUT_MS);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
        wakeLock = null;
    }

    private void requestAudioFocus() {
        try {
            audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) return;
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setWillPauseWhenDucked(false)
                    .build();
                audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                audioManager.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }
        } catch (Exception ignored) {
        }
    }

    private void abandonAudioFocus() {
        try {
            if (audioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                } else {
                    audioManager.abandonAudioFocus(null);
                }
            }
        } catch (Exception ignored) {
        }
        audioFocusRequest = null;
    }

    private void releasePlayer() {
        playing = false;
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    private void stopPlaybackAndSelf() {
        releasePlayer();
        abandonAudioFocus();
        releaseWakeLock();
        stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releasePlayer();
        abandonAudioFocus();
        releaseWakeLock();
        super.onDestroy();
    }
}
