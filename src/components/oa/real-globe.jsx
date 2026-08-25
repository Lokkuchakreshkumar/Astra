"use client";

import * as React from "react";

// Detailed continent polygon data in [longitude, latitude] format
const CONTINENTS = [
  // North America
  [
    [-168, 65], [-160, 71], [-140, 70], [-125, 75], [-100, 70], [-80, 75], [-60, 60],
    [-65, 45], [-75, 35], [-80, 25], [-90, 20], [-105, 22], [-120, 34], [-125, 48],
    [-140, 58], [-160, 58], [-168, 65]
  ],
  // Greenland
  [
    [-45, 60], [-30, 65], [-20, 75], [-30, 83], [-55, 82], [-55, 70], [-45, 60]
  ],
  // South America
  [
    [-80, 10], [-60, 12], [-35, -5], [-40, -22], [-55, -38], [-70, -55], [-75, -45],
    [-70, -20], [-80, 0], [-80, 10]
  ],
  // Eurasia / Europe & Asia
  [
    [-10, 36], [0, 42], [10, 55], [30, 70], [60, 75], [100, 78], [140, 72], [170, 66],
    [160, 45], [130, 35], [120, 25], [105, 10], [80, 12], [70, 25], [50, 25], [35, 30],
    [25, 40], [10, 36], [-10, 36]
  ],
  // Africa
  [
    [-18, 15], [-5, 36], [10, 37], [32, 31], [43, 12], [50, 10], [40, -10], [30, -32],
    [18, -35], [12, -15], [0, 5], [-15, 10], [-18, 15]
  ],
  // Australia
  [
    [115, -22], [130, -12], [145, -15], [152, -28], [140, -38], [120, -35], [115, -22]
  ]
];

// Sovereign Nodes
const NODES = [
  { name: "US-East GPU Enclave", lng: -77, lat: 38, icon: "🏢", label: "On-Prem GPU", color: "#10b981" },
  { name: "Canada Sovereign RAG", lng: -79, lat: 44, icon: "🔒", label: "Milvus RAG", color: "#3b82f6" },
  { name: "Europe Air-Gap", lng: 13, lat: 52, icon: "🛡️", label: "Air-Gap Node", color: "#8b5cf6" },
];

