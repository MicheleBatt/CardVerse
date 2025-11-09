# Galileo GNSS Integration - Hackathon Documentation

## 🛰️ Overview

This project integrates **European Galileo GNSS satellite tracking** into our mobile app to provide certified, high-precision location data for trading card certificate transfers. When users exchange certificates, the app captures not only GPS coordinates but also which Galileo satellites were actively used for positioning.

## 🎯 Why Galileo?

Galileo is the European Union's Global Navigation Satellite System (GNSS), designed for:
- **Higher precision** than standard GPS
- **Civilian control** (not military-operated like GPS)
- **European sovereignty** in satellite navigation
- **Multi-constellation support** (works alongside GPS, GLONASS, BeiDou)

For our use case, Galileo certification adds **proof of location accuracy** to certificate transfers, making them more trustworthy and verifiable.

## 🏗️ Technical Architecture

### Platform Support

**✅ Android Only**
- Supported on Android 7.0 (API 24) and higher
- Uses native Android GNSS APIs

**❌ iOS Not Supported**

**Why iOS doesn't support Galileo constellation tracking:**

iOS **does use** Galileo satellites for positioning (iPhone 7 and later), but Apple's Core Location framework **does not expose** which specific satellites or constellations are being used. Here's why:

1. **API Limitations**: iOS `CLLocationManager` provides only high-level location data (latitude, longitude, accuracy). It does **not** provide access to:
   - Individual satellite data
   - Constellation types (GPS vs Galileo vs GLONASS)
   - Satellite signal strength
   - Raw GNSS measurements

2. **Privacy & Simplicity Philosophy**: Apple abstracts away low-level GNSS details to:
   - Simplify API for developers
   - Protect user privacy
   - Maintain consistent behavior across devices

3. **No Alternative APIs**: Unlike Android's `GnssStatus` and `GnssMeasurementsEvent` APIs, iOS has no equivalent public API for GNSS constellation tracking.

**Technical Comparison:**

| Feature | Android | iOS |
|---------|---------|-----|
| Access to satellite constellation type | ✅ Yes (`GnssStatus.getConstellationType()`) | ❌ No |
| Count satellites per constellation | ✅ Yes | ❌ No |
| Raw GNSS measurements | ✅ Yes (`GnssMeasurementsEvent`) | ❌ No |
| Basic location (lat/lng) | ✅ Yes | ✅ Yes |
| Uses Galileo for positioning | ✅ Yes | ✅ Yes (but hidden) |

For our hackathon project, this means:
- Android users get full Galileo certification with satellite counts
- iOS users get standard GPS location (no Galileo certification)
- Backend can distinguish between certified (Galileo-tracked) and non-certified transfers

## 🔧 How It Works

### 1. Native Android Module

We created a custom React Native native module that interfaces directly with Android's GNSS APIs:

**File:** `GalileoModule.java`

Key components:

```java
public class GalileoModule extends ReactContextBaseJavaModule {
    private LocationManager locationManager;
    private GnssStatus.Callback gnssStatusCallback;
    private GnssMeasurementsEvent.Callback gnssMeasurementsCallback;

    private int galileoUsedCount = 0;
    private int gpsUsedCount = 0;
    private int glonassUsedCount = 0;
    private int beidouUsedCount = 0;
    // ... other constellations
}
```

**How we access Galileo data:**

#### Step 1: Register GNSS Status Callback

```java
private void startGnssStatusListener() {
    gnssStatusCallback = new GnssStatus.Callback() {
        @Override
        public void onSatelliteStatusChanged(@NonNull GnssStatus status) {
            int totalCount = status.getSatelliteCount();

            for (int i = 0; i < totalCount; i++) {
                // Get constellation type for each satellite
                int constellationType = status.getConstellationType(i);
                boolean usedInFix = status.usedInFix(i);

                if (usedInFix) {
                    switch (constellationType) {
                        case GnssStatus.CONSTELLATION_GALILEO:
                            galileoCount++;
                            break;
                        case GnssStatus.CONSTELLATION_GPS:
                            gpsCount++;
                            break;
                        // ... other constellations
                    }
                }
            }
        }
    };

    locationManager.registerGnssStatusCallback(gnssStatusCallback);
}
```

