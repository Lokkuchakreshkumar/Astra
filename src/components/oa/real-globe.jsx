"use client";

import * as React from "react";
import * as maplibregl from "maplibre-gl";

// Clean vector map style using Protomaps / OpenStreetMap vector basemap with exact getopen.so pastel palette
const MAP_STYLE = {
  version: 8,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {
    osm: {
      type: "raster",
      tiles: [
        "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "&copy; OpenStreetMap",
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: {
        "background-color": "#81d4fa",
      },
    },
    {
      id: "osm-tiles",
      type: "raster",
      source: "osm",
      paint: {
        "raster-saturation": -0.15,
        "raster-contrast": 0.05,
        "raster-brightness-min": 0.15,
      },
    },
  ],
};

const AVATAR_PINS = [
  { lng: -3.7, lat: 40.4, color: "#3b82f6", emoji: "👨‍💻", label: "Spain" },
  { lng: -0.12, lat: 51.5, color: "#a855f7", emoji: "👩‍💼", label: "UK" },
  { lng: 2.35, lat: 48.85, color: "#06b6d4", emoji: "👩‍💻", label: "France" },
  { lng: 24.93, lat: 60.17, color: "#ec4899", emoji: "👱‍♂️", label: "Finland" },
  { lng: -74.0, lat: 40.71, color: "#f59e0b", emoji: "👨‍💻", label: "US East" },
];

export function RealGlobe() {
  const mapContainerRef = React.useRef(null);
  const mapRef = React.useRef(null);
  const animRef = React.useRef(null);

  React.useEffect(() => {
    if (!mapContainerRef.current) return;

    // Initialize MapLibre GL with true 3D Globe projection
    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: MAP_STYLE,
      center: [-10, 45], // Centered over Atlantic & Western Europe
      zoom: 1.15,
      projection: "globe",
      interactive: false, // Clean background auto-rotation
      attributionControl: false,
    });

    mapRef.current = map;

    map.on("load", () => {
      // Set atmospheric glow on the globe horizon
      try {
        if (map.setSky) {
          map.setSky({
            "sky-color": "#bae6fd",
            "horizon-color": "#e0f2fe",
            "fog-color": "#ffffff",
          });
        }
      } catch (e) {
        // fallback if unsupported
      }

      // Add Visitor Avatar DOM Markers
      AVATAR_PINS.forEach((pin) => {
        const el = document.createElement("div");
        el.className = "flex items-center justify-center size-6 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.25)] border border-black/10 text-xs select-none pointer-events-none transform -translate-x-1/2 -translate-y-1/2 transition-transform";
        el.style.border = `2px solid ${pin.color}`;
        el.innerHTML = `<span style="font-size: 11px;">${pin.emoji}</span>`;

        new maplibregl.Marker({ element: el })
          .setLngLat([pin.lng, pin.lat])
          .addTo(map);
      });

      // Smooth continuous globe rotation
      let userInteracting = false;
      let centerLng = -10;

      const rotateGlobe = () => {
        if (!userInteracting && map) {
          centerLng += 0.08;
          if (centerLng > 180) centerLng = -180;
          map.setCenter([centerLng, 45]);
        }
        animRef.current = requestAnimationFrame(rotateGlobe);
      };

      animRef.current = requestAnimationFrame(rotateGlobe);
    });

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      map.remove();
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden select-none">
      {/* MapLibre 3D Globe Container */}
      <div
        ref={mapContainerRef}
        className="w-full h-full cursor-grab active:cursor-grabbing pointer-events-auto"
        style={{ minHeight: "260px" }}
      />

      {/* Atmospheric Top & Bottom Fade Gradient Overlay */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white via-white/80 to-transparent z-10" />
    </div>
  );
}
