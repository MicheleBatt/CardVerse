# 🌍 Cardverse Component - Technical Documentation

## 📋 Table of Contents
- [Overview](#-overview)
- [Architecture](#-architecture)
- [Satellite Imagery Integration](#-satellite-imagery-integration)
- [Geographic Coordinate System](#-geographic-coordinate-system)
- [Data Flow](#-data-flow)
- [Technical Implementation](#-technical-implementation)
- [Key Features](#-key-features)
- [Performance Optimizations](#-performance-optimizations)

---

## 🎯 Overview

The **Cardverse** component is a sophisticated React-based geographic visualization system that renders the complete transfer history of grading certificates on an interactive satellite map. It seamlessly integrates real-world satellite imagery from the European Space Agency's Copernicus program with precise geolocation data acquired via the Galileo satellite navigation system.

### Core Functionality

```
┌─────────────────────────────────────────────────────────────┐
│                      Cardverse Component                     │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌────────────────┐         ┌──────────────────┐           │
│  │   Copernicus   │────────▶│  Satellite Map   │           │
│  │ Sentinel-2 API │         │   Base Layer     │           │
│  └────────────────┘         └──────────────────┘           │
│                                      │                       │
│                                      ▼                       │
│  ┌────────────────┐         ┌──────────────────┐           │
│  │   AiGrading    │────────▶│  Geographic Pins │           │
│  │   Database     │         │   (Movements)    │           │
│  └────────────────┘         └──────────────────┘           │
│                                      │                       │
│                                      ▼                       │
│                             ┌──────────────────┐            │
│                             │  Animated Arcs   │            │
│                             │ (Transfer Paths) │            │
│                             └──────────────────┘            │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 🏗️ Architecture

### Component Structure

The Cardverse component consists of two main sub-components:

1. **Cardverse** (Main Container)
   - Manages the overall layout and UI controls
   - Handles the display toggle for transfer arcs
   - Renders the movements list with timestamp and coordinate details

2. **MovementsMap** (Map Renderer)
   - Initializes and manages the Leaflet map instance
   - Fetches and renders satellite tiles from Copernicus
   - Places geographic markers at precise Galileo-acquired coordinates
   - Animates transfer paths between movements

---

## 🛰️ Satellite Imagery Integration

### Copernicus Sentinel-2 Cloudless Layer

The component leverages **EOX Sentinel-2 cloudless 2024** imagery, a state-of-the-art satellite basemap provided by the European Space Agency's Copernicus program.

#### Technical Implementation

```javascript
// Line 170-177 in Cardverse.jsx
L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg', {
    attribution: '&copy; <a href="https://s2maps.eu">Sentinel-2 cloudless by EOX</a> &copy; <a href="https://www.esa.int/ESA">ESA</a>',
    maxZoom: 18,
    minZoom: 2,
    tileSize: 256,
    updateWhenZooming: false,
    updateWhenIdle: true,
}).addTo(map);
```

#### Why Sentinel-2?

| Feature | Description |
|---------|-------------|
| 🌐 **Global Coverage** | Worldwide high-resolution imagery |
| ☁️ **Cloud-Free** | Algorithmically processed to remove cloud cover |
| 📅 **Up-to-Date** | 2024 imagery with recent data |
| 🎨 **True Color** | Natural RGB rendering for realistic visualization |
| 📏 **High Resolution** | Up to 10m/pixel resolution |

### Tile Loading Strategy

The component implements an optimized tile loading strategy:
- **Lazy Loading**: Tiles are loaded only when the map viewport requires them
- **Idle Update**: `updateWhenIdle: true` ensures tiles load after user interactions complete
- **Zoom Optimization**: `updateWhenZooming: false` prevents unnecessary tile requests during zoom transitions

---

## 📍 Geographic Coordinate System

### Galileo Satellite Navigation

All geographic coordinates displayed on the map are acquired through the **Galileo** satellite navigation system, Europe's own global navigation satellite system (GNSS).

#### Data Acquisition Flow

```
┌─────────────────────────────────────────────────────────────┐
│                   Coordinate Acquisition                     │
└─────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────┐
│  Galileo Satellites │  ← European GNSS constellation
└─────────────────────┘
         │
         │ Transmit positioning signals
         ▼
┌─────────────────────┐
│ Mobile Smartphone   │  ← AiGrading Mobile App
└─────────────────────┘
         │
         │ Calculate precise coordinates
         ▼
┌─────────────────────┐
│   Latitude (φ)      │  ← WGS84 coordinate system
│   Longitude (λ)     │
│   Timestamp         │
└─────────────────────┘
         │
         │ HTTP API request
         ▼
┌─────────────────────┐
│  AiGrading Database │  ← PostgreSQL with PostGIS
└─────────────────────┘
         │
         │ Query movements
         ▼
┌─────────────────────┐
│ Cardverse Component │  ← React + Leaflet rendering
└─────────────────────┘
```

### Coordinate Precision

Galileo provides positioning accuracy of:
- **Standard mode**: 1-2 meters horizontal accuracy
- **High-accuracy mode**: Sub-meter precision

Each movement record stores:
```javascript
{
  latitude: 45.464203,      // Decimal degrees (WGS84)
  longitude: 9.189982,      // Decimal degrees (WGS84)
  galileo_timestamp: 1234567890,  // Unix timestamp from satellite
  date: "2024-01-15",
  time: "14:30:22"
}
```

---

## 🔄 Data Flow

### Complete Data Pipeline

```
1️⃣ MOBILE APP (Transfer Event)
   ├─ User performs certificate transfer
   ├─ Galileo satellites provide position
   └─ Location data sent to backend
          ↓
2️⃣ BACKEND DATABASE (Storage)
   ├─ Movement record created
   ├─ Latitude/Longitude stored (WGS84)
   ├─ Galileo timestamp preserved
   └─ Associated with certificate ID
          ↓
3️⃣ WEB APPLICATION (Request)
   ├─ User views certificate page
   ├─ Component receives movements array
   └─ Valid coordinates filtered
          ↓
4️⃣ MAP INITIALIZATION (Rendering)
   ├─ Leaflet map instance created
   ├─ Copernicus tiles fetched
   ├─ Markers placed at coordinates
   └─ Transfer arcs animated
          ↓
5️⃣ USER INTERACTION (Display)
   ├─ Interactive map with satellite imagery
   ├─ Clickable markers with details
   └─ Visual transfer history
```

---

## 💻 Technical Implementation

### Map Initialization

The component uses an **IntersectionObserver** to defer map initialization until the container is visible, optimizing performance:

```javascript
// Lines 147-332
const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting && !mapInstanceRef.current && mapRef.current) {
            // Initialize map only when visible
            const map = L.map(mapRef.current, {
                scrollWheelZoom: true,
                dragging: true,
                zoomControl: true,
                // ... additional configuration
            }).setView(
                [validMovements[0].latitude, validMovements[0].longitude],
                6
            );

            // Add Copernicus satellite tiles
            L.tileLayer('https://tiles.maps.eox.at/wmts/...').addTo(map);
        }
    });
}, { threshold: 0.1 });
```

### Custom Marker Icons

Each movement type has a distinct icon rendered as an SVG pin:

```javascript
// Lines 11-34: SVG marker generation
const createPurpleMarkerSVG = (size, iconUrl, movementType, isHover = false) => {
  return `
    <svg width="${width}" height="${height}" viewBox="-2 -2 29 45">
      <path d="M12.5 0C5.6 0 0 5.6 0 12.5c0 1.9 0.4 3.7 1.2 5.3L12.5 41l11.3-23.2..."
            fill="#4F9BE9" stroke="#fff" stroke-width="1.5"/>
      <image href="${iconUrl}" x="${iconX}" y="${iconY}" width="${iconSize}" height="${iconSize}"/>
    </svg>
  `;
};
```

#### Movement Types

| Type | Icon | Description |
|------|------|-------------|
| 🏢 **grader_company** | AiGrading logo | Certificate at grading company |
| 🤝 **transfer** | Handshake | Transfer to new owner |
| 🏠 **customer** | Home | Certificate at customer location |

### Animated Transfer Arcs

The component visualizes the transfer path using **Bézier curves** with animated drawing:

```javascript
// Lines 88-126: Bézier curve calculation
const calculateBezierCurve = (start, end, curvature = 0.3) => {
    const midLat = (start[0] + end[0]) / 2;
    const midLon = (start[1] + end[1]) / 2;

    // Perpendicular offset for curve
    const controlPoint = [midLat + offsetLat, midLon + offsetLon];

    // Generate curve points using quadratic Bézier formula
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const invT = 1 - t;
        const lat = invT * invT * start[0] +
                   2 * invT * t * controlPoint[0] +
                   t * t * end[0];
        // ...
    }
};
```

#### Animation Technique

1. **SVG Path Animation**: Uses `stroke-dasharray` and `stroke-dashoffset`
2. **Sequential Drawing**: Arcs animate one after another (1.5s each)
3. **Smooth Transitions**: CSS transitions with `ease-in-out` timing

```javascript
// Lines 276-291: Animation implementation
pathElement.style.strokeDasharray = `${pathLength}`;
pathElement.style.strokeDashoffset = `${pathLength}`;
pathElement.style.transition = 'stroke-dashoffset 1.5s ease-in-out';
setTimeout(() => {
    pathElement.style.strokeDashoffset = '0';  // Trigger animation
}, 10);
```

---

## ⚡ Key Features

### 1. Interactive Hover Effects

Moving the mouse over a movement in the list enlarges the corresponding map marker:

```javascript
// Lines 454-468: Hover handlers
const handleMouseEnter = (event) => {
    const index = parseInt(event.currentTarget.getAttribute('data-movement-index'));
    markersRef.current[index].setIcon(createHoverIcon(movement));  // 2x size
};

