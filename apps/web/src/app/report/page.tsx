"use client";

import React, { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Download,
  FileText,
  Printer,
  ShieldAlert,
  Sparkles,
  Truck,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

interface ExecutiveReport {
  generated_at: string;
  as_of_date: string;
  title: string;
  executive_kpis: {
    daily_total_tco2e: number;
    annualized_mt_co2e: number;
    daily_waste_tpd: number;
    avg_segregation_pct: number;
    landfill_diversion_pct: number;
    waste_methane_tco2e_day: number;
    avoided_tco2e_day: number;
    avg_net_zero_score: number;
    facilities_critical: number;
    facilities_total: number;
    open_incidents: number;
  };
  emission_mix: { sector: string; tco2e: number; pct: number; color: string }[];
  priority_wards: {
    ward_number: number;
    name: string;
    zone_name: string;
    land_use: string;
    daily_co2e_t: number;
    daily_waste_tpd: number;
    segregation_pct: number;
    ev_share_pct: number;
    solar_coverage_pct: number;
    risk_level: string;
  }[];
  zone_rankings: {
    code: string;
    name: string;
    population: number;
    net_zero_score: number;
    target_year: number;
    primary_hotspot: string;
  }[];
  fleet_optimization: {
    routes_optimized: number;
    trucks_covered: number;
    diesel_saved_liters_day: number;
    co2e_saved_tonnes_year: number;
  };
  policy_scenarios: {
    name: string;
    reduction_pct: number;
    annual_co2e_saved_kt: number;
    economic_savings_inr_cr: number;
    net_zero_year: number;
    diversion_pct: number;
  }[];
  top_open_incidents: {
    title: string;
    zone_code: string;
    severity: string;
    status: string;
    estimated_risk_co2e_kg: number;
  }[];
  methodology: string;
}

export default function ClimateReportPage() {
  const [report, setReport] = useState<ExecutiveReport | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiFetch<ExecutiveReport>("/api/v1/reports/executive")
      .then(setReport)
      .catch(() => {});
  }, []);

  const handleCopySummary = async () => {
    if (!report) return;
    const k = report.executive_kpis;
    const text = [
      `VayuBhoomi — Bengaluru Carbon × Waste Executive Summary (${report.as_of_date})`,
      `• Daily Carbon Flow: ${k.daily_total_tco2e.toLocaleString()} tCO₂e (${k.annualized_mt_co2e} Mt/yr)`,
      `• Daily Waste: ${k.daily_waste_tpd.toLocaleString()} TPD | Segregation: ${k.avg_segregation_pct}% | Landfill Diversion: ${k.landfill_diversion_pct}%`,
      `• Waste Methane: ${k.waste_methane_tco2e_day.toLocaleString()} tCO₂e/day | Avoided: ${k.avoided_tco2e_day.toLocaleString()} tCO₂e/day`,
      `• Fleet 2-opt Savings: ${report.fleet_optimization.diesel_saved_liters_day} L diesel/day (${report.fleet_optimization.co2e_saved_tonnes_year} tCO₂e/yr)`,
    ].join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (!report) {
    return <div className="glass-panel rounded-2xl h-96 animate-pulse" />;
  }

  const k = report.executive_kpis;

  return (
    <div className="space-y-6">
      {/* Action Bar (hidden when printing to PDF) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-emerald-400" />
            Executive Climate Dossier &amp; PDF Export
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Print-ready white-paper PDF report and raw ward CSV dataset synthesized live from the backend.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleCopySummary}
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-slate-200 hover:border-cyan-500/50 transition flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            {copied ? "Copied Brief!" : "Copy Summary"}
          </button>
          <a
            href={`${API_BASE}/api/v1/reports/export/csv`}
            download="vayubhoomi_bengaluru_wards.csv"
            className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-medium text-emerald-300 hover:border-emerald-500/50 transition flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      {/* Report Document Body */}
      <div className="glass-panel rounded-2xl p-6 sm:p-8 space-y-8 print-break-avoid">
        {/* Document Header */}
        <div className="border-b border-slate-800/80 pb-5 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-mono uppercase tracking-widest text-emerald-400 font-semibold">
              VayuBhoomi • Bengaluru Climate Intelligence Brief
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white print-dark-text mt-1">
              Carbon Emission Mix &amp; Waste Methane Assessment
            </h2>
            <p className="text-xs text-slate-400 print-muted-text mt-1.5">
              Scope: Greater Bengaluru (8 BBMP Zones • 32 Representative Wards • {k.facilities_total} Processing/Landfill Nodes)
            </p>
          </div>
          <div className="text-right text-xs font-mono text-slate-400 print-muted-text">
            <div>As of: <strong className="text-white print-dark-text">{report.as_of_date}</strong></div>
            <div>Net-Zero Readiness: <strong className="text-emerald-400">{k.avg_net_zero_score}/100</strong></div>
            <div>Critical Facilities: <strong className="text-rose-400">{k.facilities_critical}/{k.facilities_total}</strong></div>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print-break-avoid">
          {[
            { label: "Annualized Emissions", val: `${k.annualized_mt_co2e} Mt`, sub: `${k.daily_total_tco2e.toLocaleString()} tCO₂e / day`, color: "text-cyan-300" },
            { label: "Daily Municipal Waste", val: `${k.daily_waste_tpd.toLocaleString()} TPD`, sub: `${k.landfill_diversion_pct}% landfill diversion`, color: "text-emerald-300" },
            { label: "Landfill Methane (CH₄)", val: `${k.waste_methane_tco2e_day.toLocaleString()} t`, sub: "CO₂e / day from wet waste", color: "text-rose-400" },
            { label: "Emissions Avoided", val: `${k.avoided_tco2e_day.toLocaleString()} t`, sub: "Compost, biogas & DWCC", color: "text-emerald-400" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl bg-slate-900/70 border border-slate-800 p-4">
              <div className="text-[11px] uppercase text-slate-400 print-muted-text">{item.label}</div>
              <div className={`text-2xl font-bold font-mono mt-1 print-dark-text ${item.color}`}>{item.val}</div>
              <div className="text-[11px] text-slate-500 print-muted-text mt-0.5">{item.sub}</div>
            </div>
          ))}
        </div>

        {/* Emission Mix Bar + Policy Scenarios */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print-break-avoid">
          <div>
            <h3 className="text-sm font-bold text-white print-dark-text mb-3">
              Daily Carbon Emission Mix (tCO₂e)
            </h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.emission_mix} layout="vertical" margin={{ left: 12 }}>
                  <XAxis type="number" tick={{ fill: "#94A3B8", fontSize: 10 }} />
                  <YAxis
                    type="category"
                    dataKey="sector"
                    width={120}
                    tick={{ fill: "#CBD5E1", fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#090E1A",
                      borderColor: "#334155",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="tco2e" radius={[0, 6, 6, 0]}>
                    {report.emission_mix.map((e) => (
                      <Cell key={e.sector} fill={e.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white print-dark-text">
              Projected Policy Pathways (Digital Twin Model)
            </h3>
            {report.policy_scenarios.map((sc) => (
              <div
                key={sc.name}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white print-dark-text">{sc.name}</span>
                  <span className="font-mono text-xs font-bold text-emerald-400">
                    -{sc.reduction_pct}% CO₂e
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs font-mono text-slate-300 print-muted-text pt-1">
                  <div>
                    <span className="block text-[10px] font-sans text-slate-500">Saved / yr</span>
                    {sc.annual_co2e_saved_kt.toLocaleString()} kt
                  </div>
                  <div>
                    <span className="block text-[10px] font-sans text-slate-500">Savings / yr</span>
                    ₹{sc.economic_savings_inr_cr} Cr
                  </div>
                  <div>
                    <span className="block text-[10px] font-sans text-slate-500">Net-Zero</span>
                    {sc.net_zero_year}
                  </div>
                </div>
              </div>
            ))}

            <div className="rounded-xl bg-cyan-500/10 border border-cyan-500/25 p-3.5 flex items-center gap-3 text-xs">
              <Truck className="w-5 h-5 text-cyan-400 shrink-0" />
              <div className="text-slate-200 print-dark-text">
                <strong>2-opt Fleet Route Impact:</strong> {report.fleet_optimization.trucks_covered} trucks across {report.fleet_optimization.routes_optimized} corridors save{" "}
                <span className="font-mono text-cyan-300">{report.fleet_optimization.diesel_saved_liters_day} L/day</span> diesel ({report.fleet_optimization.co2e_saved_tonnes_year} tCO₂e/yr).
              </div>
            </div>
          </div>
        </div>

        {/* Priority Wards Matrix */}
        <div className="print-break-avoid overflow-x-auto">
          <h3 className="text-sm font-bold text-white print-dark-text mb-3 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            Top 10 Priority Emission &amp; Waste Wards
          </h3>
          <table className="w-full text-xs text-left min-w-[680px]">
            <thead className="text-[10px] uppercase text-slate-400 print-muted-text border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Ward</th>
                <th className="py-2 pr-3">Zone</th>
                <th className="py-2 pr-3">Use</th>
                <th className="py-2 pr-3">CO₂e/day</th>
                <th className="py-2 pr-3">Waste TPD</th>
                <th className="py-2 pr-3">Segregation</th>
                <th className="py-2 pr-3">EV Share</th>
                <th className="py-2">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {report.priority_wards.map((w) => (
                <tr key={w.ward_number}>
                  <td className="py-2 pr-3 font-semibold text-white print-dark-text">{w.name}</td>
                  <td className="py-2 pr-3 text-slate-300 print-muted-text">{w.zone_name}</td>
                  <td className="py-2 pr-3 uppercase font-mono text-[10px] text-slate-400">{w.land_use}</td>
                  <td className="py-2 pr-3 font-mono text-cyan-300 print-dark-text">{w.daily_co2e_t}t</td>
                  <td className="py-2 pr-3 font-mono text-slate-200 print-dark-text">{w.daily_waste_tpd}</td>
                  <td className="py-2 pr-3 font-mono text-emerald-300 print-dark-text">{w.segregation_pct}%</td>
                  <td className="py-2 pr-3 font-mono text-slate-300 print-muted-text">{w.ev_share_pct}%</td>
                  <td className="py-2 uppercase font-mono text-[10px] text-rose-400">{w.risk_level}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Methodology Footnote */}
        <div className="border-t border-slate-800/80 pt-4 text-[11px] text-slate-400 print-muted-text leading-relaxed">
          <strong className="text-slate-200 print-dark-text">Methodology &amp; Data Provenance:</strong>{" "}
          {report.methodology}
        </div>
      </div>
    </div>
  );
}
