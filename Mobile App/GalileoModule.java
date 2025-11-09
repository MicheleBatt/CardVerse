package it.gamevisionitalia.aigrading;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.GnssMeasurementsEvent;
import android.location.GnssStatus;
import android.location.LocationManager;
import android.os.Build;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.annotation.RequiresApi;
import androidx.core.app.ActivityCompat;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

public class GalileoModule extends ReactContextBaseJavaModule {
    private static final String TAG = "GalileoModule";
    private static final String EVENT_GALILEO_STATUS = "GalileoStatus";

    private final ReactApplicationContext reactContext;
    private LocationManager locationManager;
    private GnssStatus.Callback gnssStatusCallback;
    private GnssMeasurementsEvent.Callback gnssMeasurementsCallback;

    private int galileoUsedCount = 0;
    private int gpsUsedCount = 0;
    private int glonassUsedCount = 0;
    private int beidouUsedCount = 0;
    private int qzssUsedCount = 0;
    private int sbasUsedCount = 0;
    private int totalSatellitesCount = 0;
    private float accuracy = 0.0f;
    private long timestamp = 0;
    private long gnssTimestamp = 0; // GNSS clock timestamp (more accurate)
    private boolean isListening = false;

    public GalileoModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
        this.locationManager = (LocationManager) reactContext.getSystemService(Context.LOCATION_SERVICE);
    }

    @NonNull
    @Override
    public String getName() {
        return "GalileoModule";
    }

    @ReactMethod
    public void getStatus(Promise promise) {
        try {
            WritableMap result = Arguments.createMap();
            result.putInt("galileo_used", galileoUsedCount);
            result.putInt("total_satellites", totalSatellitesCount);
            result.putDouble("accuracy", accuracy);
            result.putDouble("timestamp", timestamp);

            // Add detailed satellite constellation breakdown
            WritableMap constellations = Arguments.createMap();
            constellations.putInt("gps", gpsUsedCount);
            constellations.putInt("glonass", glonassUsedCount);
            constellations.putInt("galileo", galileoUsedCount);
            constellations.putInt("beidou", beidouUsedCount);
            constellations.putInt("qzss", qzssUsedCount);
            constellations.putInt("sbas", sbasUsedCount);
            result.putMap("constellations", constellations);

            promise.resolve(result);
        } catch (Exception e) {
            promise.reject("ERROR", e.getMessage());
        }
    }

    @ReactMethod
    public void startListening() {
        Log.d(TAG, "startListening() called");
        Log.d(TAG, "Android SDK: " + Build.VERSION.SDK_INT);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            Log.e(TAG, "GNSS API requires Android N (API 24) or higher");
            sendEvent("error", "GNSS API requires Android N or higher");
            return;
        }

        if (isListening) {
            Log.d(TAG, "Already listening to GNSS updates");
            return;
        }

        if (ActivityCompat.checkSelfPermission(reactContext, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            Log.e(TAG, "Location permission not granted");
            sendEvent("error", "Location permission not granted");
            return;
        }

        Log.d(TAG, "Permission granted, starting listeners...");
        startGnssStatusListener();
        startGnssMeasurementsListener();
        isListening = true;
        Log.d(TAG, "✅ Started listening to GNSS updates");
    }

    @ReactMethod
    public void stopListening() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
            return;
        }

        if (!isListening) {
            return;
        }

        if (gnssStatusCallback != null) {
            locationManager.unregisterGnssStatusCallback(gnssStatusCallback);
            gnssStatusCallback = null;
        }

        if (gnssMeasurementsCallback != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            locationManager.unregisterGnssMeasurementsCallback(gnssMeasurementsCallback);
            gnssMeasurementsCallback = null;
        }

        // Reset GNSS timestamp when stopping
        gnssTimestamp = 0;

        isListening = false;
        Log.d(TAG, "Stopped listening to GNSS updates");
    }

    @RequiresApi(api = Build.VERSION_CODES.N)
    private void startGnssStatusListener() {
        gnssStatusCallback = new GnssStatus.Callback() {
            @Override
            public void onSatelliteStatusChanged(@NonNull GnssStatus status) {
                int galileoCount = 0;
                int gpsCount = 0;
                int glonassCount = 0;
                int beidouCount = 0;
                int qzssCount = 0;
                int sbasCount = 0;
                int totalCount = status.getSatelliteCount();

                Log.d(TAG, "📡 onSatelliteStatusChanged - Total satellites: " + totalCount);

                for (int i = 0; i < totalCount; i++) {
                    int constellationType = status.getConstellationType(i);
                    boolean usedInFix = status.usedInFix(i);

                    String constName = getConstellationName(constellationType);
                    Log.d(TAG, "  Sat #" + i + ": " + constName + " (used: " + usedInFix + ")");

                    if (usedInFix) {
                        switch (constellationType) {
                            case GnssStatus.CONSTELLATION_GPS:
                                gpsCount++;
                                break;
                            case GnssStatus.CONSTELLATION_GLONASS:
                                glonassCount++;
                                break;
                            case GnssStatus.CONSTELLATION_GALILEO:
                                galileoCount++;
                                break;
                            case GnssStatus.CONSTELLATION_BEIDOU:
                                beidouCount++;
                                break;
                            case GnssStatus.CONSTELLATION_QZSS:
                                qzssCount++;
                                break;
                            case GnssStatus.CONSTELLATION_SBAS:
                                sbasCount++;
                                break;
                        }
                    }
                }

                // Update all constellation counts
                galileoUsedCount = galileoCount;
                gpsUsedCount = gpsCount;
                glonassUsedCount = glonassCount;
                beidouUsedCount = beidouCount;
                qzssUsedCount = qzssCount;
                sbasUsedCount = sbasCount;
                totalSatellitesCount = totalCount;

                Log.d(TAG, "📊 Satellites breakdown - GPS: " + gpsCount + ", GLONASS: " + glonassCount +
                           ", Galileo: " + galileoCount + ", BeiDou: " + beidouCount +
                           ", QZSS: " + qzssCount + ", SBAS: " + sbasCount);

                // Only set timestamp if Galileo satellites are actively used
                if (galileoCount > 0) {
                    // Prefer GNSS timestamp if available, otherwise use device time
                    timestamp = gnssTimestamp > 0 ? gnssTimestamp : System.currentTimeMillis() / 1000;
                    Log.d(TAG, "✅ Galileo satellites used: " + galileoCount + " (timestamp: " + timestamp + ")");
                } else {
                    timestamp = 0; // No Galileo satellites, no timestamp
                    Log.d(TAG, "⚠️ No Galileo satellites used (GPS: " + gpsCount + ", total: " + totalCount + ")");
                }

                sendGalileoUpdate();
            }

            @Override
            public void onStarted() {
                Log.d(TAG, "GNSS started");
            }

            @Override
            public void onStopped() {
                Log.d(TAG, "GNSS stopped");
            }

            @Override
            public void onFirstFix(int ttffMillis) {
                Log.d(TAG, "First fix obtained in " + ttffMillis + "ms");
            }
        };

        try {
            locationManager.registerGnssStatusCallback(gnssStatusCallback, null);
        } catch (SecurityException e) {
            Log.e(TAG, "Failed to register GNSS status callback: " + e.getMessage());
        }
    }

    @RequiresApi(api = Build.VERSION_CODES.N)
    private void startGnssMeasurementsListener() {
        gnssMeasurementsCallback = new GnssMeasurementsEvent.Callback() {
            @Override
            public void onGnssMeasurementsReceived(GnssMeasurementsEvent event) {
                // Extract timestamp and accuracy from GNSS clock
                android.location.GnssClock clock = event.getClock();

                // getTimeNanos() returns time in nanoseconds since device boot (not GPS epoch!)
                // We need to convert this to Unix timestamp
                long gnssTimeNanos = clock.getTimeNanos();

                // Get current elapsed time since boot in nanoseconds
                long elapsedRealtimeNanos = android.os.SystemClock.elapsedRealtimeNanos();

                // Get current Unix timestamp in milliseconds
                long currentTimeMillis = System.currentTimeMillis();

                // Calculate the offset between GNSS time and elapsed realtime
                // (GNSS clock might have slight drift from system clock)
                long offsetNanos = gnssTimeNanos - elapsedRealtimeNanos;

                // Calculate Unix timestamp from GNSS time
                // Unix timestamp = current time - elapsed time + GNSS time
                gnssTimestamp = (currentTimeMillis - (elapsedRealtimeNanos / 1_000_000L) + (gnssTimeNanos / 1_000_000L)) / 1000L;

                Log.d(TAG, "GNSS Clock timestamp: " + gnssTimestamp + " (offset: " + (offsetNanos / 1_000_000L) + " ms)");

                // Use time uncertainty as a proxy for accuracy (in nanoseconds)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    if (clock.hasTimeUncertaintyNanos()) {
                        // Convert nanoseconds to meters (rough approximation: c * time_uncertainty)
                        double timeUncertaintySeconds = clock.getTimeUncertaintyNanos() / 1e9;
                        accuracy = (float) (timeUncertaintySeconds * 299792458.0); // speed of light
                    }
                }
            }

            @Override
            public void onStatusChanged(int status) {
                Log.d(TAG, "GNSS Measurements status changed: " + status);
            }
        };

        try {
            locationManager.registerGnssMeasurementsCallback(gnssMeasurementsCallback, null);
        } catch (SecurityException e) {
            Log.e(TAG, "Failed to register GNSS measurements callback: " + e.getMessage());
        }
    }

    private void sendGalileoUpdate() {
        WritableMap data = Arguments.createMap();
        data.putInt("galileo_used", galileoUsedCount);
        data.putInt("total_satellites", totalSatellitesCount);
        data.putDouble("accuracy", accuracy);
        data.putDouble("timestamp", timestamp);

        sendEvent(EVENT_GALILEO_STATUS, data);
    }

    private void sendEvent(String eventName, Object data) {
        if (reactContext.hasActiveCatalystInstance()) {
            if (data instanceof String) {
                WritableMap errorData = Arguments.createMap();
                errorData.putString("error", (String) data);
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                    .emit(eventName, errorData);
            } else {
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                    .emit(eventName, data);
            }
        }
    }

    private String getConstellationName(int type) {
        switch (type) {
            case GnssStatus.CONSTELLATION_GPS: return "GPS";
            case GnssStatus.CONSTELLATION_SBAS: return "SBAS";
            case GnssStatus.CONSTELLATION_GLONASS: return "GLONASS";
            case GnssStatus.CONSTELLATION_QZSS: return "QZSS";
            case GnssStatus.CONSTELLATION_BEIDOU: return "BEIDOU";
            case GnssStatus.CONSTELLATION_GALILEO: return "GALILEO";
            default:
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == GnssStatus.CONSTELLATION_IRNSS) {
                    return "IRNSS";
                }
                return "UNKNOWN(" + type + ")";
        }
    }
}
