"use client";

import React, { useEffect, useState } from "react";
import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, BarChart3, Brain, TrendingUp } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { AnomalyItem, ZoneSummary } from "@/lib/types";

interface ForecastPayload {
  scope: string;
  model: string;
  horizon_days: number;
  history_co2e: { date: string; actual: number }[];
  forecast_co2e: { date: string; predicted: number; lower_bound: number; upper_bound: number }[];
  forecast_methane: { date: string; predicted: number }[];
  forecast_waste_tpd: { date: string; predicted: number }[];
}

interface AnomaliesPayload {
  method: string;
  emissions: AnomalyItem[];
  waste: AnomalyItem[];
}

export default function ForecastPage() {
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [zoneCode, setZoneCode] = useState<string>("");
  const [horizon, setHorizon] = useState<number>(30);
  const [forecast, setForecast] = useState<ForecastPayload | null>(null);
  const [anomalies, setAnomalies] = useState<AnomaliesPayload | null>(null);

  useEffect(() => {
    apiFetch<ZoneSummary[]>("/api/v1/zones").then(setZones).catch(() => {});
    apiFetch<AnomaliesPayload>("/api/v1/anomalies").then(setAnomalies).catch(() => {});
  }, []);

  useEffect(() => {
    const q = new URLSearchParams({ horizon_days: String(horizon) });
    if (zoneCode) q.set("zone_code", zoneCode);
    apiFetch<ForecastPayload>(`/api/v1/forecast?${q.toString()}`)
      .then(setForecast)
      .catch(() => {});
  }, [zoneCode, horizon]);

  const combined = forecast
    ? [
        ...forecast.history_co2e.map((h) => ({
          date: h.date.slice(5),
          actual: h.actual,
          predicted: null as number | null,
          range: null as [number, number] | null,
        })),
        ...forecast.forecast_co2e.map((f) => ({
          date: f.date.slice(5),
          actual: null as number | null,
          predicted: f.predicted,
          range: [f.lower_bound, f.upper_bound] as [number, number],
        })),
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Brain className="w-6 h-6 text-cyan-400" />
            AI Forecast &amp; Anomaly Detection
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Time-series projections with 90% confidence intervals and automated ward-level spike detection.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={zoneCode}
            onChange={(e) => setZoneCode(e.target.value)}
            className="rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
          >
            <option value="">All Bengaluru</option>
            {zones.map((z) => (
              <option key={z.code} value={z.code}>
                {z.name} Zone
              </option>
            ))}
          </select>

          {[14, 30, 60].map((d) => (
            <button
              key={d}
              onClick={() => setHorizon(d)}
              className={`px-3 py-2 rounded-xl text-xs font-mono border ${
                horizon === d
                  ? "bg-cyan-500/20 border-cyan-500/50 text-cyan-300"
                  : "bg-slate-900 border-slate-800 text-slate-400"
              }`}
            >
              +{d}d
            </button>
          ))}
        </div>
      </div>

      {/* Main Forecast Chart */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Daily Carbon Emission Forecast ({horizon} Days Ahead)
            </h2>
            <p className="text-xs text-slate-400">
              Model: {forecast?.model ?? "Loading..."}
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-cyan-400 inline-block" /> Actual
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-emerald-400 inline-block" /> Forecast
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-2 bg-emerald-500/25 inline-block rounded-sm" /> 90% Band
            </span>
          </div>
        </div>

        <div className="h-80">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={combined}>
              <XAxis dataKey="date" tick={{ fill: "#64748B", fontSize: 10 }} />
              <YAxis tick={{ fill: "#64748B", fontSize: 10 }} domain={["auto", "auto"]} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#090E1A",
                  borderColor: "#334155",
                  borderRadius: "12px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="range"
                stroke="none"
                fill="#10B981"
                fillOpacity={0.18}
                name="90% Confidence"
              />
              <Line
                type="monotone"
                dataKey="actual"
                stroke="#06B6D4"
                strokeWidth={2.2}
                dot={false}
                name="Historical Actual (tCO₂e)"
              />
              <Line
                type="monotone"
                dataKey="predicted"
                stroke="#10B981"
                strokeWidth={2.4}
                strokeDasharray="5 4"
                dot={false}
                name="Forecast Mean (tCO₂e)"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Anomaly Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-panel rounded-2xl p-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Emission Spike Anomalies
          </h2>
          <p className="text-xs text-slate-400 mb-4">{anomalies?.method}</p>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {anomalies?.emissions.length ? (
              anomalies.emissions.map((a, idx) => (
                <div
                  key={`${a.ward_name}-${a.date}-${idx}`}
                  className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {a.ward_name}{" "}
                      <span className="text-[10px] font-mono text-slate-400 ml-1">{a.zone_code}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {a.date} • {a.value} vs {a.baseline_mean} tCO₂e avg
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-mono font-bold ${
                        a.deviation_pct > 0 ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {a.deviation_pct > 0 ? "+" : ""}
                      {a.deviation_pct}%
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">z = {a.z_score}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400">No major emission anomalies detected.</div>
            )}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h2 className="text-base font-bold text-white flex items-center gap-2 mb-1">
            <BarChart3 className="w-4 h-4 text-amber-400" />
            Waste Generation Anomalies
          </h2>
          <p className="text-xs text-slate-400 mb-4">Sudden ward tonnage surges or collection drops</p>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {anomalies?.waste.length ? (
              anomalies.waste.map((a, idx) => (
                <div
                  key={`${a.ward_name}-${a.date}-${idx}`}
                  className="rounded-xl bg-slate-900/75 border border-slate-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">
                      {a.ward_name}{" "}
                      <span className="text-[10px] font-mono text-slate-400 ml-1">{a.zone_code}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {a.date} • {a.value} vs {a.baseline_mean} TPD avg
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-xs font-mono font-bold ${
                        a.deviation_pct > 0 ? "text-amber-400" : "text-cyan-400"
                      }`}
                    >
                      {a.deviation_pct > 0 ? "+" : ""}
                      {a.deviation_pct}%
                    </div>
                    <div className="text-[10px] font-mono text-slate-500">z = {a.z_score}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-400">No waste anomalies detected.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
