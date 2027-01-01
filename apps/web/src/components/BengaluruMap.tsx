"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Layers, Radar, RefreshCw } from "lucide-react";
import type {
  Facility,
  IncidentReport,
  TelemetryTick,
  WasteFlowEdge,
  ZoneSummary,
} from "@/lib/types";
import { scoreColor } from "@/lib/api";

// Geo bounds around Greater Bengaluru for crisp SVG fallback map projection
const BOUNDS = { minLng: 77.42, maxLng: 77.80, minLat: 12.80, maxLat: 13.15 };
const SVG_W = 860;
const SVG_H = 560;

function projectToSvg(lat: number, lng: number): [number, number] {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * SVG_W;
  const y = SVG_H - ((lat - BOUNDS.minLat) / (BOUNDS.maxLat - BOUNDS.minLat)) * SVG_H;
  return [x, y];
}

const FACILITY_COLORS: Record<string, string> = {
  landfill: "#F43F5E",
  composting: "#10B981",
  biomethanation: "#06B6D4",
  dwcc_mrf: "#8B5CF6",
  ewaste: "#F59E0B",
};

export function BengaluruMap({
  zones,
  facilities,
  flows,
  incidents,
  tick,
  selectedZoneCode,
  onSelectZone,
  height = 560,
  compact = false,
}: {
  zones: ZoneSummary[];
  facilities: Facility[];
  flows: WasteFlowEdge[];
  incidents: IncidentReport[];
  tick?: TelemetryTick | null;
  selectedZoneCode?: string | null;
  onSelectZone?: (code: string) => void;
  height?: number;
  compact?: boolean;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const [mapMode, setMapMode] = useState<"3d" | "schematic">("schematic");
  const [mapLoaded, setMapLoaded] = useState(false);
  const [colorBy, setColorBy] = useState<"net_zero" | "methane">("net_zero");
  const [showFlows, setShowFlows] = useState(true);
  const [showFacilities, setShowFacilities] = useState(true);
  const [showIncidents, setShowIncidents] = useState(true);
  const [hovered, setHovered] = useState<{
    title: string;
    subtitle: string;
    detail: string;
    color: string;
  } | null>(null);

  // Initialize MapLibre GL JS only when user selects "3d" Live Map mode
  useEffect(() => {
    if (mapMode !== "3d" || !mapContainerRef.current) return;
    let cancelled = false;

    const init = async () => {
      const maplibregl = (await import("maplibre-gl")).default;
      if (cancelled || !mapContainerRef.current) return;

      const map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
        center: [77.5946, 12.9716],
        zoom: 10.6,
        pitch: 42,
        bearing: -12,
        attributionControl: false,
      });
      mapRef.current = map;

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");

      map.on("load", () => {
        if (cancelled) return;
        setMapLoaded(true);

        const zoneGeo = {
          type: "FeatureCollection",
          features: zones.map((z) => ({
            type: "Feature",
            properties: {
              code: z.code,
              name: z.name,
              score: z.net_zero_score,
              color: scoreColor(z.net_zero_score),
              total_co2e: z.emissions?.total ?? 0,
            },
            geometry: z.polygon_geojson,
          })),
        };

        map.addSource("bbmp-zones", { type: "geojson", data: zoneGeo as any });
        map.addLayer({
          id: "bbmp-zone-fill",
          type: "fill",
          source: "bbmp-zones",
          paint: {
            "fill-color": ["get", "color"],
            "fill-opacity": 0.24,
          },
        });
        map.addLayer({
          id: "bbmp-zone-line",
          type: "line",
          source: "bbmp-zones",
          paint: {
            "line-color": ["get", "color"],
            "line-width": 2,
            "line-opacity": 0.9,
          },
        });

        // Waste flow lines
        const flowGeo = {
          type: "FeatureCollection",
          features: flows.map((f) => ({
            type: "Feature",
            properties: {
              color: f.treatment === "landfill" ? "#F43F5E" : f.treatment === "biogas" ? "#06B6D4" : "#10B981",
              tonnes: f.daily_tonnes,
            },
            geometry: {
              type: "LineString",
              coordinates: [
                [f.source_lng, f.source_lat],
                [f.target_lng, f.target_lat],
              ],
            },
          })),
        };
        map.addSource("waste-flows", { type: "geojson", data: flowGeo as any });
        map.addLayer({
          id: "waste-flow-lines",
          type: "line",
          source: "waste-flows",
          paint: {
            "line-color": ["get", "color"],
            "line-width": ["interpolate", ["linear"], ["get", "tonnes"], 50, 1.5, 450, 4.5],
            "line-opacity": 0.72,
            "line-dasharray": [2, 2],
          },
        });

        map.on("click", "bbmp-zone-fill", (e: any) => {
          const code = e.features?.[0]?.properties?.code;
          if (code && onSelectZone) onSelectZone(code);
        });

        // Facility pins
        facilities.forEach((fac) => {
          const el = document.createElement("div");
          const color = FACILITY_COLORS[fac.facility_type] || "#10B981";
          el.style.width = fac.facility_type === "landfill" ? "16px" : "12px";
          el.style.height = fac.facility_type === "landfill" ? "16px" : "12px";
          el.style.borderRadius = "999px";
          el.style.background = color;
          el.style.border = "2px solid #050914";
          el.style.boxShadow = `0 0 14px ${color}`;
          el.style.cursor = "pointer";

          const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
            `<div style="font-size:12px;">
              <strong style="color:${color}">${fac.name}</strong><br/>
              <span style="color:#94a3b8">${fac.facility_type.toUpperCase()} • ${fac.current_load_tpd}/${fac.capacity_tpd} TPD (${fac.utilization_pct}%)</span>
            </div>`
          );

          new maplibregl.Marker({ element: el })
            .setLngLat([fac.lng, fac.lat])
            .setPopup(popup)
            .addTo(map);
        });
      });

      map.on("error", () => {
        // Silently stay usable if remote map tiles are blocked offline
      });
    };

    init();

    return () => {
      cancelled = true;
      setMapLoaded(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [mapMode, zones, facilities, flows, onSelectZone]);

  const zoneColors = useMemo(() => {
    const out: Record<string, string> = {};
    zones.forEach((z) => {
      if (colorBy === "net_zero") {
        out[z.code] = scoreColor(z.net_zero_score);
      } else {
        const ch4 = z.emissions?.waste_methane ?? 200;
        out[z.code] = ch4 > 520 ? "#F43F5E" : ch4 > 340 ? "#F59E0B" : ch4 > 250 ? "#06B6D4" : "#10B981";
      }
    });
    return out;
  }, [zones, colorBy]);

  return (
    <div className="glass-panel rounded-2xl overflow-hidden flex flex-col">
      {/* Map Toolbar */}
      <div className="px-4 py-3 border-b border-slate-800/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radar className="w-4 h-4 text-emerald-400 animate-pulse" />
          <span className="text-sm font-semibold text-white">
            {compact ? "Bengaluru Live Spatial Twin" : "Interactive 3D Bengaluru Carbon × Waste Map"}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button
            onClick={() => setMapMode(mapMode === "schematic" ? "3d" : "schematic")}
            className={`px-2.5 py-1 rounded-lg border font-medium transition ${
              mapMode === "3d"
                ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300"
                : "bg-slate-900 border-slate-700 text-slate-300 hover:border-cyan-500/40"
            }`}
          >
            {mapMode === "3d" ? "3D Vector Tiles" : "Switch to 3D Tiles"}
          </button>

          {!compact && (
            <>
              <button
                onClick={() => setColorBy(colorBy === "net_zero" ? "methane" : "net_zero")}
                className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:border-emerald-500/40 flex items-center gap-1"
              >
                <Layers className="w-3 h-3 text-emerald-400" />
                {colorBy === "net_zero" ? "Color: Net-Zero" : "Color: CH₄ Plume"}
              </button>
              <button
                onClick={() => setShowFlows((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border ${
                  showFlows
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                    : "bg-slate-900 border-slate-800 text-slate-500"
                }`}
              >
                Waste Arcs
              </button>
              <button
                onClick={() => setShowFacilities((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border ${
                  showFacilities
                    ? "bg-cyan-500/15 border-cyan-500/40 text-cyan-300"
                    : "bg-slate-900 border-slate-800 text-slate-500"
                }`}
              >
                Plants
              </button>
              <button
                onClick={() => setShowIncidents((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border ${
                  showIncidents
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
                    : "bg-slate-900 border-slate-800 text-slate-500"
                }`}
              >
                Alerts
              </button>
            </>
          )}
        </div>
      </div>

      {/* Map Viewport */}
      <div className="relative w-full" style={{ height }}>
        {mapMode === "3d" ? (
          <>
            <div ref={mapContainerRef} className="w-full h-full" />
            {!mapLoaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-slate-300 text-xs gap-2">
                <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin" />
                <span>Loading 3D MapLibre dark vector tiles (requires internet)...</span>
                <button
                  onClick={() => setMapMode("schematic")}
                  className="mt-1 px-3 py-1 rounded-lg bg-slate-800 text-emerald-300 border border-emerald-500/30"
                >
                  Use Instant Offline Twin View
                </button>
              </div>
            )}
          </>
        ) : (
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            className="w-full h-full bg-[#060C1A]"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <radialGradient id="radarBg" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(16,185,129,0.09)" />
                <stop offset="100%" stopColor="rgba(5,9,20,0)" />
              </radialGradient>
            </defs>

            {/* Subtle geospatial grid rings */}
            <circle cx={SVG_W / 2} cy={SVG_H / 2} r={240} fill="url(#radarBg)" />
            {[110, 190, 270].map((r) => (
              <circle
                key={r}
                cx={SVG_W / 2}
                cy={SVG_H / 2}
                r={r}
                fill="none"
                stroke="rgba(148,163,184,0.08)"
                strokeDasharray="4 6"
              />
            ))}

            {/* 8 BBMP Zone Polygons */}
            {zones.map((z) => {
              const pts = z.polygon_geojson.coordinates[0]
                .map(([lng, lat]) => projectToSvg(lat, lng).join(","))
                .join(" ");
              const color = zoneColors[z.code] || "#06B6D4";
              const isSelected = selectedZoneCode === z.code;
              const [cx, cy] = projectToSvg(z.center_lat, z.center_lng);
              return (
                <g
                  key={z.code}
                  className="cursor-pointer transition-opacity"
                  onClick={() => onSelectZone?.(z.code)}
                  onMouseEnter={() =>
                    setHovered({
                      title: `${z.name} Zone`,
                      subtitle: `Net-Zero Score: ${z.net_zero_score} • Target ${z.target_net_zero_year}`,
                      detail: `${z.emissions?.total?.toLocaleString() ?? "—"} tCO₂e/day • ${z.waste?.daily_waste_tpd ?? "—"} TPD • Seg: ${z.waste?.segregation_pct ?? "—"}%`,
                      color,
                    })
                  }
                  onMouseLeave={() => setHovered(null)}
                >
                  <polygon
                    points={pts}
                    fill={color}
                    fillOpacity={isSelected ? 0.34 : 0.16}
                    stroke={color}
                    strokeWidth={isSelected ? 2.8 : 1.4}
                    strokeOpacity={isSelected ? 1 : 0.72}
                  />
                  <text
                    x={cx}
                    y={cy - 4}
                    textAnchor="middle"
                    className="fill-slate-100 text-[11px] font-semibold pointer-events-none select-none"
                    style={{ textShadow: "0 2px 6px #000" }}
                  >
                    {z.name}
                  </text>
                  <text
                    x={cx}
                    y={cy + 10}
                    textAnchor="middle"
                    className="fill-slate-300 text-[9px] font-mono pointer-events-none select-none"
                  >
                    {colorBy === "net_zero"
                      ? `Score ${z.net_zero_score}`
                      : `CH₄ ${z.emissions?.waste_methane ?? "—"}t`}
                  </text>
                </g>
              );
            })}

            {/* Animated Waste Flow Arcs */}
            {showFlows &&
              flows.map((f) => {
                const [x1, y1] = projectToSvg(f.source_lat, f.source_lng);
                const [x2, y2] = projectToSvg(f.target_lat, f.target_lng);
                const mx = (x1 + x2) / 2;
                const my = (y1 + y2) / 2 - 28;
                const color =
                  f.treatment === "landfill"
                    ? "#F43F5E"
                    : f.treatment === "biogas"
                    ? "#06B6D4"
                    : f.treatment === "recycle"
                    ? "#A78BFA"
                    : "#10B981";
                return (
                  <path
                    key={f.id}
                    d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
                    fill="none"
                    stroke={color}
                    strokeWidth={Math.max(1.2, Math.min(3.5, f.daily_tonnes / 140))}
                    strokeOpacity={0.68}
                    className="animate-dash-flow pointer-events-none"
                  />
                );
              })}

            {/* Pulsing Live Telemetry Hotspot Rings */}
            {(tick?.hotspots || []).map((h) => {
              const [hx, hy] = projectToSvg(h.lat, h.lng);
              const color =
                h.kind === "methane_plume"
                  ? "#F43F5E"
                  : h.kind === "low_emission_node"
                  ? "#10B981"
                  : "#F59E0B";
              return (
                <g key={h.name} className="pointer-events-none">
                  <circle cx={hx} cy={hy} r={10 + h.intensity * 10} fill="none" stroke={color} strokeOpacity={0.45}>
                    <animate attributeName="r" from="6" to={22 + h.intensity * 10} dur="2.6s" repeatCount="indefinite" />
                    <animate attributeName="stroke-opacity" from="0.7" to="0" dur="2.6s" repeatCount="indefinite" />
                  </circle>
                </g>
              );
            })}

            {/* Facility Nodes */}
            {showFacilities &&
              facilities.map((fac) => {
                const [fx, fy] = projectToSvg(fac.lat, fac.lng);
                const color = FACILITY_COLORS[fac.facility_type] || "#10B981";
                const r = fac.facility_type === "landfill" ? 8 : 5.5;
                return (
                  <g
                    key={fac.code}
                    className="cursor-pointer"
                    onMouseEnter={() =>
                      setHovered({
                        title: fac.name,
                        subtitle: `${fac.facility_type.replace("_", " ").toUpperCase()} • ${fac.zone_code}`,
                        detail: `Load: ${fac.current_load_tpd}/${fac.capacity_tpd} TPD (${fac.utilization_pct}%) • CH₄ capture: ${fac.methane_capture_pct}%`,
                        color,
                      })
                    }
                    onMouseLeave={() => setHovered(null)}
                  >
                    <circle
                      cx={fx}
                      cy={fy}
                      r={r}
                      fill={color}
                      stroke="#050914"
                      strokeWidth={2}
                      filter="url(#glow)"
                    />
                  </g>
                );
              })}

            {/* Citizen Incident Alert Beacons */}
            {showIncidents &&
              incidents
                .filter((i) => i.status !== "resolved")
                .map((inc) => {
                  const [ix, iy] = projectToSvg(inc.lat, inc.lng);
                  return (
                    <g
                      key={inc.id}
                      className="cursor-pointer"
                      onMouseEnter={() =>
                        setHovered({
                          title: inc.title,
                          subtitle: `INCIDENT (${inc.severity.toUpperCase()}) • ${inc.zone_code}`,
                          detail: `${inc.location_name} • Est. risk: ${inc.estimated_risk_co2e_kg} kg CO₂e`,
                          color: "#FB7185",
                        })
                      }
                      onMouseLeave={() => setHovered(null)}
                    >
                      <polygon
                        points={`${ix},${iy - 7} ${ix + 6},${iy + 5} ${ix - 6},${iy + 5}`}
                        fill="#FB7185"
                        stroke="#fff"
                        strokeWidth={1.2}
                      />
                    </g>
                  );
                })}
          </svg>
        )}

        {/* Hover Tooltip Card */}
        {hovered && (
          <div className="absolute top-3 left-3 max-w-xs glass-panel rounded-xl px-3.5 py-2.5 border border-slate-700/80 pointer-events-none">
            <div className="text-xs font-bold" style={{ color: hovered.color }}>
              {hovered.title}
            </div>
            <div className="text-[11px] text-slate-300 mt-0.5">{hovered.subtitle}</div>
            <div className="text-[10px] text-slate-400 mt-1 font-mono">{hovered.detail}</div>
          </div>
        )}

        {/* Map Legend */}
        <div className="absolute bottom-3 left-3 glass-panel rounded-xl px-3 py-2 flex flex-wrap items-center gap-3 text-[10px] text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" /> Landfill / CH₄
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Compost
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" /> Biogas
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-500" /> DWCC / MRF
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 bg-rose-400 rotate-45 inline-block" /> Incident
          </span>
        </div>
      </div>
    </div>
  );
}
