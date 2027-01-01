"use client";

import React, { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Bookmark, CheckCircle2, RotateCcw, Sliders, Trees, Zap } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { SimulatorParams, SimulatorResult, ZoneSummary } from "@/lib/types";
import { AnimatedCounter } from "@/components/AnimatedCounter";

const DEFAULTS: SimulatorParams = {
  source_segregation_pct: 45,
  wet_to_biogas_pct: 24,
  ev_metro_shift_pct: 12,
  rooftop_solar_pct: 14,
  route_optimization_pct: 20,
  open_burn_enforcement_pct: 30,
  zone_code: null,
};

const PRESETS: { name: string; badge: string; values: SimulatorParams }[] = [
  {
    name: "Baseline Today",
    badge: "BAU",
    values: DEFAULTS,
  },
  {
    name: "Smart BBMP 2030",
    badge: "Balanced",
    values: {
      source_segregation_pct: 78,
      wet_to_biogas_pct: 52,
      ev_metro_shift_pct: 34,
      rooftop_solar_pct: 32,
      route_optimization_pct: 75,
      open_burn_enforcement_pct: 80,
      zone_code: null,
    },
  },
  {
    name: "Net-Zero Bengaluru 2035",
    badge: "Ambitious",
    values: {
      source_segregation_pct: 95,
      wet_to_biogas_pct: 82,
      ev_metro_shift_pct: 68,
      rooftop_solar_pct: 65,
      route_optimization_pct: 96,
      open_burn_enforcement_pct: 98,
      zone_code: null,
    },
  },
];

const SLIDER_META: {
  key: keyof SimulatorParams;
  label: string;
  desc: string;
  min: number;
  max: number;
  accent: string;
}[] = [
  {
    key: "source_segregation_pct",
    label: "Waste Segregation at Source",
    desc: "Wet/dry separation drastically cuts landfill methane (CH₄)",
    min: 10,
    max: 100,
    accent: "text-emerald-400",
  },
  {
    key: "wet_to_biogas_pct",
    label: "Wet Waste → Biogas / CBG",
    desc: "Converts organic waste into clean fuel & avoids CH₄",
    min: 0,
    max: 100,
    accent: "text-cyan-400",
  },
  {
    key: "ev_metro_shift_pct",
    label: "EV Bus & Namma Metro Shift",
    desc: "Mode shift from solo petrol cars/cabs across IT corridors",
    min: 0,
    max: 80,
    accent: "text-sky-400",
  },
  {
    key: "rooftop_solar_pct",
    label: "Rooftop Solar Adoption",
    desc: "Displaces BESCOM fossil grid electricity on offices & homes",
    min: 0,
    max: 80,
    accent: "text-amber-400",
  },
  {
    key: "route_optimization_pct",
    label: "AI Garbage Truck Routing",
    desc: "2-opt fleet routing saves diesel & compactor idle time",
    min: 0,
    max: 100,
    accent: "text-violet-400",
  },
  {
    key: "open_burn_enforcement_pct",
    label: "Open Burning Enforcement",
    desc: "Eliminates illegal plastic & dry-leaf burning black carbon",
    min: 0,
    max: 100,
    accent: "text-rose-400",
  },
];

interface SavedScenario {
  id: number;
  name: string;
  created_by: string;
  inputs: SimulatorParams;
  summary: {
    annual_co2e_saved_kt: number;
    reduction_pct: number;
    projected_net_zero_year: number;
  };
}

