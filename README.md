# VayuBhoomi — Bengaluru Carbon × Waste Digital Twin

**A hackathon-ready full-stack urban climate platform linking Bengaluru's carbon emission mix directly with its municipal waste lifecycle.**

---

## Features Built In

1. **Command Center (`/`)** — Live WebSocket telemetry ticker, 6 animated KPI cards, interactive Bengaluru spatial twin, Carbon Emission Mix donut, 30-day sector trajectory, and BBMP Zone Net-Zero Leaderboard.
2. **Interactive 3D Bengaluru Map (`/map`)** — Offline-ready crisp schematic twin + switchable **3D MapLibre GL dark vector tiles**, 8 BBMP zone polygons, 16 waste/processing facilities, animated waste-flow arcs, pulsing live hotspots, incident pins, and ward-level inspector panel.
3. **What-If Policy Digital Twin (`/simulator`)** — Interactive sliders (source segregation, wet-waste biomethanation/CBG, EV/Namma Metro shift, rooftop solar, AI truck routing, open-burning enforcement), one-click presets, real-time decarbonization curve (2027–2038), sector comparison bars, and save/load scenarios.
4. **Waste × Carbon Nexus (`/waste`)** — Animated SVG Sankey flow diagram tracing Wet/Dry/Mixed/E-Waste → Landfill CH₄ vs Compost/Biogas/Recycling, facility load cards, and transparent IPCC AR6 emission factor registry.
5. **AI Forecast & Anomaly Detection (`/forecast`)** — 14/30/60-day time-series forecasts with 90% confidence bands (OLS trend + day-of-week seasonality) and rolling z-score spike detection across 32 representative wards.
6. **Smart Garbage Truck Route Optimizer (`/routes`)** — Nearest-Neighbor + 2-opt local search reducing fleet distance, diesel burn, and CO₂e across all 8 BBMP corridors with animated truck simulation.
7. **Citizen Action & Ward Officer Portal (`/citizen`)** — Personal carbon/waste calculator with nearest BBMP facility lookup, live hotspot incident reporter (appears on the 3D map immediately), and JWT/RBAC Ward Officer dispatch & resolution workflow.

---

## Software Required (Windows)

- **Node.js (v20+)** — already installed (`v24.22.1`)
- **Python (3.12 recommended; 3.15 also supported for core requirements)** — already installed
- **Git** — already installed
- **Optional (later):** Docker Desktop for running PostgreSQL + PostGIS + Redis via `docker-compose.yml`

---

## How to Run (Beginner Step-by-Step)

### Option A: One-Click Launchers (Easiest!)
1. Double-click **`start-backend.bat`** — starts the FastAPI backend on `http://localhost:8000` (auto-creates database & seeds 90 days of Bengaluru data on first run!).
2. Double-click **`start-frontend.bat`** — starts the Next.js UI on `http://localhost:3000`.
3. Open your browser to **http://localhost:3000**!
4. Inspect live API documentation at **http://localhost:8000/docs**.

### Option B: Manual Terminal Commands

**Terminal 1 — Backend (FastAPI):**
```powershell
cd services/api
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

**Terminal 2 — Frontend (Next.js):**
```powershell
cd apps/web
npm install
npm run dev
```

---

## Demo Accounts (for Hackathon Judges)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Citizen** | `citizen@vayubhoomi.blr` | `Citizen@2027` |
| **Ward Officer** | `officer@vayubhoomi.blr` | `Officer@2027` |
| **Admin** | `admin@vayubhoomi.blr` | `Admin@2027` |

---

## Running Automated Backend Tests

```powershell
cd services/api
.\.venv\Scripts\python.exe -m pytest -v
```

---

## Data Honesty & Provenance

- **Emissions & Waste Metrics:** Clearly labeled **calibrated baseline** models (8 BBMP zones, 32 representative wards, 16 processing/landfill facilities, IPCC AR6 GWP100 factors).
- **Live Telemetry:** Real-time WebSocket stream combining diurnal city rhythm with live Bengaluru air quality from the free **Open-Meteo API** (no API key needed; falls back cleanly if offline).

---

## Optional Upgrade to PostgreSQL + PostGIS + Redis

When you install Docker Desktop:
```powershell
docker compose up -d
```
Then set `DATABASE_URL` in `services/api/.env` as shown in `services/api/.env.example`.
