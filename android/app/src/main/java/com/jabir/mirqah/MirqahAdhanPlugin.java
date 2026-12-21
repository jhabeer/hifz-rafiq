package com.jabir.mirqah;

import android.content.Intent;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Capacitor plugin bridging Mirqah's web UI to the native Android AlarmManager + AdhanService.
 */
@CapacitorPlugin(name = "MirqahAdhan")
public class MirqahAdhanPlugin extends Plugin {

    private static final int TEST_ALARM_ID = 41999;

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray alarms = call.getArray("alarms");
        int count = AdhanScheduler.scheduleAll(getContext(), alarms);
        JSObject ret = new JSObject();
        ret.put("scheduled", count);
        ret.put("exact", AdhanScheduler.canScheduleExact(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        AdhanScheduler.cancelAll(getContext());
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void playNow(PluginCall call) {
        String prayer = call.getString("prayer", "prayer");
        String label = call.getString("label", "Adhan");
        String timeText = call.getString("timeText", "");
        String sound = call.getString("sound", "adhan_makkah");

        Intent serviceIntent = new Intent(getContext(), AdhanService.class);
        serviceIntent.setAction(AdhanService.ACTION_PLAY);
        serviceIntent.putExtra(AdhanService.EXTRA_PRAYER, prayer);
        serviceIntent.putExtra(AdhanService.EXTRA_LABEL, label);
        serviceIntent.putExtra(AdhanService.EXTRA_TIME_TEXT, timeText);
        serviceIntent.putExtra(AdhanService.EXTRA_SOUND, sound);
        ContextCompat.startForegroundService(getContext(), serviceIntent);

        JSObject ret = new JSObject();
        ret.put("playing", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleTest(PluginCall call) {
        long delayMs = call.getLong("delayMs", 5000L);
        if (delayMs < 1000L) delayMs = 1000L;
        String prayer = call.getString("prayer", "test");
        String label = call.getString("label", "Mirqah Adhan Test");
        String timeText = call.getString("timeText", "");
        String sound = call.getString("sound", "adhan_makkah");

        long triggerAtMs = System.currentTimeMillis() + delayMs;
        AdhanScheduler.scheduleOneShot(getContext(), TEST_ALARM_ID, prayer, label, timeText, sound, triggerAtMs);

        JSObject ret = new JSObject();
        ret.put("scheduled", true);
        ret.put("triggerAtMs", triggerAtMs);
        ret.put("exact", AdhanScheduler.canScheduleExact(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Intent stopIntent = new Intent(getContext(), AdhanService.class);
        stopIntent.setAction(AdhanService.ACTION_STOP);
        getContext().stopService(stopIntent);
        JSObject ret = new JSObject();
        ret.put("playing", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void isPlaying(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("playing", AdhanService.isPlaying());
        call.resolve(ret);
    }
}