export default function SimulatorPage() {
  const [params, setParams] = useState<SimulatorParams>(PRESETS[1].values);
  const [result, setResult] = useState<SimulatorResult | null>(null);
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [scenarios, setScenarios] = useState<SavedScenario[]>([]);
  const [scenarioName, setScenarioName] = useState("");
  const [savedToast, setSavedToast] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<ZoneSummary[]>("/api/v1/zones").then(setZones).catch(() => {});
    apiFetch<SavedScenario[]>("/api/v1/simulator/scenarios").then(setScenarios).catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      apiFetch<SimulatorResult>("/api/v1/simulator/run", {
        method: "POST",
        body: JSON.stringify(params),
      })
        .then(setResult)
        .catch(() => {});
    }, 100);
    return () => clearTimeout(timer);
  }, [params]);

  const handleSave = async () => {
    if (scenarioName.trim().length < 3) return;
    try {
      const saved = await apiFetch<SavedScenario>("/api/v1/simulator/scenarios", {
        method: "POST",
        body: JSON.stringify({ name: scenarioName.trim(), inputs: params }),
      });
      setScenarios((prev) => [saved, ...prev]);
      setScenarioName("");
      setSavedToast(`Saved "${saved.name}" to database!`);
      setTimeout(() => setSavedToast(null), 3000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Sliders className="w-6 h-6 text-emerald-400" />
            &ldquo;What-If&rdquo; Policy Digital Twin
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Drag city policy levers to simulate Bengaluru&apos;s live carbon, methane, and economic trajectory.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => setParams({ ...p.values, zone_code: params.zone_code })}
              className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-900 border border-slate-700 text-slate-200 hover:border-emerald-500/50 transition"
            >
              {p.name}{" "}
              <span className="ml-1 text-[10px] font-mono text-emerald-400">{p.badge}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Controls */}
        <div className="xl:col-span-4 glass-panel rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
              Policy Control Deck
            </span>
            <button
              onClick={() => setParams(DEFAULTS)}
              className="text-xs text-slate-400 hover:text-emerald-300 flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
          </div>

          {/* Scope selector */}
          <div>
            <label className="text-xs text-slate-400 block mb-1.5">Target BBMP Scope</label>
            <select
              value={params.zone_code || ""}
              onChange={(e) =>
                setParams({ ...params, zone_code: e.target.value || null })
              }
              className="w-full rounded-xl bg-slate-900 border border-slate-700 text-sm text-white px-3 py-2 outline-none focus:border-emerald-500"
            >
              <option value="">All Bengaluru (8 BBMP Zones)</option>
              {zones.map((z) => (
                <option key={z.code} value={z.code}>
                  {z.name} Zone
                </option>
              ))}
            </select>
          </div>

          {/* Sliders */}
          <div className="space-y-4">
            {SLIDER_META.map((s) => (
              <div key={s.key} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">{s.label}</span>
                  <span className={`font-mono text-sm font-bold ${s.accent}`}>
                    {params[s.key] as number}%
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  value={params[s.key] as number}
                  onChange={(e) =>
                    setParams({ ...params, [s.key]: Number(e.target.value) })
                  }
                  className="eco-slider"
                />
                <p className="text-[11px] text-slate-500">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* Save Scenario */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-cyan-400" /> Save Scenario Snapshot
            </label>
            <div className="flex gap-2">
              <input
                value={scenarioName}
                onChange={(e) => setScenarioName(e.target.value)}
                placeholder="e.g. Zero-Landfill ORR Plan"
                className="flex-1 rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
              />
              <button
                onClick={handleSave}
                className="px-3.5 py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition"
              >
                Save
              </button>
            </div>
            {savedToast && (
              <div className="text-xs text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> {savedToast}
              </div>
            )}
          </div>
        </div>

        {/* Live Outputs */}
        <div className="xl:col-span-8 space-y-6">
          {result && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="glass-panel rounded-2xl p-4 border border-emerald-500/30">
                  <div className="text-[11px] uppercase text-slate-400">Emission Reduction</div>
                  <div className="text-3xl font-bold font-mono text-emerald-400 mt-1">
                    <AnimatedCounter value={result.reduction_pct} decimals={1} suffix="%" />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {result.annual_co2e_saved_kt.toLocaleString()} kt CO₂e/yr cut
                  </div>
                </div>
                <div className="glass-panel rounded-2xl p-4 border border-cyan-500/25">
                  <div className="text-[11px] uppercase text-slate-400">Net-Zero Year</div>
                  <div className="text-3xl font-bold font-mono text-cyan-300 mt-1">
                    {result.projected_net_zero_year}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">vs 2048 baseline path</div>
                </div>
                <div className="glass-panel rounded-2xl p-4 border border-amber-500/25">
                  <div className="text-[11px] uppercase text-slate-400 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-amber-400" /> Economic Value
                  </div>
                  <div className="text-2xl font-bold font-mono text-amber-300 mt-1">
                    ₹<AnimatedCounter value={result.economic_savings_inr_cr_year} decimals={0} /> Cr
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">Annual fuel + carbon value</div>
                </div>
                <div className="glass-panel rounded-2xl p-4 border border-violet-500/25">
                  <div className="text-[11px] uppercase text-slate-400 flex items-center gap-1">
                    <Trees className="w-3 h-3 text-emerald-400" /> Trees Equivalent
                  </div>
                  <div className="text-2xl font-bold font-mono text-violet-300 mt-1">
                    <AnimatedCounter value={result.trees_equivalent / 1_000_000} decimals={1} suffix="M" />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Diversion: {result.landfill_diversion_pct}%
                  </div>
                </div>
              </div>

              {/* Decarbonization Curve */}
              <div className="glass-panel rounded-2xl p-5">
                <h2 className="text-base font-bold text-white mb-1">
                  2027–2038 Decarbonization Trajectory (kt CO₂e/yr)
                </h2>
                <p className="text-xs text-slate-400 mb-4">
                  Business-as-Usual growth vs your simulated policy package
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.trajectory}>
                      <XAxis dataKey="year" tick={{ fill: "#94A3B8", fontSize: 11 }} />
                      <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#090E1A",
                          borderColor: "#334155",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Area
                        type="monotone"
                        dataKey="bau_kt_co2e"
                        name="Business as Usual"
                        stroke="#F43F5E"
                        fill="#F43F5E"
                        fillOpacity={0.14}
                      />
                      <Area
                        type="monotone"
                        dataKey="simulated_kt_co2e"
                        name="Simulated Policy Path"
                        stroke="#10B981"
                        fill="#10B981"
                        fillOpacity={0.28}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Sector Before vs After */}
              <div className="glass-panel rounded-2xl p-5">
                <h2 className="text-base font-bold text-white mb-1">
                  Sector-by-Sector Impact (tCO₂e/day)
                </h2>
                <p className="text-xs text-slate-400 mb-4">
                  Methane avoided: <strong className="text-emerald-300">{result.methane_avoided_tco2e_day.toLocaleString()} tCO₂e/day</strong> • Diesel saved: <strong className="text-cyan-300">{result.diesel_saved_liters_day.toLocaleString()} L/day</strong>
                </p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={result.sector_comparison}>
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "#94A3B8", fontSize: 10 }}
                        tickFormatter={(s) => s.split(" ")[0]}
                      />
                      <YAxis tick={{ fill: "#94A3B8", fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#090E1A",
                          borderColor: "#334155",
                          borderRadius: "12px",
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar dataKey="baseline_tco2e" name="Baseline" fill="#475569" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="simulated_tco2e" name="Simulated" fill="#06B6D4" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Saved Scenarios */}
      {scenarios.length > 0 && (
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white mb-3">Saved Policy Scenarios (Click to Load)</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scenarios.map((s) => (
              <button
                key={s.id}
                onClick={() => setParams(s.inputs)}
                className="text-left rounded-xl bg-slate-900/75 border border-slate-800 hover:border-emerald-500/45 p-3.5 transition"
              >
                <div className="font-semibold text-sm text-white">{s.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">by {s.created_by}</div>
                <div className="flex items-center justify-between text-xs font-mono mt-2.5">
                  <span className="text-emerald-400">-{s.summary.reduction_pct}% CO₂e</span>
                  <span className="text-cyan-300">NZ {s.summary.projected_net_zero_year}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