export function RealGlobe() {
  const canvasRef = React.useRef(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId;
    let rotation = 0; // Current globe rotation angle in radians

    const render = () => {
      rotation += 0.007; // Smooth continuous rotation speed
      const width = canvas.width;
      const height = canvas.height;
      const cx = width / 2;
      const cy = height / 2;
      const radius = width * 0.44;

      ctx.clearRect(0, 0, width, height);

      // 1. Atmosphere Rim Outer Glow
      const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.8, cx, cy, radius * 1.25);
      glowGrad.addColorStop(0, "rgba(56, 189, 248, 0.45)");
      glowGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.15)");
      glowGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // 2. Globe Sphere Clipping Path
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      // 3. Deep Ocean Background Gradient
      const oceanGrad = ctx.createRadialGradient(
        cx - radius * 0.3,
        cy - radius * 0.3,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      oceanGrad.addColorStop(0, "#38bdf8"); // Bright sky blue specular
      oceanGrad.addColorStop(0.6, "#0ea5e9"); // Vibrant ocean
      oceanGrad.addColorStop(1, "#0369a1"); // Deep atmospheric edge
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      // 4. Latitude / Longitude Graticule Lines
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);

      // Parallels (Latitudes)
      [-40, -20, 0, 20, 40, 60].forEach((lat) => {
        const phi = (lat * Math.PI) / 180;
        const rLat = radius * Math.cos(phi);
        const yLat = cy - radius * Math.sin(phi);

        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const lambda = (i / 60) * Math.PI - Math.PI / 2;
          const x = cx + rLat * Math.sin(lambda);
          const z = rLat * Math.cos(lambda);
          if (z > 0) {
            if (i === 0) ctx.moveTo(x, yLat);
            else ctx.lineTo(x, yLat);
          }
        }
        ctx.stroke();
      });

      // Meridians (Longitudes)
      for (let lngDeg = 0; lngDeg < 360; lngDeg += 45) {
        const lambda = (lngDeg * Math.PI) / 180 + rotation;
        ctx.beginPath();
        let started = false;
        for (let latDeg = -80; latDeg <= 80; latDeg += 4) {
          const phi = (latDeg * Math.PI) / 180;
          const x = cx + radius * Math.cos(phi) * Math.sin(lambda);
          const y = cy - radius * Math.sin(phi);
          const z = radius * Math.cos(phi) * Math.cos(lambda);

          if (z > 0) {
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              ctx.lineTo(x, y);
            }
          } else {
            started = false;
          }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // 5. Continents & Landmasses (True 3D Orthographic Projection)
      ctx.fillStyle = "#dcfce7"; // Clean pastel emerald landmass
      ctx.strokeStyle = "#86efac";
      ctx.lineWidth = 1.2;

      CONTINENTS.forEach((poly) => {
        ctx.beginPath();
        let first = true;
        let anyVisible = false;

        poly.forEach(([lngDeg, latDeg]) => {
          const lambda = (lngDeg * Math.PI) / 180 + rotation;
          const phi = (latDeg * Math.PI) / 180;

          // 3D Orthographic Projection Coordinates
          const x = cx + radius * Math.cos(phi) * Math.sin(lambda);
          const y = cy - radius * Math.sin(phi);
          const z = Math.cos(phi) * Math.cos(lambda);

          if (z > -0.15) {
            anyVisible = true;
            if (first) {
              ctx.moveTo(x, y);
              first = false;
            } else {
              ctx.lineTo(x, y);
            }
          }
        });

        if (anyVisible) {
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      });

      // 6. Geographic Topography Labels
      const LABELS = [
        { text: "Canada", lng: -100, lat: 56, font: "bold 8px sans-serif", color: "#166534" },
        { text: "United States", lng: -98, lat: 38, font: "bold 8px sans-serif", color: "#14532d" },
        { text: "Greenland", lng: -40, lat: 72, font: "600 7px sans-serif", color: "#047857" },
        { text: "Europe", lng: 15, lat: 50, font: "bold 8px sans-serif", color: "#166534" },
        { text: "Atlantic", lng: -35, lat: 25, font: "italic 7px sans-serif", color: "rgba(255,255,255,0.7)" },
      ];

      LABELS.forEach(({ text, lng, lat, font, color }) => {
        const lambda = (lng * Math.PI) / 180 + rotation;
        const phi = (lat * Math.PI) / 180;
        const x = cx + radius * Math.cos(phi) * Math.sin(lambda);
        const y = cy - radius * Math.sin(phi);
        const z = Math.cos(phi) * Math.cos(lambda);

        if (z > 0.25) {
          ctx.font = font;
          ctx.fillStyle = color;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(text, x, y);
        }
      });

      // 7. Spherical 3D Shading (Ambient light + specular glow)
      const sphereShade = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.35,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      sphereShade.addColorStop(0, "rgba(255, 255, 255, 0.3)");
      sphereShade.addColorStop(0.6, "rgba(0, 0, 0, 0)");
      sphereShade.addColorStop(1, "rgba(3, 105, 161, 0.7)");
      ctx.fillStyle = sphereShade;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      ctx.restore();

      // 8. Sovereign Enclave Markers & Beacons
      NODES.forEach((node) => {
        const lambda = (node.lng * Math.PI) / 180 + rotation;
        const phi = (node.lat * Math.PI) / 180;
        const x = cx + radius * Math.cos(phi) * Math.sin(lambda);
        const y = cy - radius * Math.sin(phi);
        const z = Math.cos(phi) * Math.cos(lambda);

        if (z > 0.15) {
          // Outer Ping Ring
          const pulse = (Date.now() % 1600) / 1600;
          ctx.strokeStyle = `rgba(16, 185, 129, ${1 - pulse})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, 4 + pulse * 10, 0, Math.PI * 2);
          ctx.stroke();

          // Node Marker Center Dot
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = node.color;
          ctx.beginPath();
          ctx.arc(x, y, 3, 0, Math.PI * 2);
          ctx.fill();

          // Pinned Floating Label
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
          ctx.shadowColor = "rgba(0, 0, 0, 0.15)";
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 1;

          const tagWidth = ctx.measureText(node.label).width + 12;
          const tagX = x - tagWidth / 2;
          const tagY = y - 18;

          ctx.beginPath();
          ctx.roundRect(tagX, tagY, tagWidth, 13, 6);
          ctx.fill();

          ctx.fillStyle = "#0f172a";
          ctx.font = "bold 7px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(node.label, x, tagY + 6.5);
          ctx.restore();
        }
      });

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden">
      <canvas
        ref={canvasRef}
        width={300}
        height={300}
        className="size-52 sm:size-56 max-w-full aspect-square pointer-events-none drop-shadow-[0_4px_16px_rgba(14,165,233,0.25)]"
      />
    </div>
  );
}
