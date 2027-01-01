"use client";

import React from "react";

interface SankeyData {
  streams: { id: string; label: string; tonnes_tpd: number }[];
  treatments: { id: string; label: string; tonnes_tpd: number; net_tco2e_day: number }[];
  links: { source: string; target: string; tonnes_tpd: number }[];
  totals: { total_tpd: number; landfill_methane_tco2e: number; avoided_tco2e: number };
}

const COLORS: Record<string, string> = {
  mixed: "#F43F5E",
  wet: "#10B981",
  dry: "#06B6D4",
  ewaste: "#A78BFA",
  landfill: "#F43F5E",
  compost: "#10B981",
  biogas: "#06B6D4",
  recycle: "#8B5CF6",
};

export function SankeyFlow({ data }: { data: SankeyData }) {
  const W = 820;
  const H = 340;
  const total = data.totals.total_tpd || 1;

  // Layout source nodes on left, target nodes on right
  let leftY = 28;
  const streamPos: Record<string, { y: number; h: number }> = {};
  data.streams.forEach((s) => {
    const h = Math.max(24, (s.tonnes_tpd / total) * (H - 80));
    streamPos[s.id] = { y: leftY, h };
    leftY += h + 16;
  });

  let rightY = 28;
  const treatPos: Record<string, { y: number; h: number }> = {};
  data.treatments.forEach((t) => {
    const h = Math.max(24, (t.tonnes_tpd / total) * (H - 80));
    treatPos[t.id] = { y: rightY, h };
    rightY += h + 16;
  });

  const srcCursor: Record<string, number> = {};
  const tgtCursor: Record<string, number> = {};
  Object.keys(streamPos).forEach((k) => (srcCursor[k] = streamPos[k].y));
  Object.keys(treatPos).forEach((k) => (tgtCursor[k] = treatPos[k].y));

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[640px] h-[340px]">
        <defs>
          {data.links.map((l, i) => (
            <linearGradient key={i} id={`skg-${i}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor={COLORS[l.source] || "#06B6D4"} stopOpacity="0.6" />
              <stop offset="100%" stopColor={COLORS[l.target] || "#10B981"} stopOpacity="0.55" />
            </linearGradient>
          ))}
        </defs>

        {/* Flow Ribbons */}
        {data.links.map((l, i) => {
          const sp = streamPos[l.source];
          const tp = treatPos[l.target];
          if (!sp || !tp) return null;
          const lh = Math.max(4, (l.tonnes_tpd / total) * (H - 80));
          const sy = (srcCursor[l.source] ?? sp.y) + lh / 2;
          const ty = (tgtCursor[l.target] ?? tp.y) + lh / 2;
          srcCursor[l.source] = (srcCursor[l.source] ?? sp.y) + lh;
          tgtCursor[l.target] = (tgtCursor[l.target] ?? tp.y) + lh;

          return (
            <g key={i}>
              <path
                d={`M 190 ${sy} C 380 ${sy}, 440 ${ty}, 610 ${ty}`}
                fill="none"
                stroke={`url(#skg-${i})`}
                strokeWidth={lh}
                strokeOpacity={0.62}
              />
              <path
                d={`M 190 ${sy} C 380 ${sy}, 440 ${ty}, 610 ${ty}`}
                fill="none"
                stroke={COLORS[l.target] || "#fff"}
                strokeWidth={1.6}
                className="animate-dash-flow"
                strokeOpacity={0.85}
              />
            </g>
          );
        })}

        {/* Left Nodes (Streams) */}
        {data.streams.map((s) => {
          const pos = streamPos[s.id];
          const color = COLORS[s.id] || "#06B6D4";
          return (
            <g key={s.id}>
              <rect x={24} y={pos.y} width={166} height={pos.h} rx={10} fill="#0F172A" stroke={color} strokeWidth={1.6} />
              <text x={38} y={pos.y + pos.h / 2 - 4} className="fill-white text-[12px] font-semibold">
                {s.label} Waste
              </text>
              <text x={38} y={pos.y + pos.h / 2 + 12} className="fill-slate-400 text-[10px] font-mono">
                {s.tonnes_tpd.toLocaleString()} TPD
              </text>
            </g>
          );
        })}

        {/* Right Nodes (Treatments & Carbon Outcome) */}
        {data.treatments.map((t) => {
          const pos = treatPos[t.id];
          const color = COLORS[t.id] || "#10B981";
          const isBad = t.net_tco2e_day > 0;
          return (
            <g key={t.id}>
              <rect x={610} y={pos.y} width={188} height={pos.h} rx={10} fill="#0F172A" stroke={color} strokeWidth={1.6} />
              <text x={624} y={pos.y + pos.h / 2 - 5} className="fill-white text-[12px] font-semibold">
                {t.label}
              </text>
              <text
                x={624}
                y={pos.y + pos.h / 2 + 11}
                className="text-[10px] font-mono"
                fill={isBad ? "#FB7185" : "#34D399"}
              >
                {t.tonnes_tpd.toLocaleString()} TPD • {isBad ? "+" : ""}
                {t.net_tco2e_day.toLocaleString()} tCO₂e
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
