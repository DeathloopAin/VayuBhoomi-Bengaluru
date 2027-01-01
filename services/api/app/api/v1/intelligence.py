"""Policy Simulator, ML Forecasting, Anomaly Detection, and Truck Route Optimization APIs."""

from datetime import timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_optional
from app.db.session import get_db
from app.ml.forecaster import detect_anomalies, forecast_series
from app.models.entities import (
    EmissionRecord,
    ScenarioRun,
    TruckRoute,
    User,
    Ward,
    WasteRecord,
    Zone,
)
from app.routing.optimizer import compute_route_savings, optimize_stop_order
from app.schemas.api import CustomRouteRequest, SaveScenarioRequest, SimulatorInput
from app.simulation.engine import BASELINE_POLICY, run_policy_simulation

router = APIRouter(tags=["Intelligence & Simulation"])


async def _load_zone_baselines(db: AsyncSession) -> list[dict]:
    max_date = await db.scalar(select(func.max(EmissionRecord.record_date)))
    if not max_date:
        return []
    em_rows = (
        await db.execute(
            select(
                Zone.code,
                Zone.name,
                Zone.net_zero_score,
                func.sum(EmissionRecord.transport_tco2e),
                func.sum(EmissionRecord.power_buildings_tco2e),
                func.sum(EmissionRecord.waste_methane_tco2e),
                func.sum(EmissionRecord.industry_tco2e),
                func.sum(EmissionRecord.open_burning_tco2e),
            )
            .join(Ward, Ward.zone_id == Zone.id)
            .join(EmissionRecord, EmissionRecord.ward_id == Ward.id)
            .where(EmissionRecord.record_date == max_date)
            .group_by(Zone.id, Zone.code, Zone.name, Zone.net_zero_score)
        )
    ).all()

    w_rows = (
        await db.execute(
            select(Zone.code, func.sum(WasteRecord.total_tpd))
            .join(Ward, Ward.zone_id == Zone.id)
            .join(WasteRecord, WasteRecord.ward_id == Ward.id)
            .where(WasteRecord.record_date == max_date)
            .group_by(Zone.code)
        )
    ).all()
    w_map = {code: float(tpd or 0) for code, tpd in w_rows}

    return [
        {
            "code": r[0],
            "name": r[1],
            "current_net_zero_score": float(r[2]),
            "transport_tco2e": float(r[3]),
            "power_buildings_tco2e": float(r[4]),
            "waste_methane_tco2e": float(r[5]),
            "industry_tco2e": float(r[6]),
            "open_burning_tco2e": float(r[7]),
            "daily_waste_tpd": w_map.get(r[0], 0.0),
        }
        for r in em_rows
    ]


@router.get("/simulator/defaults")
async def get_simulator_defaults():
    return BASELINE_POLICY


@router.post("/simulator/run")
async def run_simulator(payload: SimulatorInput, db: AsyncSession = Depends(get_db)):
    baselines = await _load_zone_baselines(db)
    if not baselines:
        raise HTTPException(status_code=503, detail="Database not initialized.")
    return run_policy_simulation(payload, baselines)


@router.post("/simulator/scenarios")
async def save_scenario(
    payload: SaveScenarioRequest,
    db: AsyncSession = Depends(get_db),
    user: Optional[User] = Depends(get_current_user_optional),
):
    baselines = await _load_zone_baselines(db)
    result = run_policy_simulation(payload.inputs, baselines)
    record = ScenarioRun(
        name=payload.name.strip(),
        created_by=user.full_name if user else "Hackathon Guest",
        inputs=payload.inputs.model_dump(),
        summary={
            "annual_co2e_saved_kt": result["annual_co2e_saved_kt"],
            "reduction_pct": result["reduction_pct"],
            "projected_net_zero_year": result["projected_net_zero_year"],
            "economic_savings_inr_cr_year": result["economic_savings_inr_cr_year"],
        },
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)
    return {
        "id": record.id,
        "name": record.name,
        "created_by": record.created_by,
        "inputs": record.inputs,
        "summary": record.summary,
        "created_at": record.created_at.isoformat(),
    }


