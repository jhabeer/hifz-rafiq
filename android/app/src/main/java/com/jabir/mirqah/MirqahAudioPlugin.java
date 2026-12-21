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
 * Capacitor plugin bridging Mirqah's web UI to MirqahRecitationService
 * for background Quran recitation playback with lock screen controls and resume-from-position.
 */
@CapacitorPlugin(name = "MirqahAudio")
public class MirqahAudioPlugin extends Plugin {

    private final MirqahRecitationService.StateListener stateListener = new MirqahRecitationService.StateListener() {
        @Override
        public void onPlaybackState(JSObject state) {
            notifyListeners("playbackState", state);
        }

        @Override
        public void onTrackChanged(JSObject state) {
            notifyListeners("trackChanged", state);
        }
    };

    @Override
    public void load() {
        MirqahRecitationService.setStateListener(stateListener);
    }

    @Override
    protected void handleOnDestroy() {
        MirqahRecitationService.setStateListener(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void playQueue(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null || items.length() == 0) {
            call.reject("items array is required");
            return;
        }
        int startIndex = call.getInt("startIndex", 0);
        int startRepeat = call.getInt("startRepeat", 1);
        int startPositionMs = call.getInt("startPositionMs", 0);
        Double speedVal = call.getDouble("speed", 1.0);
        float speed = speedVal != null ? speedVal.floatValue() : 1.0f;
        int repeatEach = call.getInt("repeatEach", 1);
        boolean repeatQueue = Boolean.TRUE.equals(call.getBoolean("repeatQueue", false));
        String queueId = call.getString("queueId", "");

        Intent intent = new Intent(getContext(), MirqahRecitationService.class);
        intent.setAction(MirqahRecitationService.ACTION_PLAY_QUEUE);
        MirqahRecitationService.stageQueue(items.toString());
        intent.putExtra(MirqahRecitationService.EXTRA_START_INDEX, startIndex);
        intent.putExtra(MirqahRecitationService.EXTRA_START_REPEAT, startRepeat);
        intent.putExtra(MirqahRecitationService.EXTRA_START_POSITION_MS, startPositionMs);
        intent.putExtra(MirqahRecitationService.EXTRA_SPEED, speed);
        intent.putExtra(MirqahRecitationService.EXTRA_REPEAT_EACH, repeatEach);
        intent.putExtra(MirqahRecitationService.EXTRA_REPEAT_QUEUE, repeatQueue);
        intent.putExtra(MirqahRecitationService.EXTRA_QUEUE_ID, queueId);

        ContextCompat.startForegroundService(getContext(), intent);
        JSObject ret = MirqahRecitationService.getCurrentState();
        ret.put("started", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void pause(PluginCall call) {
        sendAction(MirqahRecitationService.ACTION_PAUSE);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void resume(PluginCall call) {
        if (MirqahRecitationService.hasActiveQueue()) {
            sendAction(MirqahRecitationService.ACTION_RESUME);
        }
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        sendAction(MirqahRecitationService.ACTION_STOP);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void next(PluginCall call) {
        sendAction(MirqahRecitationService.ACTION_NEXT);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void previous(PluginCall call) {
        sendAction(MirqahRecitationService.ACTION_PREV);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void setSpeed(PluginCall call) {
        Double speedVal = call.getDouble("speed", 1.0);
        float speed = speedVal != null ? speedVal.floatValue() : 1.0f;
        Intent intent = new Intent(getContext(), MirqahRecitationService.class);
        intent.setAction(MirqahRecitationService.ACTION_SET_SPEED);
        intent.putExtra(MirqahRecitationService.EXTRA_SPEED, speed);
        getContext().startService(intent);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void seekTo(PluginCall call) {
        int positionMs = call.getInt("positionMs", 0);
        Intent intent = new Intent(getContext(), MirqahRecitationService.class);
        intent.setAction(MirqahRecitationService.ACTION_SEEK_TO);
        intent.putExtra(MirqahRecitationService.EXTRA_POSITION_MS, positionMs);
        getContext().startService(intent);
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(MirqahRecitationService.getCurrentState());
    }

    private void sendAction(String action) {
        Intent intent = new Intent(getContext(), MirqahRecitationService.class);
        intent.setAction(action);
        try {
            getContext().startService(intent);
        } catch (Exception ignored) {
        }
    }
}
