package com.jabir.mirqah;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

import java.util.ArrayList;
import java.util.List;

/**
 * Mirqah main screen. The whole app is the web app running inside an Android WebView.
 *
 * Capacitor already asks Android for the microphone and location permissions when the web app
 * needs them. This class adds a safety net: if the web app asks the WebView for the microphone
 * (RESOURCE_AUDIO_CAPTURE) or for location, and Android has not granted that permission yet,
 * the normal Android permission popup is shown first, and the WebView request is answered
 * once the user replies.
 */
public class MainActivity extends BridgeActivity {

    private static final int REQ_WEB_AUDIO = 4101;
    private static final int REQ_WEB_LOCATION = 4102;

    private PermissionRequest pendingAudioRequest;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MirqahAdhanPlugin.class);
        registerPlugin(MirqahCompassPlugin.class);
        registerPlugin(MirqahSpeechPlugin.class);
        registerPlugin(MirqahAudioPlugin.class);
        super.onCreate(savedInstanceState);
        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().setWebChromeClient(new HifzChromeClient(bridge));
        }
    }

    /** Pressing Volume Up or Volume Down while the Adhan plays stops it, like a phone alarm. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if ((code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN || code == KeyEvent.KEYCODE_VOLUME_MUTE)
            && AdhanService.isPlaying()) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                try {
                    Intent stop = new Intent(this, AdhanService.class);
                    stop.setAction(AdhanService.ACTION_STOP);
                    startService(stop);
                } catch (Exception ignored) {
                }
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private class HifzChromeClient extends BridgeWebChromeClient {
        HifzChromeClient(com.getcapacitor.Bridge bridge) {
            super(bridge);
        }

        @Override
        public void onPermissionRequest(final PermissionRequest request) {
            boolean wantsAudio = false;
            for (String res : request.getResources()) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                    wantsAudio = true;
                }
            }
            if (wantsAudio && !granted(Manifest.permission.RECORD_AUDIO)) {
                pendingAudioRequest = request;
                ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[] { Manifest.permission.RECORD_AUDIO, Manifest.permission.MODIFY_AUDIO_SETTINGS },
                    REQ_WEB_AUDIO
                );
                return;
            }
            // Permission already granted (or not a microphone request): let Capacitor answer.
            super.onPermissionRequest(request);
        }

        @Override
        public void onGeolocationPermissionsShowPrompt(final String origin, final GeolocationPermissions.Callback callback) {
            boolean fine = granted(Manifest.permission.ACCESS_FINE_LOCATION);
            boolean coarse = granted(Manifest.permission.ACCESS_COARSE_LOCATION);
            if (!fine && !coarse && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingGeoCallback = callback;
                pendingGeoOrigin = origin;
                ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[] { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION },
                    REQ_WEB_LOCATION
                );
                return;
            }
            super.onGeolocationPermissionsShowPrompt(origin, callback);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == REQ_WEB_AUDIO && pendingAudioRequest != null) {
            final PermissionRequest request = pendingAudioRequest;
            pendingAudioRequest = null;
            runOnUiThread(() -> {
                if (granted(Manifest.permission.RECORD_AUDIO)) {
                    List<String> audio = new ArrayList<>();
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            audio.add(res);
                        }
                    }
                    request.grant(audio.toArray(new String[0]));
                } else {
                    request.deny();
                }
            });
            return;
        }
        if (requestCode == REQ_WEB_LOCATION && pendingGeoCallback != null) {
            final GeolocationPermissions.Callback callback = pendingGeoCallback;
            final String origin = pendingGeoOrigin;
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
            boolean ok = granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION);
            callback.invoke(origin, ok, false);
            return;
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }
}
