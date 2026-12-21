package com.jabir.mirqah;

import android.Manifest;
import android.content.Context;
import android.hardware.GeomagneticField;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.view.Surface;
import android.view.WindowManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Native Android compass (hardware sensor fusion + True North geomagnetic declination)
 * and native GPS location grabber for Mirqah.
 */
@CapacitorPlugin(
    name = "MirqahCompass",
    permissions = {
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            }
        )
    }
)
public class MirqahCompassPlugin extends Plugin implements SensorEventListener {

    private static final float SMOOTH_ALPHA = 0.18f;
    private static final long EMIT_INTERVAL_MS = 40L; // ~25 Hz
    private static final long GPS_TIMEOUT_MS = 12000L;

    private SensorManager sensorManager;
    private Sensor rotationSensor;
    private Sensor accelSensor;
    private Sensor magSensor;

    private final float[] rotMatrix = new float[9];
    private final float[] remappedMatrix = new float[9];
    private final float[] orientation = new float[3];
    private final float[] lastAccel = new float[3];
    private final float[] lastMag = new float[3];
    private boolean hasAccel = false;
    private boolean hasMag = false;

    private boolean compassWanted = false;
    private boolean sensorsRegistered = false;
    private int lastAccuracy = SensorManager.SENSOR_STATUS_ACCURACY_MEDIUM;
    private long lastEmitMs = 0L;

    private boolean hasSmooth = false;
    private double smoothSin = 0.0;
    private double smoothCos = 1.0;

