package com.jabir.mirqah;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Persists and schedules native Android AlarmManager prayer alarms.
 */
public final class AdhanScheduler {

    private static final String PREFS = "mirqah_adhan_prefs";
    private static final String KEY_ALARMS = "scheduled_alarms";
    private static final String KEY_IDS = "scheduled_ids";

    private AdhanScheduler() {}

    public static String canScheduleExact(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return "unknown";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms() ? "granted" : "denied";
        }
        return "granted";
    }

    public static void cancelAll(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String idsRaw = prefs.getString(KEY_IDS, "[]");
        if (am != null) {
            try {
                JSONArray ids = new JSONArray(idsRaw);
                for (int i = 0; i < ids.length(); i++) {
                    int id = ids.optInt(i, -1);
                    if (id >= 0) {
                        PendingIntent pi = buildAlarmPendingIntent(context, id, null, null, null, null);
                        am.cancel(pi);
                        pi.cancel();
                    }
                }
            } catch (Exception ignored) {
            }
        }
        prefs.edit().remove(KEY_ALARMS).remove(KEY_IDS).apply();
    }

    public static int scheduleAll(Context context, JSONArray alarms) {
        cancelAll(context);
        if (alarms == null || alarms.length() == 0) return 0;

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return 0;

        long now = System.currentTimeMillis();
        JSONArray kept = new JSONArray();
        JSONArray ids = new JSONArray();
        int count = 0;

        for (int i = 0; i < alarms.length(); i++) {
            JSONObject item = alarms.optJSONObject(i);
            if (item == null) continue;
            long triggerAtMs = item.optLong("triggerAtMs", 0L);
            if (triggerAtMs <= now + 1000L) continue;

            int id = item.optInt("id", 41000 + i);
            String prayer = item.optString("prayer", "");
            String label = item.optString("label", "Prayer");
            String timeText = item.optString("timeText", "");
            String sound = item.optString("sound", "adhan_makkah");

            scheduleAlarm(context, am, id, prayer, label, timeText, sound, triggerAtMs);
            kept.put(item);
            ids.put(id);
            count++;
        }

        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        prefs.edit()
            .putString(KEY_ALARMS, kept.toString())
            .putString(KEY_IDS, ids.toString())
            .apply();

        return count;
    }

    public static int rescheduleFromPrefs(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ALARMS, null);
        if (raw == null || raw.isEmpty()) return 0;
        try {
            JSONArray saved = new JSONArray(raw);
            return scheduleAll(context, saved);
        } catch (Exception e) {
            return 0;
        }
    }

    public static void scheduleOneShot(Context context, int id, String prayer, String label, String timeText, String sound, long triggerAtMs) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        scheduleAlarm(context, am, id, prayer, label, timeText, sound, triggerAtMs);
    }

    private static void scheduleAlarm(Context context, AlarmManager am, int id, String prayer, String label, String timeText, String sound, long triggerAtMs) {
        PendingIntent pi = buildAlarmPendingIntent(context, id, prayer, label, timeText, sound);
        boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
        if (canExact) {
            // Alarm clock alarms are exempt from Doze and app standby limits, so the Adhan rings on time
            // on Samsung One UI (Android 14/15) even when the app is in deep sleep.
            try {
                Intent show = new Intent(context, MainActivity.class);
                show.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                PendingIntent showIntent = PendingIntent.getActivity(
                    context,
                    id,
                    show,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(triggerAtMs, showIntent), pi);
                return;
            } catch (SecurityException ignored) {
                // Fall through to the older exact alarm path.
            } catch (Exception ignored) {
            }
            try {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                return;
            } catch (SecurityException ignored) {
            }
        }
        try {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
        } catch (Exception ignored) {
        }
    }

    private static PendingIntent buildAlarmPendingIntent(Context context, int id, String prayer, String label, String timeText, String sound) {
        Intent intent = new Intent(context, AdhanAlarmReceiver.class);
        intent.setAction("com.jabir.mirqah.ADHAN_ALARM_" + id);
        if (prayer != null) intent.putExtra(AdhanService.EXTRA_PRAYER, prayer);
        if (label != null) intent.putExtra(AdhanService.EXTRA_LABEL, label);
        if (timeText != null) intent.putExtra(AdhanService.EXTRA_TIME_TEXT, timeText);
        if (sound != null) intent.putExtra(AdhanService.EXTRA_SOUND, sound);
        return PendingIntent.getBroadcast(
            context,
            id,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
