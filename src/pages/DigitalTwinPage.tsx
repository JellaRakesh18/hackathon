import React, { useEffect, useRef, useState } from 'react';
import { Layers3 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';

export const DigitalTwinPage: React.FC = () => {
  const { state } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [waterSurgeM, setWaterSurgeM] = useState(2.2);
  const [rotationDeg, setRotationDeg] = useState(32);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !state) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark atmospheric gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#040914');
    bg.addColorStop(1, '#0b1730');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const rad = (rotationDeg * Math.PI) / 180;
    const project = (gx: number, gy: number, elev: number) => {
      const rx = gx * Math.cos(rad) - gy * Math.sin(rad);
      const ry = gx * Math.sin(rad) + gy * Math.cos(rad);
      return {
        x: w / 2 + rx * 28,
        y: h * 0.56 + ry * 14 - elev * 10,
      };
    };

    // Draw 3D elevation terrain mesh (Simulated Krishna River Basin Digital Twin)
    const gridN = 9;
    for (let x = -gridN; x < gridN; x++) {
      for (let y = -gridN; y < gridN; y++) {
        const riverDip = Math.abs(y + Math.sin(x * 0.45) * 1.6) < 1.8 ? -1.4 : 1.2 + Math.cos(x * 0.4) * 0.9;
        const p1 = project(x, y, riverDip);
        const p2 = project(x + 1, y, riverDip);
        const p3 = project(x + 1, y + 1, riverDip);
        const p4 = project(x, y + 1, riverDip);

        const isFlooded = riverDip < waterSurgeM - 1.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.closePath();
        ctx.fillStyle = isFlooded ? 'rgba(6, 182, 212, 0.38)' : 'rgba(30, 58, 95, 0.42)';
        ctx.fill();
        ctx.strokeStyle = isFlooded ? 'rgba(34, 211, 238, 0.55)' : 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }

    // Draw 3D Buildings / Shelters / Hospitals / Warehouses
    const structures = [
      { gx: -4, gy: -4, h: 3.6, color: '#38bdf8', label: 'Warehouse' },
      { gx: 3, gy: -3, h: 3.1, color: '#ec4899', label: 'Hospital' },
      { gx: -2, gy: 4, h: 2.6, color: '#a855f7', label: 'Shelter' },
      { gx: 4, gy: 3, h: 2.2, color: '#ef4444', label: 'Flood Zone' },
    ];

    structures.forEach((st) => {
      const base = project(st.gx, st.gy, 1.4);
      const top = project(st.gx, st.gy, 1.4 + st.h);
      ctx.fillStyle = st.color;
      ctx.fillRect(top.x - 10, top.y, 20, Math.max(8, base.y - top.y));
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(top.x - 10, top.y, 20, Math.max(8, base.y - top.y));
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '11px Inter, sans-serif';
      ctx.fillText(st.label, top.x - 22, top.y - 6);
    });
  }, [state, waterSurgeM, rotationDeg]);

  if (!state) return null;

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Layers3 className="w-5 h-5 text-cyan-400" />
            3D Digital Twin & Flood Elevation Preview (Optional Beta)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Lightweight isometric terrain & flood-surge simulation isolated from the primary 2D satellite map
          </p>
        </div>
        <StatusBadge label="Optional 3D Beta (Simulated Terrain)" tone="info" />
      </div>

      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block text-slate-300 font-medium mb-1">
              Simulated River Water Surge Level: {waterSurgeM.toFixed(1)}m
            </label>
            <input
              type="range"
              min={0.5}
              max={4.5}
              step={0.1}
              value={waterSurgeM}
              onChange={(e) => setWaterSurgeM(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
          <div>
            <label className="block text-slate-300 font-medium mb-1">
              Camera Azimuth Rotation: {rotationDeg}°
            </label>
            <input
              type="range"
              min={10}
              max={80}
              value={rotationDeg}
              onChange={(e) => setRotationDeg(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
        </div>

        <canvas
          ref={canvasRef}
          width={960}
          height={420}
          className="w-full rounded-xl border border-cyan-500/20 bg-slate-950"
        />
      </div>
    </div>
  );
};