const handleMouseLeave = (event) => {
    markersRef.current[index].setIcon(createNormalIcon(movement));  // Normal size
};
```

### 2. Responsive Design

The component adapts to different screen sizes:
- **Desktop**: Map (75%) + Movement list (25%)
- **Mobile**: Full-width map + stacked movement list

### 3. Toggle-able Transfer Paths

Users can show/hide the animated arcs:

```javascript
// Lines 532-549: Arc toggle control
<input
  type="checkbox"
  checked={showArcs}
  onChange={(e) => setShowArcs(e.target.checked)}
/>
```

### 4. Smart Bounds Fitting

The map automatically adjusts to show all movements:

```javascript
// Lines 313-317
if (bounds.length > 1) {
    map.fitBounds(bounds, { padding: [50, 50] });
} else if (bounds.length === 1) {
    map.setView(bounds[0], 10);
}
```

---

## 🚀 Performance Optimizations

### Lazy Initialization
- Map only initializes when scrolled into view
- Uses **IntersectionObserver API** for efficient viewport detection

### Efficient Tile Loading
```javascript
updateWhenZooming: false,  // Don't reload tiles during zoom
updateWhenIdle: true,      // Load tiles after user stops interacting
```

### Canvas vs SVG Rendering
```javascript
preferCanvas: false,  // Use SVG for better quality with limited markers
```

### Memory Management
```javascript
// Lines 339-345: Cleanup on unmount
return () => {
    observer.disconnect();
    if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();  // Destroy map instance
        mapInstanceRef.current = null;
    }
};
```

---

## 🌐 Integration Points

### Backend Requirements

The component expects a `movements` array with this structure:

```typescript
interface Movement {
  latitude: number;           // Required: WGS84 decimal degrees
  longitude: number;          // Required: WGS84 decimal degrees
  date: string;              // ISO date format
  time: string;              // HH:mm:ss format
  galileo_timestamp?: number; // Unix timestamp from Galileo
  type: 'grader_company' | 'transfer' | 'customer';
  location?: string;         // Optional: Human-readable location
}
```

### Database Schema (Expected)

The movements are stored in the AiGrading database with the following attributes:
- **Geographic coordinates**: Captured via smartphone GPS/Galileo receiver
- **Timestamp**: Precise moment of transfer event
- **Movement type**: Classification of the transfer event
- **Certificate association**: Foreign key to the grading certificate

---

## 📊 Visualization Statistics

### Map Specifications
- **Zoom Range**: Level 2 (world) to 18 (street level)
- **Tile Size**: 256x256 pixels
- **Coordinate System**: WGS84 (EPSG:4326)
- **Projection**: Web Mercator (EPSG:3857)

### Animation Timings
- **Arc Drawing Duration**: 1.5 seconds per arc
- **Arc Sequence Delay**: 1.0 second between arcs
- **Hover Animation**: Instant (CSS transition)

---

## 🔐 Data Integrity

### Coordinate Validation

```javascript
// Lines 138-144: Movement validation
const validMovements = movements.filter(
    movement => movement.latitude && movement.longitude
);