@router.get("/simulator/scenarios")
async def list_scenarios(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(ScenarioRun).order_by(desc(ScenarioRun.created_at)).limit(20))).scalars().all()
    return [
        {
            "id": r.id,
            "name": r.name,
            "created_by": r.created_by,
            "inputs": r.inputs,
            "summary": r.summary,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/forecast")
async def get_forecast(
    zone_code: Optional[str] = Query(None),
    horizon_days: int = Query(30, ge=7, le=90),
    db: AsyncSession = Depends(get_db),
):
    """30-day (or custom horizon) carbon & waste forecast with 90% confidence bands."""
    em_stmt = (
        select(
            EmissionRecord.record_date,
            func.sum(EmissionRecord.total_tco2e),
            func.sum(EmissionRecord.waste_methane_tco2e),
        )
        .join(Ward, Ward.id == EmissionRecord.ward_id)
        .join(Zone, Zone.id == Ward.zone_id)
    )
    w_stmt = (
        select(WasteRecord.record_date, func.sum(WasteRecord.total_tpd))
        .join(Ward, Ward.id == WasteRecord.ward_id)
        .join(Zone, Zone.id == Ward.zone_id)
    )
    if zone_code:
        em_stmt = em_stmt.where(Zone.code == zone_code.upper())
        w_stmt = w_stmt.where(Zone.code == zone_code.upper())

    em_rows = (await db.execute(em_stmt.group_by(EmissionRecord.record_date).order_by(EmissionRecord.record_date))).all()
    w_rows = (await db.execute(w_stmt.group_by(WasteRecord.record_date).order_by(WasteRecord.record_date))).all()

    if not em_rows:
        raise HTTPException(status_code=404, detail="No historical data found for selection.")

    dates = [r[0] for r in em_rows]
    co2_vals = [float(r[1]) for r in em_rows]
    ch4_vals = [float(r[2]) for r in em_rows]
    w_dates = [r[0] for r in w_rows]
    w_vals = [float(r[1]) for r in w_rows]

    return {
        "scope": zone_code.upper() if zone_code else "ALL_BENGALURU",
        "model": "OLS Trend + Day-of-Week Seasonal Decomposition",
        "horizon_days": horizon_days,
        "history_co2e": [
            {"date": d.isoformat(), "actual": round(v, 1)}
            for d, v in zip(dates[-30:], co2_vals[-30:])
        ],
        "forecast_co2e": forecast_series(dates, co2_vals, horizon_days),
        "forecast_methane": forecast_series(dates, ch4_vals, horizon_days),
        "forecast_waste_tpd": forecast_series(w_dates, w_vals, horizon_days),
    }


@router.get("/anomalies")
async def get_anomalies(db: AsyncSession = Depends(get_db)):
    """Rolling z-score anomalies across Bengaluru wards (last 14 days vs 90-day baseline)."""
    max_date = await db.scalar(select(func.max(EmissionRecord.record_date)))
    if not max_date:
        return {"emissions": [], "waste": []}
    cutoff = max_date - timedelta(days=60)

    em_rows = (
        await db.execute(
            select(EmissionRecord.record_date, Ward.name, Zone.code, EmissionRecord.total_tco2e)
            .join(Ward, Ward.id == EmissionRecord.ward_id)
            .join(Zone, Zone.id == Ward.zone_id)
            .where(EmissionRecord.record_date >= cutoff)
        )
    ).all()

    w_rows = (
        await db.execute(
            select(WasteRecord.record_date, Ward.name, Zone.code, WasteRecord.total_tpd)
            .join(Ward, Ward.id == WasteRecord.ward_id)
            .join(Zone, Zone.id == Ward.zone_id)
            .where(WasteRecord.record_date >= cutoff)
        )
    ).all()

    em_records = [
        {"date": r[0].isoformat(), "ward_name": r[1], "zone_code": r[2], "total_tco2e": float(r[3])}
        for r in em_rows
    ]
    w_records = [
        {"date": r[0].isoformat(), "ward_name": r[1], "zone_code": r[2], "total_tpd": float(r[3])}
        for r in w_rows
    ]

    return {
        "method": "Rolling z-score (|z| >= 1.75 vs ward baseline)",
        "emissions": detect_anomalies(em_records, "total_tco2e"),
        "waste": detect_anomalies(w_records, "total_tpd"),
    }


@router.get("/routes")
async def list_truck_routes(db: AsyncSession = Depends(get_db)):
    """All 8 BBMP zone optimized waste compactor routes with before/after CO2e & fuel savings."""
    routes = (await db.execute(select(TruckRoute).order_by(desc(TruckRoute.co2e_saved_kg_day)))).scalars().all()
    total_diesel = sum(r.diesel_saved_liters_day for r in routes)
    total_co2_kg = sum(r.co2e_saved_kg_day for r in routes)
    avg_pct = sum(r.distance_saved_pct for r in routes) / len(routes) if routes else 0.0

    return {
        "summary": {
            "total_routes": len(routes),
            "total_trucks": sum(r.truck_count for r in routes),
            "avg_distance_saved_pct": round(avg_pct, 1),
            "total_diesel_saved_liters_day": round(total_diesel, 1),
            "total_co2e_saved_kg_day": round(total_co2_kg, 1),
            "annual_co2e_saved_tonnes": round(total_co2_kg * 365 / 1000.0, 1),
        },
        "routes": [
            {
                "id": r.id,
                "route_code": r.route_code,
                "zone_code": r.zone_code,
                "depot_name": r.depot_name,
                "destination_facility_name": r.destination_facility_name,
                "truck_count": r.truck_count,
                "baseline_distance_km": r.baseline_distance_km,
                "optimized_distance_km": r.optimized_distance_km,
                "distance_saved_pct": r.distance_saved_pct,
                "diesel_saved_liters_day": r.diesel_saved_liters_day,
                "co2e_saved_kg_day": r.co2e_saved_kg_day,
                "baseline_path": r.baseline_path,
                "optimized_path": r.optimized_path,
            }
            for r in routes
        ],
    }


@router.post("/routes/optimize")
async def optimize_custom_route(payload: CustomRouteRequest):
    """Run live Nearest-Neighbor + 2-opt optimization on custom depot/stops/destination."""
    if len(payload.stops) < 2:
        raise HTTPException(status_code=400, detail="Provide at least 2 pickup stops.")
    depot = (payload.depot_lat, payload.depot_lng)
    dest = (payload.destination_lat, payload.destination_lng)
    b_seq, o_seq, b_km, o_km = optimize_stop_order(depot, payload.stops, dest)
    metrics = compute_route_savings(b_km, o_km, payload.truck_count)
    depot_pt = {"name": payload.depot_name, "lat": depot[0], "lng": depot[1]}
    dest_pt = {"name": payload.destination_name, "lat": dest[0], "lng": dest[1]}
    return {
        "algorithm": "Nearest-Neighbor + 2-opt Local Search (Haversine × 1.28 urban detour)",
        "metrics": metrics,
        "baseline_path": [depot_pt] + b_seq + [dest_pt],
        "optimized_path": [depot_pt] + o_seq + [dest_pt],
    }
