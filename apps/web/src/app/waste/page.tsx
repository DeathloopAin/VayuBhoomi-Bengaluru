"use client";

import React, { useEffect, useState } from "react";
import { Factory, Flame, Leaf, Recycle } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { Facility } from "@/lib/types";
import { SankeyFlow } from "@/components/SankeyFlow";

interface SankeyPayload {
  streams: { id: string; label: string; tonnes_tpd: number }[];
  treatments: { id: string; label: string; tonnes_tpd: number; net_tco2e_day: number }[];
  links: { source: string; target: string; tonnes_tpd: number }[];
  totals: { total_tpd: number; landfill_methane_tco2e: number; avoided_tco2e: number };
}

interface Factor {
  code: string;
  category: string;
  label: string;
  unit: string;
  factor_kg_co2e: number;
  gwp_basis: string;
  source_note: string;
}

export default function WasteNexusPage() {
  const [sankey, setSankey] = useState<SankeyPayload | null>(null);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [factors, setFactors] = useState<Factor[]>([]);

  useEffect(() => {
    Promise.all([
      apiFetch<SankeyPayload>("/api/v1/waste/sankey"),
      apiFetch<Facility[]>("/api/v1/facilities"),
      apiFetch<Factor[]>("/api/v1/emissions/factors"),
    ]).then(([sk, fc, ef]) => {
      setSankey(sk);
      setFacilities(fc);
      setFactors(ef);
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          <Recycle className="w-6 h-6 text-emerald-400" />
          Waste × Carbon Nexus Explorer
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Tracing how every tonne of Bengaluru&apos;s wet, dry, mixed, and e-waste either generates landfill methane (CH₄) or avoids CO₂e.
        </p>
      </div>

      {/* Totals */}
      {sankey && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="glass-panel rounded-2xl p-5 border border-cyan-500/25">
            <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
              <Recycle className="w-4 h-4 text-cyan-400" /> Total Daily Waste Traced
            </div>
            <div className="text-3xl font-bold font-mono text-white mt-2">
              {sankey.totals.total_tpd.toLocaleString()} <span className="text-sm text-slate-400">TPD</span>
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-rose-500/25">
            <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-rose-400" /> Landfill Methane Impact
            </div>
            <div className="text-3xl font-bold font-mono text-rose-400 mt-2">
              +{sankey.totals.landfill_methane_tco2e.toLocaleString()} <span className="text-sm text-slate-400">tCO₂e/day</span>
            </div>
          </div>
          <div className="glass-panel rounded-2xl p-5 border border-emerald-500/25">
            <div className="text-xs text-slate-400 uppercase flex items-center gap-1.5">
              <Leaf className="w-4 h-4 text-emerald-400" /> Avoided by Processing
            </div>
            <div className="text-3xl font-bold font-mono text-emerald-400 mt-2">
              -{sankey.totals.avoided_tco2e.toLocaleString()} <span className="text-sm text-slate-400">tCO₂e/day</span>
            </div>
          </div>
        </div>
      )}

      {/* Animated Sankey */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-base font-bold text-white mb-1">
          Live Animated Flow: Waste Stream → Processing Pathway → Net CO₂e
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          Crimson flows represent unsegregated mixed waste producing methane at landfills; emerald/cyan/violet flows represent avoided carbon.
        </p>
        {sankey ? <SankeyFlow data={sankey} /> : <div className="h-72 animate-pulse bg-slate-900/50 rounded-xl" />}
      </div>

      {/* Facility Load Grid */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <Factory className="w-4 h-4 text-cyan-400" /> Bengaluru Processing & Landfill Facilities ({facilities.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {facilities.map((f) => {
            const color =
              f.status === "critical"
                ? "#F43F5E"
                : f.status === "strained"
                ? "#F59E0B"
                : "#10B981";
            return (
              <div
                key={f.code}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-semibold text-white leading-snug">{f.name}</div>
                  <span
                    className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full shrink-0"
                    style={{ color, backgroundColor: `${color}22` }}
                  >
                    {f.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {f.facility_type.replace("_", " ").toUpperCase()} • {f.zone_code}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-mono">
                    <span className="text-slate-300">
                      {f.current_load_tpd}/{f.capacity_tpd} TPD
                    </span>
                    <span style={{ color }}>{f.utilization_pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, f.utilization_pct)}%`, backgroundColor: color }}
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-500 font-mono">
                  CH₄ capture: {f.methane_capture_pct}%
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Scientific Emission Factor Registry */}
      <div className="glass-panel rounded-2xl p-5 overflow-x-auto">
        <h2 className="text-base font-bold text-white mb-1">IPCC AR6 Emission Factor Registry</h2>
        <p className="text-xs text-slate-400 mb-4">
          Transparent conversion multipliers powering our carbon calculations &amp; simulator.
        </p>
        <table className="w-full text-xs text-left min-w-[680px]">
          <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800">
            <tr>
              <th className="py-2 pr-4">Factor Label</th>
              <th className="py-2 pr-4">Category</th>
              <th className="py-2 pr-4">kg CO₂e</th>
              <th className="py-2 pr-4">Basis</th>
              <th className="py-2">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {factors.map((ef) => (
              <tr key={ef.code} className="hover:bg-slate-900/50">
                <td className="py-2.5 pr-4 font-medium text-white">{ef.label}</td>
                <td className="py-2.5 pr-4 uppercase font-mono text-cyan-300 text-[10px]">{ef.category}</td>
                <td className="py-2.5 pr-4 font-mono text-emerald-300">{ef.factor_kg_co2e}</td>
                <td className="py-2.5 pr-4 text-slate-400">{ef.gwp_basis}</td>
                <td className="py-2.5 text-slate-400">{ef.source_note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