// Lines 185-189: Numeric validation
const lat = parseFloat(movement.latitude);
const lon = parseFloat(movement.longitude);
if (!isNaN(lat) && !isNaN(lon)) {
    // Valid coordinate - render marker
}
```

### Galileo Timestamp Preservation

The component displays the original Galileo satellite timestamp when available:

```javascript
// Line 616-617
{isDefined(movement.galileo_timestamp) && movement.galileo_timestamp > 0
  ? I18n.t('js.certificatePage.cardVerse.movements.galileoTimestamp') + ': '
    + movement.galileo_timestamp.toString()
  : ''}
```

---

## 🎨 Visual Design

### Color Scheme
- **Map Pins**: `#4F9BE9` (AiGrading Blue)
- **Transfer Arcs**: `#FF8C00` (Orange)
- **Hover State**: Enlarged 2x with same color

### Icon System
- **Company**: AiGrading logo (colored)
- **Transfer**: Handshake icon (white on blue)
- **Customer**: Home icon (white on blue)

---

## 📚 Dependencies

### Core Libraries
- **React**: ^18.x (Component framework)
- **Leaflet**: ^1.9.x (Interactive map library)
- **leaflet/dist/leaflet.css**: Required styles

### External APIs
- **EOX Sentinel-2 Tiles**: `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/`
- **Copernicus/ESA**: European Space Agency satellite imagery