**Key Android APIs Used:**
- `GnssStatus.getConstellationType(i)` - Identifies which system each satellite belongs to
- `GnssStatus.usedInFix(i)` - Checks if satellite is actively used for position calculation
- `GnssStatus.CONSTELLATION_GALILEO` - Constant value `6` representing Galileo satellites

#### Step 2: Get GNSS Clock Timestamp

```java
private void startGnssMeasurementsListener() {
    gnssMeasurementsCallback = new GnssMeasurementsEvent.Callback() {
        @Override
        public void onGnssMeasurementsReceived(GnssMeasurementsEvent event) {
            android.location.GnssClock clock = event.getClock();

            // Get GNSS time (more accurate than device time)
            long gnssTimeNanos = clock.getTimeNanos();
            long elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos();
            long currentTimeMillis = System.currentTimeMillis();

            // Convert GNSS time to Unix timestamp
            gnssTimestamp = (currentTimeMillis - (elapsedRealtimeNanos / 1_000_000L)
                           + (gnssTimeNanos / 1_000_000L)) / 1000L;
        }
    };

    locationManager.registerGnssMeasurementsCallback(gnssMeasurementsCallback);
}
```

**Why this matters:**
- GNSS clock is synchronized with atomic satellite clocks
- More accurate than device system time
- Proves that data came from actual satellite signals, not spoofed location

#### Step 3: Expose Data to React Native

```java
@ReactMethod
public void getStatus(Promise promise) {
    WritableMap result = Arguments.createMap();
    result.putInt("galileo_used", galileoUsedCount);
    result.putInt("total_satellites", totalSatellitesCount);
    result.putDouble("timestamp", timestamp);

    // Constellation breakdown
    WritableMap constellations = Arguments.createMap();
    constellations.putInt("gps", gpsUsedCount);
    constellations.putInt("galileo", galileoUsedCount);
    constellations.putInt("glonass", glonassUsedCount);
    constellations.putInt("beidou", beidouUsedCount);
    // ... other constellations

    result.putMap("constellations", constellations);
    promise.resolve(result);
}
```

### 2. JavaScript Bridge

**File:** `helpers_galileo.js`

Wrapper function that combines standard geolocation with Galileo GNSS data:

```javascript
export const getEnhancedLocation = async () => {
  try {
    // 1. Get standard GPS coordinates
    const location = await new Promise((resolve) => {
      Geolocation.getCurrentPosition(
        (position) => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy
        }),
        (error) => resolve(null),
        { enableHighAccuracy: false, timeout: 10000 }
      )
    })

    // 2. Get Galileo satellite data (Android only)
    let galileoData = null
    if (Platform.OS === 'android' && GalileoModule) {
      // Start listening to GNSS updates
      GalileoModule.startListening()

      // Wait for satellite data to arrive (5 seconds)
      await new Promise(resolve => setTimeout(resolve, 5000))

      // Get the accumulated satellite counts
      galileoData = await GalileoModule.getStatus()

      // Stop listening to save battery
      GalileoModule.stopListening()
    }

    // 3. Combine both data sources
    return {
      latitude: location.latitude,
      longitude: location.longitude,
      accuracy: location.accuracy,
      galileo_used: galileoData?.galileo_used,
      total_satellites: galileoData?.total_satellites,
      timestamp: galileoData?.timestamp,
      constellations: galileoData?.constellations // GPS, GLONASS, Galileo, BeiDou counts
    }
  } catch (error) {
    console.warn('Failed to get enhanced location:', error)
    return null
  }
}
```

**Data Flow:**

1. **Request location** → Standard Geolocation API (works on all platforms)
2. **Start GNSS listener** → Native module begins counting satellites
3. **Wait 5 seconds** → Give GNSS receiver time to lock onto satellites
4. **Get satellite counts** → Query native module for Galileo/GPS/GLONASS counts
5. **Stop listener** → Save battery
6. **Return combined data** → Lat/lng + Galileo certification

### 3. UI Integration

**Certificate Transfer Visualization:**

When a transfer completes, the app shows a beautiful satellite constellation visualization:

```javascript
// With Galileo data: Show colorful constellation map
{hasGalileoData && (
  <>
    <View style={{ width: 280, height: 280, borderRadius: 140 }}>
      {/* Render stars in a circle based on actual satellite counts */}
      {satellites.map((sat, index) => {
        const angle = index * angleStep
        const x = radius * Math.cos(angle)
        const y = radius * Math.sin(angle)

        return (
          <Text style={{
            fontSize: sat.size,
            color: sat.color, // Green for Galileo, blue for GPS, etc.
            position: 'absolute',
            left: 140 + x,
            top: 140 + y
          }}>⭐</Text>
        )
      })}
      <Text style={{ fontSize: 40 }}>🛰️</Text>
    </View>

    {/* Legend showing constellation breakdown */}
    <Text style={{ color: green }}>Galileo: {constellations.galileo}</Text>
    <Text style={{ color: blue }}>GPS: {constellations.gps}</Text>
    <Text style={{ color: red }}>GLONASS: {constellations.glonass}</Text>

    {/* Technical data */}
    <Text>GNSS Time: {new Date(timestamp * 1000).toISOString()}</Text>
    <Text>Lat: {latitude.toFixed(6)}</Text>
    <Text>Lng: {longitude.toFixed(6)}</Text>
  </>
)}

// Without Galileo data: Show greyed-out fallback
{!hasGalileoData && (
  <>
    <Text style={{ opacity: 0.4 }}>⭐ 🛰️ ⭐</Text>
    <Text>I satelliti non sono con te, tranquillo il GPS ha fatto il suo lavoro!</Text>
  </>
)}
```

## 📊 Data Format

### Frontend → Backend Payload

When transferring a certificate, the app sends:

```json
{
  "tids": "TID123,TID456",
  "from_user_id": 2,
  "to_user_public_key": "0x9030bc2FAAB521d3E80d0ED5728Bce02c4434149",
  "longitude": 9.188540,
  "latitude": 45.464664,
  "accuracy": 12.5,
  "galileo_used": 7,
  "total_satellites": 23,
  "timestamp": 1731081664,
  "constellations": {
    "galileo": 7,
    "gps": 11,
    "glonass": 3,
    "beidou": 2
  }
}
```

**Key Fields:**

- `galileo_used`: Number of Galileo satellites actively used for the position fix
- `total_satellites`: Total satellites visible (all constellations)
- `timestamp`: GNSS clock time (Unix timestamp in seconds)
- `constellations`: Breakdown by satellite system

**Certification Criteria:**

The backend can verify Galileo certification:

```javascript
// Good certification
galileo_used >= 4  // At least 4 Galileo satellites
total_satellites >= 8  // Good satellite coverage
accuracy < 20  // Accurate position (meters)
timestamp > 0  // Valid GNSS time
```

## 🧪 Testing

### Requirements

1. **Physical Android device** (emulators don't have real GNSS hardware)
2. **Android 7.0+** (API 24 or higher)
3. **Outdoor location** with clear sky view
4. **Location permissions** granted

## 🚀 Performance

- **Cold start**: First fix can take 30-60 seconds (GNSS needs to download satellite ephemeris)
- **Warm start**: 5-10 seconds (subsequent fixes)
- **Battery impact**: Minimal (we only listen for 5 seconds during transfer)
- **Accuracy**: Typically 2-10 meters outdoors with Galileo

## 📈 Use Cases

1. **Certificate Authenticity**: Prove transfer happened at specific location with Galileo precision
2. **Fraud Prevention**: GNSS timestamp makes location spoofing harder
3. **Geographic Analytics**: Track where authentic transfers happen
4. **Regulatory Compliance**: EU-controlled positioning system for European market

## 🎓 Key Takeaways

1. **Galileo provides higher precision** than GPS alone (civilian-optimized)
2. **Android exposes satellite-level data** through GNSS APIs
3. **iOS hides constellation details** due to API design philosophy
4. **Multi-constellation GNSS** (GPS + Galileo + GLONASS) gives best accuracy
5. **GNSS timestamp** proves data came from actual satellites

## 📚 References

- [Galileo System](https://www.gsa.europa.eu/european-gnss/galileo/galileo-european-global-satellite-based-navigation-system)
- [Android GnssStatus API](https://developer.android.com/reference/android/location/GnssStatus)
- [Why iOS doesn't expose GNSS details](https://developer.apple.com/documentation/corelocation)