    private boolean hasDeclination = false;
    private float declinationDeg = 0f;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void startCompass(PluginCall call) {
        Double lat = call.getDouble("lat");
        Double lng = call.getDouble("lng");
        if (lat != null && lng != null) {
            updateDeclination(lat, lng);
        }

        compassWanted = true;
        boolean ok = registerSensors();
        JSObject ret = new JSObject();
        ret.put("started", ok);
        ret.put("isTrueNorth", hasDeclination);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopCompass(PluginCall call) {
        compassWanted = false;
        unregisterSensors();
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setLocation(PluginCall call) {
        Double lat = call.getDouble("lat");
        Double lng = call.getDouble("lng");
        if (lat != null && lng != null) {
            updateDeclination(lat, lng);
        }
        JSObject ret = new JSObject();
        ret.put("isTrueNorth", hasDeclination);
        ret.put("declination", declinationDeg);
        call.resolve(ret);
    }

    private void updateDeclination(double lat, double lng) {
        try {
            GeomagneticField field = new GeomagneticField(
                (float) lat,
                (float) lng,
                0f,
                System.currentTimeMillis()
            );
            declinationDeg = field.getDeclination();
            hasDeclination = true;
        } catch (Exception ignored) {
            declinationDeg = 0f;
            hasDeclination = false;
        }
    }

    private boolean registerSensors() {
        if (sensorsRegistered) return true;
        sensorManager = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sensorManager == null) return false;

        hasSmooth = false;
        hasAccel = false;
        hasMag = false;

        rotationSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR);
        if (rotationSensor != null) {
            sensorsRegistered = sensorManager.registerListener(this, rotationSensor, SensorManager.SENSOR_DELAY_UI);
            return sensorsRegistered;
        }

        accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        magSensor = sensorManager.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD);
        if (accelSensor != null && magSensor != null) {
            boolean a = sensorManager.registerListener(this, accelSensor, SensorManager.SENSOR_DELAY_UI);
            boolean m = sensorManager.registerListener(this, magSensor, SensorManager.SENSOR_DELAY_UI);
            sensorsRegistered = a && m;
            return sensorsRegistered;
        }
        return false;
    }

    private void unregisterSensors() {
        if (sensorManager != null && sensorsRegistered) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
            }
        }
        sensorsRegistered = false;
        hasSmooth = false;
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        unregisterSensors();
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (compassWanted) {
            registerSensors();
        }
    }

    @Override
    protected void handleOnDestroy() {
        compassWanted = false;
        unregisterSensors();
        super.handleOnDestroy();
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        if (sensor == null) return;
        int type = sensor.getType();
        if (type == Sensor.TYPE_ROTATION_VECTOR || type == Sensor.TYPE_MAGNETIC_FIELD) {
            lastAccuracy = accuracy;
        }
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor == null) return;

        boolean ready = false;
        int type = event.sensor.getType();
        if (type == Sensor.TYPE_ROTATION_VECTOR) {
            lastAccuracy = event.accuracy;
            SensorManager.getRotationMatrixFromVector(rotMatrix, event.values);
            ready = true;
        } else if (type == Sensor.TYPE_ACCELEROMETER) {
            System.arraycopy(event.values, 0, lastAccel, 0, 3);
            hasAccel = true;
            if (hasMag) {
                ready = SensorManager.getRotationMatrix(rotMatrix, null, lastAccel, lastMag);
            }
        } else if (type == Sensor.TYPE_MAGNETIC_FIELD) {
            lastAccuracy = event.accuracy;
            System.arraycopy(event.values, 0, lastMag, 0, 3);
            hasMag = true;
            if (hasAccel) {
                ready = SensorManager.getRotationMatrix(rotMatrix, null, lastAccel, lastMag);
            }
        }

        if (!ready) return;

        float[] useMatrix = remapForDisplay(rotMatrix);
        SensorManager.getOrientation(useMatrix, orientation);
        double magAzimuth = (Math.toDegrees(orientation[0]) + 360.0) % 360.0;
        double trueAzimuth = hasDeclination
            ? (magAzimuth + declinationDeg + 360.0) % 360.0
            : magAzimuth;

        // Circular sin/cos low-pass filter avoids 359 <-> 0 wrap-around jumps
        double rad = Math.toRadians(trueAzimuth);
        double s = Math.sin(rad);
        double c = Math.cos(rad);
        if (!hasSmooth) {
            smoothSin = s;
            smoothCos = c;
            hasSmooth = true;
        } else {
            smoothSin = smoothSin + SMOOTH_ALPHA * (s - smoothSin);
            smoothCos = smoothCos + SMOOTH_ALPHA * (c - smoothCos);
        }

        long now = System.currentTimeMillis();
        if (now - lastEmitMs < EMIT_INTERVAL_MS) return;
        lastEmitMs = now;

        double filtered = (Math.toDegrees(Math.atan2(smoothSin, smoothCos)) + 360.0) % 360.0;

        double pitchDeg = Math.toDegrees(orientation[1]);
        JSObject data = new JSObject();
        data.put("heading", Math.round(filtered * 10.0) / 10.0);
        data.put("accuracy", lastAccuracy);
        data.put("isTrueNorth", hasDeclination);
        data.put("declination", Math.round(declinationDeg * 10.0) / 10.0);
        data.put("pitch", Math.round(pitchDeg));
        notifyListeners("compassHeading", data);
    }

    private float[] remapForDisplay(float[] inR) {
        int rotation = Surface.ROTATION_0;
        try {
            if (getActivity() != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && getActivity().getDisplay() != null) {
                rotation = getActivity().getDisplay().getRotation();
            } else {
                WindowManager wm = (WindowManager) getContext().getSystemService(Context.WINDOW_SERVICE);
                if (wm != null && wm.getDefaultDisplay() != null) {
                    rotation = wm.getDefaultDisplay().getRotation();
                }
            }
        } catch (Exception ignored) {
        }

        if (rotation == Surface.ROTATION_90) {
            SensorManager.remapCoordinateSystem(inR, SensorManager.AXIS_Y, SensorManager.AXIS_MINUS_X, remappedMatrix);
            return remappedMatrix;
        } else if (rotation == Surface.ROTATION_180) {
            SensorManager.remapCoordinateSystem(inR, SensorManager.AXIS_MINUS_X, SensorManager.AXIS_MINUS_Y, remappedMatrix);
            return remappedMatrix;
        } else if (rotation == Surface.ROTATION_270) {
            SensorManager.remapCoordinateSystem(inR, SensorManager.AXIS_MINUS_Y, SensorManager.AXIS_X, remappedMatrix);
            return remappedMatrix;
        }
        return inR;
    }

    // ---------- Native GPS Location ----------

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "locationPermissionCallback");
            return;
        }
        fetchNativeLocation(call);
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        if (getPermissionState("location") == PermissionState.GRANTED) {
            fetchNativeLocation(call);
        } else {
            call.reject("Location permission was denied. Allow Location for Mirqah in your phone settings.");
        }
    }

    @SuppressWarnings("MissingPermission")
    private void fetchNativeLocation(PluginCall call) {
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            call.reject("Location service is not available on this phone.");
            return;
        }

        boolean enabled;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            enabled = lm.isLocationEnabled();
        } else {
            enabled = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
                || lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        }
        if (!enabled) {
            call.reject("Location is turned off on your phone. Turn on Location in Quick Settings and try again.");
            return;
        }

        final AtomicBoolean done = new AtomicBoolean(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            final CancellationSignal cancelSignal = new CancellationSignal();
            String primaryProvider = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && lm.isProviderEnabled(LocationManager.FUSED_PROVIDER)) {
                primaryProvider = LocationManager.FUSED_PROVIDER;
            } else if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                primaryProvider = LocationManager.GPS_PROVIDER;
            } else if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                primaryProvider = LocationManager.NETWORK_PROVIDER;
            }

            if (primaryProvider == null) {
                resolveFallbackOrReject(lm, call, done);
                return;
            }

            final Runnable timeoutTask = () -> {
                if (done.get()) return;
                cancelSignal.cancel();
                resolveFallbackOrReject(lm, call, done);
            };
            mainHandler.postDelayed(timeoutTask, GPS_TIMEOUT_MS);

            try {
                lm.getCurrentLocation(
                    primaryProvider,
                    cancelSignal,
                    getContext().getMainExecutor(),
                    location -> {
                        mainHandler.removeCallbacks(timeoutTask);
                        if (location != null) {
                            if (done.compareAndSet(false, true)) {
                                resolveLocation(call, location, false);
                            }
                        } else {
                            resolveFallbackOrReject(lm, call, done);
                        }
                    }
                );
            } catch (Exception e) {
                mainHandler.removeCallbacks(timeoutTask);
                resolveFallbackOrReject(lm, call, done);
            }
        } else {
            String provider = lm.isProviderEnabled(LocationManager.GPS_PROVIDER)
                ? LocationManager.GPS_PROVIDER
                : LocationManager.NETWORK_PROVIDER;

            final LocationListener listener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    if (location != null && done.compareAndSet(false, true)) {
                        try { lm.removeUpdates(this); } catch (Exception ignored) {}
                        resolveLocation(call, location, false);
                    }
                }
                @Override public void onStatusChanged(String p, int s, Bundle e) {}
                @Override public void onProviderEnabled(String p) {}
                @Override public void onProviderDisabled(String p) {}
            };

            mainHandler.postDelayed(() -> {
                if (done.get()) return;
                try { lm.removeUpdates(listener); } catch (Exception ignored) {}
                resolveFallbackOrReject(lm, call, done);
            }, GPS_TIMEOUT_MS);

            try {
                lm.requestSingleUpdate(provider, listener, Looper.getMainLooper());
            } catch (Exception e) {
                resolveFallbackOrReject(lm, call, done);
            }
        }
    }

    @SuppressWarnings("MissingPermission")
    private void resolveFallbackOrReject(LocationManager lm, PluginCall call, AtomicBoolean done) {
        if (!done.compareAndSet(false, true)) return;
        Location best = null;
        try {
            List<String> providers = lm.getProviders(true);
            for (String p : providers) {
                Location l = lm.getLastKnownLocation(p);
                if (l == null) continue;
                if (best == null || l.getTime() > best.getTime()) {
                    best = l;
                }
            }
        } catch (Exception ignored) {
        }

        if (best != null) {
            resolveLocation(call, best, true);
        } else {
            call.reject("Could not get a GPS fix yet. Step near a window or outdoors and try again.");
        }
    }

    private void resolveLocation(PluginCall call, Location location, boolean isCached) {
        double lat = location.getLatitude();
        double lng = location.getLongitude();
        updateDeclination(lat, lng);

        JSObject ret = new JSObject();
        ret.put("lat", lat);
        ret.put("lng", lng);
        ret.put("accuracy", location.hasAccuracy() ? location.getAccuracy() : -1);
        ret.put("provider", location.getProvider() != null ? location.getProvider() : "gps");
        ret.put("isCached", isCached);
        call.resolve(ret);
    }
}