---

## 🔮 Future Enhancements

### Potential Improvements
1. **Real-time Tracking**: WebSocket updates for live movements
2. **3D Visualization**: Three.js integration for globe view
3. **Clustering**: Marker clustering for certificates with many transfers
4. **Time Slider**: Animated playback of transfer history
5. **Export**: PDF/PNG export of movement maps
6. **Analytics**: Heat maps showing transfer hotspots

---

## 📝 Summary

The **Cardverse** component represents a sophisticated integration of:
- 🛰️ **European Space Technology**: Copernicus Sentinel-2 imagery + Galileo navigation
- 🗺️ **Geographic Information Systems**: Leaflet mapping with WGS84 coordinates
- 🎨 **Modern Web Development**: React hooks, SVG animations, responsive design
- 📊 **Data Visualization**: Interactive markers, animated paths, hover effects

This component transforms raw satellite coordinates into an intuitive visual representation of a certificate's physical journey, providing transparency and traceability in the grading industry.

---

**Powered by:**
- 🇪🇺 Copernicus Programme (European Union)
- 🛰️ Galileo Satellite Navigation (European Space Agency)
- 📍 AiGrading Geographic Database
- ⚛️ React + Leaflet Technology Stack

---

*Documentation generated for AiGrading Cardverse Component*
*Last Updated: 2025*
