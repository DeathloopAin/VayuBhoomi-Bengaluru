"""Executive Climate Report synthesis and CSV export endpoints."""

import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.entities import (
    EmissionRecord,
    Facility,
    IncidentReport,
    TruckRoute,
    Ward,
    WasteRecord,
    Zone,
)
from app.schemas.api import SimulatorInput
from app.simulation.engine import run_policy_simulation

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])


@router.get("/executive")
async def get_executive_report(db: AsyncSession = Depends(get_db)):
    """Synthesize a complete Bengaluru Carbon × Waste Executive Climate Dossier."""
    max_date = await db.scalar(select(func.max(EmissionRecord.record_date)))
    zones = (await db.execute(select(Zone).order_by(desc(Zone.net_zero_score)))).scalars().all()
    wards = (
        await db.execute(
            select(Ward, Zone.name, Zone.code)
            .join(Zone, Zone.id == Ward.zone_id)
            .order_by(desc(Ward.baseline_daily_co2e_t))
        )
    ).all()
    facilities = (await db.execute(select(Facility))).scalars().all()
    routes = (await db.execute(select(TruckRoute))).scalars().all()
    open_incidents = (
        await db.execute(
            select(IncidentReport)
            .where(IncidentReport.status != "resolved")
            .order_by(desc(IncidentReport.estimated_risk_co2e_kg))
        )
    ).scalars().all()

    # Latest day totals
    em_totals = (
        await db.execute(
            select(
                func.sum(EmissionRecord.transport_tco2e),
                func.sum(EmissionRecord.power_buildings_tco2e),
                func.sum(EmissionRecord.waste_methane_tco2e),
                func.sum(EmissionRecord.industry_tco2e),
                func.sum(EmissionRecord.open_burning_tco2e),
                func.sum(EmissionRecord.total_tco2e),
            ).where(EmissionRecord.record_date == max_date)
        )
    ).one()

    w_totals = (
        await db.execute(
            select(
                func.sum(WasteRecord.total_tpd),
                func.avg(WasteRecord.segregation_pct),
                func.sum(WasteRecord.landfilled_tpd),
                func.sum(WasteRecord.composted_tpd),
                func.sum(WasteRecord.biogas_tpd),
                func.sum(WasteRecord.recycled_tpd),
                func.sum(WasteRecord.methane_generated_tco2e),
                func.sum(WasteRecord.avoided_tco2e),
            ).where(WasteRecord.record_date == max_date)
        )
    ).one()

    # Run Smart 2030 and Net-Zero 2035 projections directly through our simulator engine
    zone_em_rows = (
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
    zone_waste_rows = (
        await db.execute(
            select(Zone.code, func.sum(WasteRecord.total_tpd))
            .join(Ward, Ward.zone_id == Zone.id)
            .join(WasteRecord, WasteRecord.ward_id == Ward.id)
            .where(WasteRecord.record_date == max_date)
            .group_by(Zone.code)
        )
    ).all()
    zw_map = {c: float(v or 0) for c, v in zone_waste_rows}
    baselines = [
        {
            "code": r[0],
            "name": r[1],
            "current_net_zero_score": float(r[2]),
            "transport_tco2e": float(r[3]),
            "power_buildings_tco2e": float(r[4]),
            "waste_methane_tco2e": float(r[5]),
            "industry_tco2e": float(r[6]),
            "open_burning_tco2e": float(r[7]),
            "daily_waste_tpd": zw_map.get(r[0], 0.0),
        }
        for r in zone_em_rows
    ]

    proj_2030 = run_policy_simulation(
        SimulatorInput(
            source_segregation_pct=78,
            wet_to_biogas_pct=52,
            ev_metro_shift_pct=34,
            rooftop_solar_pct=32,
            route_optimization_pct=75,
            open_burn_enforcement_pct=80,
        ),
        baselines,
    )
    proj_2035 = run_policy_simulation(
        SimulatorInput(
            source_segregation_pct=95,
            wet_to_biogas_pct=82,
            ev_metro_shift_pct=68,
            rooftop_solar_pct=65,
            route_optimization_pct=96,
            open_burn_enforcement_pct=98,
        ),
        baselines,
    )

    total_co2 = float(em_totals[5] or 1.0)
    total_waste = float(w_totals[0] or 1.0)
    diverted = float((w_totals[3] or 0) + (w_totals[4] or 0) + (w_totals[5] or 0))
    fleet_diesel_saved = sum(r.diesel_saved_liters_day for r in routes)
    fleet_co2_saved_kg = sum(r.co2e_saved_kg_day for r in routes)

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "as_of_date": max_date.isoformat() if max_date else None,
        "title": "VayuBhoomi — Bengaluru Carbon × Waste Executive Climate Dossier",
        "executive_kpis": {
            "daily_total_tco2e": round(total_co2, 1),
            "annualized_mt_co2e": round(total_co2 * 365 / 1_000_000, 2),
            "daily_waste_tpd": round(total_waste, 1),
            "avg_segregation_pct": round(float(w_totals[1] or 0), 1),
            "landfill_diversion_pct": round(diverted / total_waste * 100, 1),
            "waste_methane_tco2e_day": round(float(w_totals[6] or 0), 1),
            "avoided_tco2e_day": round(float(w_totals[7] or 0), 1),
            "avg_net_zero_score": round(sum(z.net_zero_score for z in zones) / len(zones), 1) if zones else 0,
            "facilities_critical": sum(1 for f in facilities if f.status == "critical"),
            "facilities_total": len(facilities),
            "open_incidents": len(open_incidents),
        },
        "emission_mix": [
            {"sector": "Transport & Mobility", "tco2e": round(float(em_totals[0] or 0), 1), "pct": round(float(em_totals[0] or 0) / total_co2 * 100, 1), "color": "#06B6D4"},
            {"sector": "Power & Buildings", "tco2e": round(float(em_totals[1] or 0), 1), "pct": round(float(em_totals[1] or 0) / total_co2 * 100, 1), "color": "#8B5CF6"},
            {"sector": "Waste Methane (CH₄)", "tco2e": round(float(em_totals[2] or 0), 1), "pct": round(float(em_totals[2] or 0) / total_co2 * 100, 1), "color": "#F43F5E"},
            {"sector": "Industry & Freight", "tco2e": round(float(em_totals[3] or 0), 1), "pct": round(float(em_totals[3] or 0) / total_co2 * 100, 1), "color": "#F59E0B"},
            {"sector": "Open Waste Burning", "tco2e": round(float(em_totals[4] or 0), 1), "pct": round(float(em_totals[4] or 0) / total_co2 * 100, 1), "color": "#FB7185"},
        ],
        "priority_wards": [
            {
                "ward_number": w.ward_number,
                "name": w.name,
                "zone_name": z_name,
                "zone_code": z_code,
                "land_use": w.land_use,
                "daily_co2e_t": w.baseline_daily_co2e_t,
                "daily_waste_tpd": w.baseline_daily_waste_tpd,
                "segregation_pct": w.segregation_pct,
                "ev_share_pct": w.ev_share_pct,
                "solar_coverage_pct": w.solar_coverage_pct,
                "risk_level": w.risk_level,
            }
            for w, z_name, z_code in wards[:10]
        ],
        "zone_rankings": [
            {
                "code": z.code,
                "name": z.name,
                "population": z.population,
                "net_zero_score": z.net_zero_score,
                "target_year": z.target_net_zero_year,
                "primary_hotspot": z.primary_hotspot,
            }
            for z in zones
        ],
        "fleet_optimization": {
            "routes_optimized": len(routes),
            "trucks_covered": sum(r.truck_count for r in routes),
            "diesel_saved_liters_day": round(fleet_diesel_saved, 1),
            "co2e_saved_tonnes_year": round(fleet_co2_saved_kg * 365 / 1000.0, 1),
        },
        "policy_scenarios": [
            {
                "name": "Smart BBMP 2030 (Balanced)",
                "reduction_pct": proj_2030["reduction_pct"],
                "annual_co2e_saved_kt": proj_2030["annual_co2e_saved_kt"],
                "economic_savings_inr_cr": proj_2030["economic_savings_inr_cr_year"],
                "net_zero_year": proj_2030["projected_net_zero_year"],
                "diversion_pct": proj_2030["landfill_diversion_pct"],
            },
            {
                "name": "Net-Zero Bengaluru 2035 (Ambitious)",
                "reduction_pct": proj_2035["reduction_pct"],
                "annual_co2e_saved_kt": proj_2035["annual_co2e_saved_kt"],
                "economic_savings_inr_cr": proj_2035["economic_savings_inr_cr_year"],
                "net_zero_year": proj_2035["projected_net_zero_year"],
                "diversion_pct": proj_2035["landfill_diversion_pct"],
            },
        ],
        "top_open_incidents": [
            {
                "title": inc.title,
                "zone_code": inc.zone_code,
                "severity": inc.severity,
                "status": inc.status,
                "estimated_risk_co2e_kg": inc.estimated_risk_co2e_kg,
            }
            for inc in open_incidents[:6]
        ],
        "methodology": (
            "Calibrated Bengaluru baseline model covering 8 BBMP zones and 32 representative wards. "
            "Carbon accounting applies IPCC AR6 GWP100 factors (CH₄=27.9) and India grid intensity baseline (~0.72 kg CO₂e/kWh). "
            "Route optimization uses Haversine × 1.28 urban detour with Nearest-Neighbor + 2-opt local search."
        ),
    }


@router.get("/export/csv")
async def export_wards_csv(db: AsyncSession = Depends(get_db)):
    """Download all 32 Bengaluru wards as a clean CSV spreadsheet."""
    rows = (
        await db.execute(
            select(Ward, Zone.name, Zone.code)
            .join(Zone, Zone.id == Ward.zone_id)
            .order_by(Ward.ward_number)
        )
    ).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ward_number",
        "ward_name",
        "zone_code",
        "zone_name",
        "population",
        "land_use",
        "lat",
        "lng",
        "baseline_daily_co2e_t",
        "baseline_daily_waste_tpd",
        "segregation_pct",
        "ev_share_pct",
        "solar_coverage_pct",
        "green_cover_pct",
        "risk_level",
    ])
    for w, z_name, z_code in rows:
        writer.writerow([
            w.ward_number,
            w.name,
            z_code,
            z_name,
            w.population,
            w.land_use,
            w.lat,
            w.lng,
            w.baseline_daily_co2e_t,
            w.baseline_daily_waste_tpd,
            w.segregation_pct,
            w.ev_share_pct,
            w.solar_coverage_pct,
            w.green_cover_pct,
            w.risk_level,
        ])

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="vayubhoomi_bengaluru_wards.csv"'},
    )
