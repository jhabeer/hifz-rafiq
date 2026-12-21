package com.jabir.mirqah;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

/**
 * Triggered by AlarmManager at prayer time; starts AdhanService as a foreground service
 * so the full Adhan plays even when the phone is locked or the app is closed.
 */
public class AdhanAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        Intent serviceIntent = new Intent(context, AdhanService.class);
        serviceIntent.setAction(AdhanService.ACTION_PLAY);
        if (intent != null) {
            serviceIntent.putExtra(AdhanService.EXTRA_PRAYER, intent.getStringExtra(AdhanService.EXTRA_PRAYER));
            serviceIntent.putExtra(AdhanService.EXTRA_LABEL, intent.getStringExtra(AdhanService.EXTRA_LABEL));
            serviceIntent.putExtra(AdhanService.EXTRA_TIME_TEXT, intent.getStringExtra(AdhanService.EXTRA_TIME_TEXT));
            serviceIntent.putExtra(AdhanService.EXTRA_SOUND, intent.getStringExtra(AdhanService.EXTRA_SOUND));
        }
        ContextCompat.startForegroundService(context, serviceIntent);
    }
}
