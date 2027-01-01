"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Leaf,
  LogIn,
  Shield,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { IncidentReport, ZoneSummary } from "@/lib/types";

interface CalcResponse {
  activity_type: string;
  quantity: number;
  unit: string;
  co2e_kg: number;
  avoided_co2e_kg: number;
  trees_days_equivalent: number;
  guidance: string;
}

interface AuthState {
  token: string;
  user: { full_name: string; email: string; role: string; eco_points: number };
}

export default function CitizenPage() {
  const [zones, setZones] = useState<ZoneSummary[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [auth, setAuth] = useState<AuthState | null>(null);

  // Calculator state
  const [activity, setActivity] = useState("wet_waste");
  const [subOption, setSubOption] = useState("composted");
  const [quantity, setQuantity] = useState(5);
  const [calcZone, setCalcZone] = useState("SOUTH");
  const [calcResult, setCalcResult] = useState<CalcResponse | null>(null);

  // Incident form state
  const [incTitle, setIncTitle] = useState("");
  const [incCat, setIncCat] = useState("overflow");
  const [incSev, setIncSev] = useState("high");
  const [incZone, setIncZone] = useState("MAHADEVAPURA");
  const [incLoc, setIncLoc] = useState("");
  const [incKg, setIncKg] = useState(400);
  const [incToast, setIncToast] = useState<string | null>(null);

  // Officer login state
  const [email, setEmail] = useState("officer@vayubhoomi.blr");
  const [password, setPassword] = useState("Officer@2027");
  const [authErr, setAuthErr] = useState<string | null>(null);

  const loadIncidents = () =>
    apiFetch<IncidentReport[]>("/api/v1/incidents").then(setIncidents).catch(() => {});

  useEffect(() => {
    apiFetch<ZoneSummary[]>("/api/v1/zones").then(setZones).catch(() => {});
    loadIncidents();
  }, []);

  const subOptionsMap: Record<string, { value: string; label: string }[]> = {
    wet_waste: [
      { value: "composted", label: "Composted / Biomethanation" },
      { value: "landfill", label: "Mixed / Landfill" },
    ],
    dry_waste: [
      { value: "recycled", label: "Clean Recycled at DWCC" },
      { value: "landfill", label: "Dumped Mixed" },
    ],
    ewaste: [
      { value: "formal_recovery", label: "Authorized E-Waste Hub" },
      { value: "informal", label: "Regular Bin / Informal" },
    ],
    commute: [
      { value: "ev_metro", label: "Namma Metro / EV" },
      { value: "diesel_bus", label: "BMTC Bus" },
      { value: "two_wheeler", label: "Petrol Two-Wheeler" },
      { value: "petrol_car", label: "Petrol Car / Cab" },
    ],
    electricity: [
      { value: "grid", label: "BESCOM Grid" },
      { value: "rooftop_solar", label: "With Rooftop Solar" },
    ],
  };

  const handleCalculate = async () => {
    try {
      const res = await apiFetch<CalcResponse>("/api/v1/citizen/calculate", {
        method: "POST",
        body: JSON.stringify({
          user_name: auth?.user.full_name || "Bengaluru Citizen",
          zone_code: calcZone,
          activity_type: activity,
          quantity: Number(quantity),
          sub_option: subOption,
          save_log: true,
        }),
        headers: auth ? { Authorization: `Bearer ${auth.token}` } : {},
      });
      setCalcResult(res);
    } catch {
      // ignore
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const z = zones.find((x) => x.code === incZone);
    try {
      await apiFetch("/api/v1/incidents", {
        method: "POST",
        body: JSON.stringify({
          title: incTitle,
          category: incCat,
          severity: incSev,
          zone_code: incZone,
          location_name: incLoc || `${z?.name ?? "Bengaluru"} Main Road`,
          lat: z?.center_lat ?? 12.9716,
          lng: z?.center_lng ?? 77.5946,
          estimated_waste_kg: Number(incKg),
          reporter_name: auth?.user.full_name || "Bengaluru Citizen",
        }),
        headers: auth ? { Authorization: `Bearer ${auth.token}` } : {},
      });
      setIncTitle("");
      setIncLoc("");
      setIncToast("Incident logged! Pin is now live on the 3D Bengaluru Map.");
      setTimeout(() => setIncToast(null), 3500);
      loadIncidents();
    } catch {
      // ignore
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    try {
      const res = await apiFetch<{ access_token: string; user: AuthState["user"] }>(
        "/api/v1/auth/login",
        {
          method: "POST",
          body: JSON.stringify({ email, password }),
        }
      );
      setAuth({ token: res.access_token, user: res.user });
    } catch (err: any) {
      setAuthErr(err.message || "Sign in failed");
    }
  };

  const updateIncidentStatus = async (id: number, status: string) => {
    if (!auth) return;
    try {
      await apiFetch(`/api/v1/incidents/${id}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${auth.token}` },
        body: JSON.stringify({
          status,
          officer_note: `Marked ${status} by ${auth.user.full_name}`,
        }),
      });
      loadIncidents();
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-400" />
            Citizen Action &amp; Ward Officer Portal
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Calculate your footprint, find the nearest BBMP facility, report hotspots live, or sign in as a Ward Officer to resolve alerts.
          </p>
        </div>

        {auth && (
          <div className="glass-panel rounded-xl px-4 py-2 flex items-center gap-3 text-xs border border-emerald-500/35">
            <Shield className="w-4 h-4 text-emerald-400" />
            <div>
              <div className="font-semibold text-white">{auth.user.full_name}</div>
              <div className="text-emerald-300 font-mono uppercase text-[10px]">
                {auth.user.role} • {auth.user.eco_points} eco-pts
              </div>
            </div>
            <button
              onClick={() => setAuth(null)}
              className="ml-2 text-slate-400 hover:text-white underline"
            >
              Sign out
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Citizen Calculator */}
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Leaf className="w-4 h-4 text-emerald-400" /> Personal Carbon &amp; Waste Calculator
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1">Activity Type</label>
              <select
                value={activity}
                onChange={(e) => {
                  const val = e.target.value;
                  setActivity(val);
                  setSubOption(subOptionsMap[val][0].value);
                }}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                <option value="wet_waste">Wet Organic Waste (kg)</option>
                <option value="dry_waste">Dry Recyclable Waste (kg)</option>
                <option value="ewaste">E-Waste (kg)</option>
                <option value="commute">Daily Commute (km)</option>
                <option value="electricity">Electricity Usage (kWh)</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Method / Mode</label>
              <select
                value={subOption}
                onChange={(e) => setSubOption(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                {subOptionsMap[activity].map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Quantity</label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white font-mono"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Your BBMP Zone</label>
              <select
                value={calcZone}
                onChange={(e) => setCalcZone(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                {zones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleCalculate}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition"
          >
            Calculate CO₂e &amp; Get Nearest Bengaluru Hub
          </button>

          {calcResult && (
            <div className="rounded-xl bg-slate-900/80 border border-emerald-500/30 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase text-slate-400">Net Footprint</span>
                  <div className="text-2xl font-bold font-mono text-white">
                    {calcResult.co2e_kg} kg CO₂e
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase text-emerald-400">Avoided</span>
                  <div className="text-2xl font-bold font-mono text-emerald-400">
                    -{calcResult.avoided_co2e_kg} kg
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                {calcResult.guidance}
              </p>
            </div>
          )}
        </div>

        {/* Report Incident Form */}
        <form onSubmit={handleReport} className="glass-panel rounded-2xl p-5 space-y-4">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400" /> Report Waste / Emission Hotspot
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="sm:col-span-2">
              <label className="text-slate-400 block mb-1">Issue Title</label>
              <input
                required
                minLength={5}
                value={incTitle}
                onChange={(e) => setIncTitle(e.target.value)}
                placeholder="e.g. Overflowing mixed bin near Silk Board metro exit"
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Category</label>
              <select
                value={incCat}
                onChange={(e) => setIncCat(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                <option value="overflow">Bin Overflow</option>
                <option value="open_burning">Open Burning</option>
                <option value="illegal_dump">Illegal Dumping</option>
                <option value="smell_methane">Methane / Odor</option>
                <option value="missed_pickup">Missed Pickup</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Severity</label>
              <select
                value={incSev}
                onChange={(e) => setIncSev(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">BBMP Zone</label>
              <select
                value={incZone}
                onChange={(e) => setIncZone(e.target.value)}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              >
                {zones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-400 block mb-1">Est. Waste (kg)</label>
              <input
                type="number"
                value={incKg}
                onChange={(e) => setIncKg(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-slate-400 block mb-1">Street / Landmark</label>
              <input
                value={incLoc}
                onChange={(e) => setIncLoc(e.target.value)}
                placeholder="e.g. 100 Feet Road, Indiranagar"
                className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-rose-500/90 text-white font-semibold text-sm hover:bg-rose-500 transition"
          >
            Submit Live Beacon to City Map
          </button>

          {incToast && (
            <div className="text-xs text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> {incToast}
            </div>
          )}
        </form>
      </div>

      {/* Ward Officer Login + Live Incident Queue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {!auth && (
          <form onSubmit={handleLogin} className="xl:col-span-4 glass-panel rounded-2xl p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <LogIn className="w-4 h-4 text-cyan-400" /> Ward Officer Sign-In (Demo)
            </h3>
            <p className="text-[11px] text-slate-400">
              Pre-filled with demo officer credentials so judges can test RBAC incident dispatch &amp; resolution.
            </p>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              placeholder="Email"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
              placeholder="Password"
            />
            {authErr && <div className="text-xs text-rose-400">{authErr}</div>}
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-cyan-500 text-slate-950 font-semibold text-xs hover:brightness-110 transition"
            >
              Sign In as Ward Officer
            </button>
          </form>
        )}

        <div className={`${auth ? "xl:col-span-12" : "xl:col-span-8"} glass-panel rounded-2xl p-5`}>
          <h3 className="text-base font-bold text-white mb-4">
            Live Citizen Incident Queue ({incidents.length})
          </h3>
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {incidents.map((inc) => (
              <div
                key={inc.id}
                className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{inc.title}</span>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                      {inc.zone_code}
                    </span>
                    <span
                      className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded-full ${
                        inc.status === "resolved"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : inc.status === "dispatched"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-rose-500/20 text-rose-300"
                      }`}
                    >
                      {inc.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {inc.location_name} • {inc.estimated_waste_kg} kg • Risk: {inc.estimated_risk_co2e_kg} kg CO₂e • by {inc.reporter_name}
                  </div>
                </div>

                {auth && (auth.user.role === "officer" || auth.user.role === "admin") && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => updateIncidentStatus(inc.id, "dispatched")}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/35 text-[11px] font-medium"
                    >
                      Dispatch
                    </button>
                    <button
                      onClick={() => updateIncidentStatus(inc.id, "resolved")}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[11px] font-medium"
                    >
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
