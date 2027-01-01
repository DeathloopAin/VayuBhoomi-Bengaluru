"use client";

import React, { useEffect, useState } from "react";
import { MapPin, ShieldAlert, Sparkles } from "lucide-react";
import { apiFetch, scoreColor } from "@/lib/api";
import type {
  Facility,
  GeoFeatures,
  IncidentReport,
  WardItem,
  WasteFlowEdge,
  ZoneSummary,
} from "@/lib/types";
import { useLiveTelemetry } from "@/hooks/useLiveTelemetry";
import { BengaluruMap } from "@/components/BengaluruMap";

interface ZoneDetailPayload {
  zone: {
    code: string;
    name: string;
    description: string;
    population: number;
    area_sqkm: number;
    net_zero_score: number;
    target_net_zero_year: number;
    primary_hotspot: string;
  };
  wards: {
    ward_number: number;
    name: string;
    land_use: string;
    segregation_pct: number;
    ev_share_pct: number;
    solar_coverage_pct: number;
    green_cover_pct: number;
    baseline_daily_waste_tpd: number;
    baseline_daily_co2e_t: number;
    risk_level: string;
  }[];
  facilities: {
    code: string;
    name: string;
    facility_type: string;
    utilization_pct: number;
    status: string;
  }[];
}

export default function MapPage() {
  const { tick } = useLiveTelemetry();
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [wards, setWards] = useState<WardItem[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [flows, setFlows] = useState<WasteFlowEdge[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [geoFeatures, setGeoFeatures] = useState<GeoFeatures | null>(null);
  const [selectedCode, setSelectedCode] = useState<string>("MAHADEVAPURA");
  const [detail, setDetail] = useState<ZoneDetailPayload | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<ZoneSummary[]>("/api/v1/zones"),
      apiFetch<WardItem[]>("/api/v1/wards"),
      apiFetch<Facility[]>("/api/v1/facilities"),
      apiFetch<WasteFlowEdge[]>("/api/v1/waste/flows"),
      apiFetch<IncidentReport[]>("/api/v1/incidents"),
      apiFetch<GeoFeatures>("/api/v1/geo/features"),
    ]).then(([zn, wd, fc, fl, inc, gf]) => {
      setZones(zn);
      setWards(wd);
      setFacilities(fc);
      setFlows(fl);
      setIncidents(inc);
      setGeoFeatures(gf);
    });
  }, []);

  useEffect(() => {
    if (!selectedCode) return;
    apiFetch<ZoneDetailPayload>(`/api/v1/zones/${selectedCode}`)
      .then(setDetail)
      .catch(() => setDetail(null));
  }, [selectedCode]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Live 3D Bengaluru Spatial Twin</h1>
          <p className="text-sm text-slate-400">
            Click any BBMP zone to inspect its wards, waste methane hotspots, facilities, and segregation readiness.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {zones.map((z) => (
            <button
              key={z.code}
              onClick={() => setSelectedCode(z.code)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                selectedCode === z.code
                  ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                  : "bg-slate-900 border-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <BengaluruMap
            zones={zones}
            wards={wards}
            facilities={facilities}
            flows={flows}
            incidents={incidents}
            geoFeatures={geoFeatures}
            tick={tick}
            selectedZoneCode={selectedCode}
            onSelectZone={setSelectedCode}
            height={580}
          />
        </div>

        {/* Zone & Ward Inspector Panel */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col max-h-[638px] overflow-y-auto">
          {detail ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-slate-800/70 pb-4">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-cyan-300">
                    BBMP Zone Inspector
                  </span>
                  <h2 className="text-xl font-bold text-white mt-0.5">{detail.zone.name}</h2>
                  <p className="text-xs text-slate-400 mt-1">{detail.zone.description}</p>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className="text-2xl font-bold font-mono"
                    style={{ color: scoreColor(detail.zone.net_zero_score) }}
                  >
                    {detail.zone.net_zero_score}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Net-Zero {detail.zone.target_net_zero_year}
                  </div>
                </div>
              </div>

              <div className="my-3 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-xs text-rose-200">
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                <span>Hotspot: {detail.zone.primary_hotspot}</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs mb-4">
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                  <div className="text-slate-400">Population</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">
                    {(detail.zone.population / 1_000_000).toFixed(2)}M
                  </div>
                </div>
                <div className="rounded-xl bg-slate-900/70 border border-slate-800 p-3">
                  <div className="text-slate-400">Area</div>
                  <div className="text-base font-bold font-mono text-white mt-0.5">
                    {detail.zone.area_sqkm} km²
                  </div>
                </div>
              </div>

              <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2.5 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" /> Representative Wards ({detail.wards.length})
              </h3>
              <div className="space-y-2.5 mb-5">
                {detail.wards.map((w) => (
                  <div
                    key={w.ward_number}
                    className="rounded-xl bg-slate-900/65 border border-slate-800/80 p-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">
                        {w.name}
                      </span>
                      <span
                        className={`text-[10px] uppercase font-mono px-2 py-0.5 rounded-full ${
                          w.risk_level === "critical"
                            ? "bg-rose-500/20 text-rose-300"
                            : w.risk_level === "high"
                            ? "bg-amber-500/20 text-amber-300"
                            : w.risk_level === "moderate"
                            ? "bg-cyan-500/20 text-cyan-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {w.risk_level}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px] font-mono text-slate-300 mt-2">
                      <div>
                        <span className="text-slate-500 block font-sans text-[10px]">CO₂e/day</span>
                        {w.baseline_daily_co2e_t}t
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans text-[10px]">Waste</span>
                        {w.baseline_daily_waste_tpd} TPD
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans text-[10px]">Segregated</span>
                        {w.segregation_pct}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <h3 className="text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Local Processing Nodes
              </h3>
              <div className="space-y-2">
                {detail.facilities.map((f) => (
                  <div
                    key={f.code}
                    className="rounded-xl bg-slate-900/50 border border-slate-800 px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-medium text-slate-200">{f.name}</div>
                      <div className="text-[10px] text-slate-500 uppercase">{f.facility_type}</div>
                    </div>
                    <span className="font-mono text-cyan-300">{f.utilization_pct}% load</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-sm text-slate-400">Loading zone details...</div>
          )}
        </div>
      </div>
    </div>
  );
}
