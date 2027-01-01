"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  Cloud,
  FileText,
  Flame,
  Leaf,
  Recycle,
  ShieldCheck,
  TrendingDown,
  Wind,
} from "lucide-react";
import { apiFetch, scoreColor } from "@/lib/api";
import type {
  CityOverview,
  Facility,
  GeoFeatures,
  IncidentReport,
  WardItem,
  WasteFlowEdge,
  ZoneSummary,
} from "@/lib/types";
import { useLiveTelemetry } from "@/hooks/useLiveTelemetry";
import { AnimatedCounter } from "@/components/AnimatedCounter";
import { BengaluruMap } from "@/components/BengaluruMap";
import { HeroParticles } from "@/components/HeroParticles";

export default function DashboardPage() {
  const { tick, connected } = useLiveTelemetry();
  const [overview, setOverview] = useState<CityOverview | null>(null);
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [wards, setWards] = useState<WardItem[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [flows, setFlows] = useState<WasteFlowEdge[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [geoFeatures, setGeoFeatures] = useState<GeoFeatures | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [ov, zn, wd, fc, fl, inc, gf] = await Promise.all([
          apiFetch<CityOverview>("/api/v1/overview"),
          apiFetch<ZoneSummary[]>("/api/v1/zones"),
          apiFetch<WardItem[]>("/api/v1/wards"),
          apiFetch<Facility[]>("/api/v1/facilities"),
          apiFetch<WasteFlowEdge[]>("/api/v1/waste/flows"),
          apiFetch<IncidentReport[]>("/api/v1/incidents"),
          apiFetch<GeoFeatures>("/api/v1/geo/features"),
        ]);
        setOverview(ov);
        setZones(zn);
        setWards(wd);
        setFacilities(fc);
        setFlows(fl);
        setIncidents(inc);
        setGeoFeatures(gf);
      } catch (e: any) {
        setError(e.message || "Unable to connect to VayuBhoomi backend API (http://localhost:8000).");
      }
    };
    load();
  }, []);

  if (error) {
    return (
      <div className="glass-panel rounded-2xl p-8 max-w-2xl mx-auto mt-12 text-center">
        <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-white mb-2">Backend API Offline</h2>
        <p className="text-sm text-slate-400 mb-4">{error}</p>
        <p className="text-xs font-mono text-emerald-300 bg-slate-900/90 border border-slate-800 rounded-xl p-3">
          Start the FastAPI server: services/api/.venv/Scripts/python.exe -m uvicorn app.main:app --reload
        </p>
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="glass-panel rounded-2xl h-32" />
        ))}
        <div className="glass-panel rounded-2xl h-96 md:col-span-2" />
        <div className="glass-panel rounded-2xl h-96" />
      </div>
    );
  }

  const k = overview.kpis;
  const kpiCards = [
    {
      label: "Live Carbon Flow",
      value: tick ? tick.daily_projected_co2e_t : k.daily_total_tco2e,
      suffix: " t/day",
      decimals: 0,
      sub: `${k.annualized_mt_co2e} Mt CO₂e annualized`,
      icon: Flame,
      accent: "text-cyan-300",
      border: "border-cyan-500/20",
    },
    {
      label: "Daily Municipal Waste",
      value: tick ? tick.waste_collected_tpd : k.daily_waste_tpd,
      suffix: " TPD",
      decimals: 0,
      sub: `${k.landfill_diversion_pct}% diverted from landfills`,
      icon: Recycle,
      accent: "text-emerald-300",
      border: "border-emerald-500/20",
    },
    {
      label: "Waste Methane (CH₄)",
      value: k.waste_methane_tco2e,
      suffix: " tCO₂e",
      decimals: 0,
      sub: "Unsegregated wet waste potency",
      icon: Cloud,
      accent: "text-rose-300",
      border: "border-rose-500/20",
    },
    {
      label: "Source Segregation",
      value: k.source_segregation_pct,
      suffix: "%",
      decimals: 1,
      sub: "Target: 90% under Green 2035",
      icon: ShieldCheck,
      accent: "text-amber-300",
      border: "border-amber-500/20",
    },
    {
      label: "Avoided Emissions",
      value: k.avoided_tco2e_day,
      suffix: " t/day",
      decimals: 0,
      sub: "Via compost, biogas & DWCC",
      icon: TrendingDown,
      accent: "text-emerald-400",
      border: "border-emerald-500/25",
    },
    {
      label: "Bengaluru Air Quality",
      value: tick?.air_quality?.us_aqi ?? overview.air_quality.us_aqi,
      suffix: " AQI",
      decimals: 0,
      sub: `PM2.5 ${(tick?.air_quality?.pm2_5 ?? overview.air_quality.pm2_5).toFixed(1)} µg/m³`,
      icon: Wind,
      accent: "text-violet-300",
      border: "border-violet-500/20",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner with Interactive Particle Constellation */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-2xl p-6 sm:p-7 relative overflow-hidden"
      >
        <HeroParticles />
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl pointer-events-none" />
        <div className="absolute right-36 -bottom-24 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium mb-3">
              <span className={`w-2 h-2 rounded-full ${connected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
              {connected ? "WebSocket Live Telemetry Streaming" : "Connecting Real-Time Stream"}
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">{k.zones_count} BBMP Zones / {k.wards_count} Wards</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
              Bengaluru&apos;s Living <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-cyan-400 bg-clip-text text-transparent">Carbon × Waste</span> Pulse
            </h1>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              Connecting urban emission mix with municipal waste methane in real time. Explore the live digital twin, trace every tonne of waste, optimize compactor fleets, and simulate net-zero policies.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/map"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-semibold text-sm flex items-center gap-2 hover:brightness-110 transition shadow-lg shadow-emerald-500/25"
            >
              Open 3D Towers <ArrowUpRight className="w-4 h-4" />
            </Link>
            <Link
              href="/simulator"
              className="px-4 py-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-white font-medium text-sm flex items-center gap-2 hover:border-emerald-500/50 transition"
            >
              <Leaf className="w-4 h-4 text-emerald-400" />
              Policy Lab
            </Link>
            <Link
              href="/report"
              className="px-4 py-2.5 rounded-xl bg-slate-900/90 border border-cyan-500/35 text-cyan-200 font-medium text-sm flex items-center gap-2 hover:border-cyan-400 transition"
            >
              <FileText className="w-4 h-4 text-cyan-400" />
              PDF Report
            </Link>
          </div>
        </div>
      </motion.section>

      {/* Live Telemetry Ticker Strip */}
      <div className="glass-panel rounded-xl py-2 overflow-hidden border border-slate-800/80">
        <div className="animate-marquee gap-10 text-xs font-mono text-slate-300 px-4">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8 shrink-0">
              <span className="flex items-center gap-2 text-emerald-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                RATE: {tick ? tick.city_co2e_rate_t_per_hr.toFixed(1) : "742.8"} tCO₂e/hr
              </span>
              <span className="text-rose-300">▲ HOTSPOT: Bellandur ORR (0.86 intensity)</span>
              <span className="text-rose-400">▲ CH₄ PLUME: Mittaganahalli Landfill</span>
              <span className="text-cyan-300">🚚 FLEET ACTIVE: {tick?.active_compactor_trucks ?? 412} compactor trucks</span>
              <span className="text-emerald-400">★ LEADER: Jayanagar (79% segregated)</span>
              <span className="text-violet-300">PM2.5: {(tick?.air_quality?.pm2_5 ?? overview.air_quality.pm2_5).toFixed(1)} µg/m³</span>
              <span className="text-amber-300">⚡ DIVERSION: {k.landfill_diversion_pct}% avoided landfill</span>
            </div>
          ))}
        </div>
      </div>

      {/* KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card, i) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`glass-panel glass-card-hover rounded-2xl p-5 border ${card.border}`}
            >
              <div className="flex items-start justify-between">
                <div className="text-xs uppercase tracking-wider text-slate-400 font-medium">
                  {card.label}
                </div>
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800">
                  <Icon className={`w-4 h-4 ${card.accent}`} />
                </div>
              </div>
              <div className={`text-3xl font-bold mt-2 font-mono ${card.accent}`}>
                <AnimatedCounter
                  value={card.value}
                  decimals={card.decimals}
                  suffix={card.suffix}
                />
              </div>
              <div className="text-xs text-slate-400 mt-1.5">{card.sub}</div>
            </motion.div>
          );
        })}
      </section>

      {/* Map + Emission Mix Row */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2">
          <BengaluruMap
            zones={zones}
            wards={wards}
            facilities={facilities}
            flows={flows}
            incidents={incidents}
            geoFeatures={geoFeatures}
            tick={tick}
            compact
            height={420}
          />
        </div>

        {/* Emission Mix Donut */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-base font-bold text-white">Carbon Emission Mix</h2>
              <p className="text-xs text-slate-400">Daily share by sector (tCO₂e)</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-1 rounded-full bg-slate-900 border border-slate-700 text-cyan-300">
              {overview.as_of_date}
            </span>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={overview.emission_mix}
                  dataKey="tco2e"
                  nameKey="label"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  stroke="none"
                >
                  {overview.emission_mix.map((slice) => (
                    <Cell key={slice.key} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090E1A",
                    borderColor: "#334155",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2.5 mt-2">
            {overview.emission_mix.map((s) => (
              <div key={s.key} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="font-mono text-white font-medium">
                  {s.pct}% <span className="text-slate-500">({s.tco2e.toLocaleString()}t)</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 30-Day Trend + Zone Leaderboard */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 glass-panel rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">30-Day Sector Emission Trajectory</h2>
              <p className="text-xs text-slate-400">
                Weekday IT-corridor peaks vs weekend dips + waste methane layer
              </p>
            </div>
            <Link
              href="/forecast"
              className="text-xs text-cyan-300 hover:underline flex items-center gap-1"
            >
              View 30-day AI Forecast <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={overview.trend_30d}>
                <defs>
                  <linearGradient id="trGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="pwGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B5CF6" stopOpacity={0.45} />
                    <stop offset="95%" stopColor="#8B5CF6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="wmGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  tick={{ fill: "#64748B", fontSize: 10 }}
                  tickFormatter={(d) => d.slice(5)}
                />
                <YAxis tick={{ fill: "#64748B", fontSize: 10 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#090E1A",
                    borderColor: "#334155",
                    borderRadius: "12px",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="transport" stackId="1" stroke="#06B6D4" fill="url(#trGrad)" />
                <Area type="monotone" dataKey="power_buildings" stackId="1" stroke="#8B5CF6" fill="url(#pwGrad)" />
                <Area type="monotone" dataKey="waste_methane" stackId="1" stroke="#F43F5E" fill="url(#wmGrad)" />
                <Area type="monotone" dataKey="industry" stackId="1" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Zone Net-Zero Leaderboard */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white">BBMP Zone Leaderboard</h2>
              <p className="text-xs text-slate-400">Ranked by Net-Zero readiness score</p>
            </div>
            <span className="text-xs font-mono text-emerald-300">Avg {k.net_zero_score}</span>
          </div>

          <div className="space-y-3 flex-1">
            {zones.map((z, idx) => {
              const color = scoreColor(z.net_zero_score);
              return (
                <div key={z.code} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      <span className="text-slate-500 font-mono mr-2">#{idx + 1}</span>
                      {z.name}
                    </span>
                    <span className="font-mono font-semibold" style={{ color }}>
                      {z.net_zero_score}
                      <span className="text-slate-500 font-normal ml-1">({z.target_net_zero_year})</span>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800/90 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${z.net_zero_score}%` }}
                      transition={{ duration: 0.9, delay: idx * 0.05 }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Data Provenance Disclaimer */}
      <footer className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 px-1">
        <span>{overview.data_provenance.disclaimer}</span>
        <span className="font-mono text-slate-400">
          Sources: {overview.data_provenance.emissions_and_waste} • {overview.data_provenance.air_quality}
        </span>
      </footer>
    </div>
  );
}
