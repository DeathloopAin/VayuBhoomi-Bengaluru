"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  BarChart3,
  FileText,
  Globe2,
  Leaf,
  Menu,
  Recycle,
  Route,
  Sliders,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useLiveTelemetry } from "@/hooks/useLiveTelemetry";

const NAV_ITEMS = [
  { href: "/", label: "Command Center", icon: Activity, badge: "LIVE" },
  { href: "/map", label: "3D City Map", icon: Globe2 },
  { href: "/simulator", label: "Policy Simulator", icon: Sliders, badge: "AI" },
  { href: "/waste", label: "Waste × Carbon", icon: Recycle },
  { href: "/forecast", label: "Forecast & Alerts", icon: BarChart3 },
  { href: "/routes", label: "Truck Optimizer", icon: Route },
  { href: "/report", label: "Climate Report", icon: FileText, badge: "PDF" },
  { href: "/citizen", label: "Citizen & Officer", icon: Users },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { tick, connected } = useLiveTelemetry();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-obsidian bg-city-grid text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-800/70 bg-slate-950/65 backdrop-blur-xl sticky top-0 h-screen z-30">
        <div className="px-5 pt-6 pb-5 border-b border-slate-800/60">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-emerald-500/25 group-hover:scale-105 transition-transform">
              <Leaf className="w-5 h-5 text-slate-950" strokeWidth={2.5} />
            </div>
            <div>
              <div className="font-bold tracking-tight text-lg leading-none text-white">
                Vayu<span className="text-emerald-400">Bhoomi</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1 tracking-wide uppercase">
                Bengaluru Twin v1.0
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? "text-white"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/40"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-emerald-500/20 to-cyan-500/15 border border-emerald-500/35"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                  />
                )}
                <Icon
                  className={`w-4 h-4 relative z-10 ${
                    active ? "text-emerald-400" : ""
                  }`}
                />
                <span className="relative z-10 flex-1">{item.label}</span>
                {item.badge && (
                  <span className="relative z-10 text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Live Telemetry Mini Card */}
        <div className="p-4 border-t border-slate-800/60">
          <div className="rounded-xl p-3.5 bg-slate-900/75 border border-slate-800/80">
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <span
                  className={`h-2 w-2 rounded-full ${
                    connected
                      ? "bg-emerald-400 shadow-[0_0_10px_#34d399] animate-pulse"
                      : "bg-amber-400"
                  }`}
                />
                {connected ? "City Pulse Live" : "Connecting WS..."}
              </span>
              <span className="font-mono text-[10px] text-slate-500">
                IST
              </span>
            </div>
            <div className="text-xl font-bold font-mono text-emerald-300 tabular-nums">
              {tick ? `${tick.city_co2e_rate_t_per_hr.toFixed(1)}` : "742.8"}
              <span className="text-xs font-normal text-slate-400 ml-1">
                tCO₂e/hr
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1.5">
              <span>Trucks: {tick?.active_compactor_trucks ?? 412}</span>
              <span>AQI: {tick?.air_quality?.us_aqi ?? 108}</span>
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-500 px-1">
            <Sparkles className="w-3 h-3 text-cyan-400 shrink-0" />
            <span>Calibrated baseline + Open-Meteo AQI</span>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 flex items-center justify-between border-b border-slate-800/60 bg-slate-950/60 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-xs uppercase tracking-widest text-emerald-400/90 font-semibold">
                Bengaluru Carbon × Waste Digital Twin
              </div>
              <div className="text-xs text-slate-400 hidden sm:block">
                12.9716° N, 77.5946° E • 8 BBMP Zones • Real-Time Telemetry
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900/80 border border-slate-800 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected ? "bg-emerald-400 animate-pulse" : "bg-amber-400"
                }`}
              />
              <span className="text-slate-300">
                {tick?.air_quality?.is_live ? "Open-Meteo Live" : "Simulated Live"}
              </span>
              <span className="font-mono text-cyan-300 font-semibold">
                PM2.5 {tick?.air_quality?.pm2_5?.toFixed(1) ?? "38.4"}
              </span>
            </div>
            <Link
              href="/simulator"
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:brightness-110 transition shadow-lg shadow-emerald-500/20"
            >
              Run Policy Twin
            </Link>
          </div>
        </header>

        {/* Mobile Drawer */}
        <AnimatePresence>
          {mobileOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileOpen(false)}
                className="fixed inset-0 bg-black/70 z-40 lg:hidden"
              />
              <motion.div
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
                className="fixed inset-y-0 left-0 w-72 bg-slate-950 border-r border-slate-800 z-50 p-4 flex flex-col lg:hidden"
              >
                <div className="flex items-center justify-between mb-6 px-2">
                  <div className="font-bold text-lg text-white">
                    Vayu<span className="text-emerald-400">Bhoomi</span>
                  </div>
                  <button
                    onClick={() => setMobileOpen(false)}
                    className="p-1.5 rounded-lg bg-slate-900 text-slate-300"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="space-y-1">
                  {NAV_ITEMS.map((item) => {
                    const active =
                      item.href === "/"
                        ? pathname === "/"
                        : pathname.startsWith(item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                          active
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                            : "text-slate-400 hover:bg-slate-800/50"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
