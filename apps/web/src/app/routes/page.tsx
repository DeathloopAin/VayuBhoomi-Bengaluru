"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Fuel, Route, Sparkles, Truck } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { TruckRoute } from "@/lib/types";
import { AnimatedCounter } from "@/components/AnimatedCounter";

interface RoutesPayload {
  summary: {
    total_routes: number;
    total_trucks: number;
    avg_distance_saved_pct: number;
    total_diesel_saved_liters_day: number;
    total_co2e_saved_kg_day: number;
    annual_co2e_saved_tonnes: number;
  };
  routes: TruckRoute[];
}

export default function RoutesPage() {
  const [data, setData] = useState<RoutesPayload | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  useEffect(() => {
    apiFetch<RoutesPayload>("/api/v1/routes").then((res) => {
      setData(res);
      if (res.routes.length > 0) setSelectedId(res.routes[0].id);
    });
  }, []);

  const active = useMemo(
    () => data?.routes.find((r) => r.id === selectedId) || data?.routes[0] || null,
    [data, selectedId]
  );

  const svgGeometry = useMemo(() => {
    if (!active) return null;
    const allPts = [...active.baseline_path, ...active.optimized_path];
    const minLat = Math.min(...allPts.map((p) => p.lat)) - 0.012;
    const maxLat = Math.max(...allPts.map((p) => p.lat)) + 0.012;
    const minLng = Math.min(...allPts.map((p) => p.lng)) - 0.012;
    const maxLng = Math.max(...allPts.map((p) => p.lng)) + 0.012;
    const W = 720;
    const H = 400;
    const proj = (lat: number, lng: number): [number, number] => [
      ((lng - minLng) / (maxLng - minLng || 1)) * (W - 80) + 40,
      H - (((lat - minLat) / (maxLat - minLat || 1)) * (H - 80) + 40),
    ];
    const bCoords = active.baseline_path.map((p) => ({ ...p, xy: proj(p.lat, p.lng) }));
    const oCoords = active.optimized_path.map((p) => ({ ...p, xy: proj(p.lat, p.lng) }));
    const bPath = bCoords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.xy[0]} ${p.xy[1]}`).join(" ");
    const oPath = oCoords.map((p, i) => `${i === 0 ? "M" : "L"} ${p.xy[0]} ${p.xy[1]}`).join(" ");
    return { W, H, bCoords, oCoords, bPath, oPath };
  }, [active]);

  if (!data) {
    return <div className="glass-panel rounded-2xl h-96 animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Route className="w-6 h-6 text-cyan-400" />
          AI Garbage Truck Route Optimizer
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Nearest-Neighbor + 2-opt local search eliminates zigzagging across Bengaluru wards to cut diesel &amp; CO₂e.
        </p>
      </div>

      {/* Fleet KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-2xl p-4 border border-cyan-500/25">
          <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-cyan-400" /> Active Fleet
          </div>
          <div className="text-3xl font-bold font-mono text-white mt-1">
            {data.summary.total_trucks}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            across {data.summary.total_routes} BBMP corridors
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4 border border-emerald-500/25">
          <div className="text-xs text-slate-400 uppercase">Avg Distance Saved</div>
          <div className="text-3xl font-bold font-mono text-emerald-400 mt-1">
            <AnimatedCounter value={data.summary.avg_distance_saved_pct} decimals={1} suffix="%" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">via 2-opt route reordering</div>
        </div>
        <div className="glass-panel rounded-2xl p-4 border border-amber-500/25">
          <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
            <Fuel className="w-3.5 h-3.5 text-amber-400" /> Diesel Saved / Day
          </div>
          <div className="text-3xl font-bold font-mono text-amber-300 mt-1">
            <AnimatedCounter value={data.summary.total_diesel_saved_liters_day} decimals={1} suffix=" L" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">heavy compactor trucks</div>
        </div>
        <div className="glass-panel rounded-2xl p-4 border border-violet-500/25">
          <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-violet-400" /> CO₂e Avoided / Yr
          </div>
          <div className="text-3xl font-bold font-mono text-violet-300 mt-1">
            <AnimatedCounter value={data.summary.annual_co2e_saved_tonnes} decimals={1} suffix=" t" />
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {data.summary.total_co2e_saved_kg_day.toFixed(0)} kg/day fleet impact
          </div>
        </div>
      </div>

      {/* Main Route Comparison */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Route List */}
        <div className="xl:col-span-4 space-y-2.5 max-h-[480px] overflow-y-auto pr-1">
          {data.routes.map((r) => {
            const isSel = r.id === active?.id;
            return (
              <button
                key={r.id}
                onClick={() => setSelectedId(r.id)}
                className={`w-full text-left glass-panel rounded-xl p-4 border transition ${
                  isSel
                    ? "border-cyan-400/70 bg-cyan-500/10"
                    : "border-slate-800/80 hover:border-slate-600"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-cyan-300 font-bold">{r.route_code}</span>
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                    -{r.distance_saved_pct}% km
                  </span>
                </div>
                <div className="text-sm font-semibold text-white mt-1">{r.depot_name}</div>
                <div className="text-[11px] text-slate-400">→ {r.destination_facility_name}</div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mt-2">
                  <span>{r.baseline_distance_km} → {r.optimized_distance_km} km</span>
                  <span className="text-amber-300">-{r.diesel_saved_liters_day}L</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Visualizer Canvas */}
        <div className="xl:col-span-8 glass-panel rounded-2xl p-5 flex flex-col">
          {active && svgGeometry && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h2 className="text-base font-bold text-white">
                    {active.route_code}: Before vs 2-opt AI-Optimized Path
                  </h2>
                  <p className="text-xs text-slate-400">
                    {active.truck_count} trucks • Saves{" "}
                    <strong className="text-emerald-300">{active.co2e_saved_kg_day} kg CO₂e/day</strong>
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px]">
                  <span className="flex items-center gap-1.5 text-rose-300">
                    <span className="w-4 h-0.5 bg-rose-500 border-t border-dashed inline-block" /> Baseline ({active.baseline_distance_km} km)
                  </span>
                  <span className="flex items-center gap-1.5 text-cyan-300">
                    <span className="w-4 h-0.5 bg-cyan-400 inline-block" /> Optimized ({active.optimized_distance_km} km)
                  </span>
                </div>
              </div>

              <svg
                viewBox={`0 0 ${svgGeometry.W} ${svgGeometry.H}`}
                className="w-full h-[380px] rounded-xl bg-[#060C1A] border border-slate-800/80"
              >
                <defs>
                  <filter id="truckGlow" x="-50%" y="-50%" width="200%" height="200%">
                    <feGaussianBlur stdDeviation="4" result="b" />
                    <feMerge>
                      <feMergeNode in="b" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Baseline dashed route */}
                <path
                  d={svgGeometry.bPath}
                  fill="none"
                  stroke="#F43F5E"
                  strokeWidth={2}
                  strokeDasharray="6 6"
                  strokeOpacity={0.55}
                />

                {/* Optimized glowing route */}
                <path
                  id="opt-path"
                  d={svgGeometry.oPath}
                  fill="none"
                  stroke="#06B6D4"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  filter="url(#truckGlow)"
                />

                {/* Animated Compactor Truck moving smoothly along optimized path */}
                <circle r={7} fill="#10B981" stroke="#ecfdf5" strokeWidth={2} filter="url(#truckGlow)">
                  <animateMotion dur="7s" repeatCount="indefinite" path={svgGeometry.oPath} />
                </circle>

                {/* Stop Pins */}
                {svgGeometry.oCoords.map((p, idx) => {
                  const isStart = idx === 0;
                  const isEnd = idx === svgGeometry.oCoords.length - 1;
                  const color = isStart ? "#10B981" : isEnd ? "#F59E0B" : "#06B6D4";
                  return (
                    <g key={`${p.name}-${idx}`}>
                      <circle cx={p.xy[0]} cy={p.xy[1]} r={isStart || isEnd ? 8 : 5} fill={color} stroke="#050914" strokeWidth={2} />
                      <text
                        x={p.xy[0] + 10}
                        y={p.xy[1] + 4}
                        className="fill-slate-200 text-[10px] font-medium"
                        style={{ textShadow: "0 2px 6px #000" }}
                      >
                        {isStart ? "DEPOT: " : isEnd ? "PLANT: " : `${idx}. `}
                        {p.name.slice(0, 22)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
