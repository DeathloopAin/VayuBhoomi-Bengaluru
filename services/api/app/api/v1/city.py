"""Core city overview, zones, wards, facilities, emission mix, and waste flow APIs."""

from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.entities import (
    EmissionFactor,
    EmissionRecord,
    Facility,
    IncidentReport,
    Ward,
    WasteFlow,
    WasteRecord,
    Zone,
)
from app.db.bengaluru_geo import BENGALURU_CORRIDORS, BENGALURU_LAKES
from app.services.external_aqi import fetch_bengaluru_air_quality

router = APIRouter(tags=["Bengaluru City Twin"])


@router.get("/overview")
async def get_city_overview(db: AsyncSession = Depends(get_db)):
    """Executive KPI summary, 30-day trend, emission mix, and live air quality."""
    max_date = await db.scalar(select(func.max(EmissionRecord.record_date)))
    if not max_date:
        raise HTTPException(status_code=503, detail="Database has not been seeded yet.")

    start_30 = max_date - timedelta(days=29)
    # Latest day totals
    latest_em = (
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

    latest_waste = (
        await db.execute(
            select(
                func.sum(WasteRecord.wet_tpd),
                func.sum(WasteRecord.dry_tpd),
                func.sum(WasteRecord.ewaste_tpd),
                func.sum(WasteRecord.sanitary_tpd),
                func.sum(WasteRecord.cd_waste_tpd),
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

    # 30-day daily trend
    trend_rows = (
        await db.execute(
            select(
                EmissionRecord.record_date,
                func.sum(EmissionRecord.transport_tco2e),
                func.sum(EmissionRecord.power_buildings_tco2e),
                func.sum(EmissionRecord.waste_methane_tco2e),
                func.sum(EmissionRecord.industry_tco2e),
                func.sum(EmissionRecord.open_burning_tco2e),
                func.sum(EmissionRecord.total_tco2e),
            )
            .where(EmissionRecord.record_date >= start_30)
            .group_by(EmissionRecord.record_date)
            .order_by(EmissionRecord.record_date)
        )
    ).all()

    open_incidents = await db.scalar(
        select(func.count(IncidentReport.id)).where(IncidentReport.status != "resolved")
    )
    avg_score = await db.scalar(select(func.avg(Zone.net_zero_score))) or 55.0
    total_zones = await db.scalar(select(func.count(Zone.id))) or 0
    total_wards = await db.scalar(select(func.count(Ward.id))) or 0
    total_facilities = await db.scalar(select(func.count(Facility.id))) or 0

    tot_co2e = float(latest_em[5] or 1.0)
    mix = [
        {"key": "transport", "label": "Transport & Mobility", "tco2e": round(float(latest_em[0] or 0), 1), "pct": round(float(latest_em[0] or 0) / tot_co2e * 100, 1), "color": "#06B6D4"},
        {"key": "power_buildings", "label": "Power & Buildings", "tco2e": round(float(latest_em[1] or 0), 1), "pct": round(float(latest_em[1] or 0) / tot_co2e * 100, 1), "color": "#8B5CF6"},
        {"key": "waste_methane", "label": "Waste Methane (CH₄)", "tco2e": round(float(latest_em[2] or 0), 1), "pct": round(float(latest_em[2] or 0) / tot_co2e * 100, 1), "color": "#F43F5E"},
        {"key": "industry", "label": "Industry & Freight", "tco2e": round(float(latest_em[3] or 0), 1), "pct": round(float(latest_em[3] or 0) / tot_co2e * 100, 1), "color": "#F59E0B"},
        {"key": "open_burning", "label": "Open Waste Burning", "tco2e": round(float(latest_em[4] or 0), 1), "pct": round(float(latest_em[4] or 0) / tot_co2e * 100, 1), "color": "#FB7185"},
    ]

    tot_waste = float(latest_waste[5] or 1.0)
    diverted = float((latest_waste[8] or 0) + (latest_waste[9] or 0) + (latest_waste[10] or 0))
    aqi = await fetch_bengaluru_air_quality()

    return {
        "as_of_date": max_date.isoformat(),
        "city": "Bengaluru (BBMP 8 Zones)",
        "kpis": {
            "daily_total_tco2e": round(tot_co2e, 1),
            "annualized_mt_co2e": round(tot_co2e * 365 / 1_000_000, 2),
            "daily_waste_tpd": round(tot_waste, 1),
            "source_segregation_pct": round(float(latest_waste[6] or 0), 1),
            "landfill_diversion_pct": round(diverted / tot_waste * 100, 1),
            "waste_methane_tco2e": round(float(latest_waste[11] or 0), 1),
            "avoided_tco2e_day": round(float(latest_waste[12] or 0), 1),
            "net_zero_score": round(float(avg_score), 1),
            "open_incidents": int(open_incidents or 0),
            "zones_count": int(total_zones),
            "wards_count": int(total_wards),
            "facilities_count": int(total_facilities),
        },
        "emission_mix": mix,
        "waste_breakdown": [
            {"stream": "Wet / Organic", "tpd": round(float(latest_waste[0] or 0), 1), "color": "#10B981"},
            {"stream": "Dry Recyclables", "tpd": round(float(latest_waste[1] or 0), 1), "color": "#06B6D4"},
            {"stream": "C&D Debris", "tpd": round(float(latest_waste[4] or 0), 1), "color": "#F59E0B"},
            {"stream": "Sanitary", "tpd": round(float(latest_waste[3] or 0), 1), "color": "#F43F5E"},
            {"stream": "E-Waste", "tpd": round(float(latest_waste[2] or 0), 1), "color": "#A78BFA"},
        ],
        "trend_30d": [
            {
                "date": r[0].isoformat(),
                "transport": round(float(r[1]), 1),
                "power_buildings": round(float(r[2]), 1),
                "waste_methane": round(float(r[3]), 1),
                "industry": round(float(r[4]), 1),
                "open_burning": round(float(r[5]), 1),
                "total": round(float(r[6]), 1),
            }
            for r in trend_rows
        ],
        "air_quality": aqi,
        "data_provenance": {
            "emissions_and_waste": "calibrated_baseline",
            "air_quality": aqi.get("source", "calibrated_fallback"),
            "disclaimer": "Emission & waste figures represent calibrated Bengaluru baselines for modeling; live air quality comes from Open-Meteo when connected.",
        },
    }


@router.get("/zones")
async def list_zones(db: AsyncSession = Depends(get_db)):
    """All 8 BBMP zones with GeoJSON polygons and latest emission/waste metrics."""
    max_date = await db.scalar(select(func.max(EmissionRecord.record_date)))
    zones = (await db.execute(select(Zone).order_by(desc(Zone.net_zero_score)))).scalars().all()
    wards = (await db.execute(select(Ward))).scalars().all()

    em_map: dict[int, float] = {}
    waste_map: dict[int, dict] = {}
    if max_date:
        em_rows = (
            await db.execute(
                select(
                    Ward.zone_id,
                    func.sum(EmissionRecord.total_tco2e),
                    func.sum(EmissionRecord.waste_methane_tco2e),
                    func.sum(EmissionRecord.transport_tco2e),
                    func.sum(EmissionRecord.power_buildings_tco2e),
                    func.sum(EmissionRecord.industry_tco2e),
                    func.sum(EmissionRecord.open_burning_tco2e),
                )
                .join(Ward, Ward.id == EmissionRecord.ward_id)
                .where(EmissionRecord.record_date == max_date)
                .group_by(Ward.zone_id)
            )
        ).all()
        for r in em_rows:
            em_map[r[0]] = {
                "total": round(float(r[1]), 1),
                "waste_methane": round(float(r[2]), 1),
                "transport": round(float(r[3]), 1),
                "power_buildings": round(float(r[4]), 1),
                "industry": round(float(r[5]), 1),
                "open_burning": round(float(r[6]), 1),
            }

        w_rows = (
            await db.execute(
                select(
                    Ward.zone_id,
                    func.sum(WasteRecord.total_tpd),
                    func.avg(WasteRecord.segregation_pct),
                    func.sum(WasteRecord.landfilled_tpd),
                    func.sum(WasteRecord.avoided_tco2e),
                )
                .join(Ward, Ward.id == WasteRecord.ward_id)
                .where(WasteRecord.record_date == max_date)
                .group_by(Ward.zone_id)
            )
        ).all()
        for r in w_rows:
            waste_map[r[0]] = {
                "daily_waste_tpd": round(float(r[1]), 1),
                "segregation_pct": round(float(r[2]), 1),
                "landfilled_tpd": round(float(r[3]), 1),
                "avoided_tco2e": round(float(r[4]), 1),
            }

    ward_counts: dict[int, int] = {}
    for w in wards:
        ward_counts[w.zone_id] = ward_counts.get(w.zone_id, 0) + 1

    return [
        {
            "id": z.id,
            "code": z.code,
            "name": z.name,
            "description": z.description,
            "population": z.population,
            "area_sqkm": z.area_sqkm,
            "center_lat": z.center_lat,
            "center_lng": z.center_lng,
            "polygon_geojson": z.polygon_geojson,
            "net_zero_score": z.net_zero_score,
            "target_net_zero_year": z.target_net_zero_year,
            "primary_hotspot": z.primary_hotspot,
            "ward_count": ward_counts.get(z.id, 0),
            "emissions": em_map.get(z.id, {}),
            "waste": waste_map.get(z.id, {}),
        }
        for z in zones
    ]


@router.get("/zones/{zone_code}")
async def get_zone_detail(zone_code: str, db: AsyncSession = Depends(get_db)):
    z = await db.scalar(select(Zone).where(Zone.code == zone_code.upper()))
    if not z:
        raise HTTPException(status_code=404, detail=f"Zone '{zone_code}' not found.")

    wards = (await db.execute(select(Ward).where(Ward.zone_id == z.id).order_by(Ward.ward_number))).scalars().all()
    facilities = (await db.execute(select(Facility).where(Facility.zone_code == z.code))).scalars().all()

    return {
        "zone": {
            "code": z.code,
            "name": z.name,
            "description": z.description,
            "population": z.population,
            "area_sqkm": z.area_sqkm,
            "center_lat": z.center_lat,
            "center_lng": z.center_lng,
            "net_zero_score": z.net_zero_score,
            "target_net_zero_year": z.target_net_zero_year,
            "primary_hotspot": z.primary_hotspot,
        },
        "wards": [
            {
                "ward_number": w.ward_number,
                "name": w.name,
                "population": w.population,
                "lat": w.lat,
                "lng": w.lng,
                "land_use": w.land_use,
                "segregation_pct": w.segregation_pct,
                "ev_share_pct": w.ev_share_pct,
                "solar_coverage_pct": w.solar_coverage_pct,
                "green_cover_pct": w.green_cover_pct,
                "baseline_daily_waste_tpd": w.baseline_daily_waste_tpd,
                "baseline_daily_co2e_t": w.baseline_daily_co2e_t,
                "risk_level": w.risk_level,
            }
            for w in wards
        ],
        "facilities": [
            {
                "code": f.code,
                "name": f.name,
                "facility_type": f.facility_type,
                "lat": f.lat,
                "lng": f.lng,
                "capacity_tpd": f.capacity_tpd,
                "current_load_tpd": f.current_load_tpd,
                "utilization_pct": round(f.current_load_tpd / f.capacity_tpd * 100, 1) if f.capacity_tpd else 0,
                "status": f.status,
                "methane_capture_pct": f.methane_capture_pct,
            }
            for f in facilities
        ],
    }


@router.get("/wards")
async def list_wards(
    zone_code: Optional[str] = Query(None),
    risk_level: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Ward, Zone.code, Zone.name).join(Zone, Zone.id == Ward.zone_id)
    if zone_code:
        stmt = stmt.where(Zone.code == zone_code.upper())
    if risk_level:
        stmt = stmt.where(Ward.risk_level == risk_level.lower())
    rows = (await db.execute(stmt.order_by(desc(Ward.baseline_daily_co2e_t)))).all()
    return [
        {
            "ward_number": w.ward_number,
            "name": w.name,
            "zone_code": z_code,
            "zone_name": z_name,
            "population": w.population,
            "lat": w.lat,
            "lng": w.lng,
            "land_use": w.land_use,
            "segregation_pct": w.segregation_pct,
            "ev_share_pct": w.ev_share_pct,
            "solar_coverage_pct": w.solar_coverage_pct,
            "green_cover_pct": w.green_cover_pct,
            "baseline_daily_waste_tpd": w.baseline_daily_waste_tpd,
            "baseline_daily_co2e_t": w.baseline_daily_co2e_t,
            "risk_level": w.risk_level,
        }
        for w, z_code, z_name in rows
    ]


@router.get("/facilities")
async def list_facilities(
    facility_type: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Facility)
    if facility_type:
        stmt = stmt.where(Facility.facility_type == facility_type.lower())
    facs = (await db.execute(stmt.order_by(desc(Facility.capacity_tpd)))).scalars().all()
    return [
        {
            "id": f.id,
            "code": f.code,
            "name": f.name,
            "facility_type": f.facility_type,
            "zone_code": f.zone_code,
            "lat": f.lat,
            "lng": f.lng,
            "capacity_tpd": f.capacity_tpd,
            "current_load_tpd": f.current_load_tpd,
            "utilization_pct": round(f.current_load_tpd / f.capacity_tpd * 100, 1) if f.capacity_tpd else 0,
            "status": f.status,
            "methane_capture_pct": f.methane_capture_pct,
        }
        for f in facs
    ]


@router.get("/waste/flows")
async def list_waste_flows(db: AsyncSession = Depends(get_db)):
    """Source-to-facility edges used for animated 3D map arcs and carbon nexus flow."""
    rows = (
        await db.execute(
            select(WasteFlow, Facility)
            .join(Facility, Facility.id == WasteFlow.facility_id)
            .order_by(desc(WasteFlow.daily_tonnes))
        )
    ).all()
    return [
        {
            "id": wf.id,
            "source_zone_code": wf.source_zone_code,
            "source_name": wf.source_name,
            "source_lat": wf.source_lat,
            "source_lng": wf.source_lng,
            "target_name": fac.name,
            "target_type": fac.facility_type,
            "target_lat": fac.lat,
            "target_lng": fac.lng,
            "waste_stream": wf.waste_stream,
            "daily_tonnes": wf.daily_tonnes,
            "treatment": wf.treatment,
            "net_tco2e": wf.net_tco2e,
        }
        for wf, fac in rows
    ]


@router.get("/waste/sankey")
async def get_waste_sankey(db: AsyncSession = Depends(get_db)):
    """Aggregated Waste → Stream → Treatment → Carbon Impact node-link payload."""
    flows = (await db.execute(select(WasteFlow))).scalars().all()
    by_treatment: dict[str, float] = {}
    by_stream: dict[str, float] = {}
    stream_to_treatment: dict[tuple[str, str], float] = {}
    co2e_by_treatment: dict[str, float] = {}

    for wf in flows:
        by_stream[wf.waste_stream] = by_stream.get(wf.waste_stream, 0.0) + wf.daily_tonnes
        by_treatment[wf.treatment] = by_treatment.get(wf.treatment, 0.0) + wf.daily_tonnes
        key = (wf.waste_stream, wf.treatment)
        stream_to_treatment[key] = stream_to_treatment.get(key, 0.0) + wf.daily_tonnes
        co2e_by_treatment[wf.treatment] = co2e_by_treatment.get(wf.treatment, 0.0) + wf.net_tco2e

    return {
        "streams": [
            {"id": k, "label": k.capitalize(), "tonnes_tpd": round(v, 1)}
            for k, v in sorted(by_stream.items(), key=lambda x: -x[1])
        ],
        "treatments": [
            {
                "id": k,
                "label": k.capitalize(),
                "tonnes_tpd": round(v, 1),
                "net_tco2e_day": round(co2e_by_treatment.get(k, 0.0), 1),
            }
            for k, v in sorted(by_treatment.items(), key=lambda x: -x[1])
        ],
        "links": [
            {"source": s, "target": t, "tonnes_tpd": round(v, 1)}
            for (s, t), v in sorted(stream_to_treatment.items(), key=lambda x: -x[1])
        ],
        "totals": {
            "total_tpd": round(sum(by_stream.values()), 1),
            "landfill_methane_tco2e": round(max(0.0, co2e_by_treatment.get("landfill", 0.0)), 1),
            "avoided_tco2e": round(
                abs(sum(v for k, v in co2e_by_treatment.items() if k != "landfill" and v < 0)),
                1,
            ),
        },
    }


@router.get("/emissions/factors")
async def list_emission_factors(db: AsyncSession = Depends(get_db)):
    factors = (await db.execute(select(EmissionFactor).order_by(EmissionFactor.category))).scalars().all()
    return [
        {
            "code": f.code,
            "category": f.category,
            "label": f.label,
            "unit": f.unit,
            "factor_kg_co2e": f.factor_kg_co2e,
            "gwp_basis": f.gwp_basis,
            "source_note": f.source_note,
        }
        for f in factors
    ]


@router.get("/leaderboard")
async def get_zone_leaderboard(db: AsyncSession = Depends(get_db)):
    zones = (await db.execute(select(Zone).order_by(desc(Zone.net_zero_score)))).scalars().all()
    out = []
    for idx, z in enumerate(zones, start=1):
        badge = "Net-Zero Vanguard" if idx == 1 else "Green Champion" if idx <= 3 else "Transition Zone" if idx <= 6 else "Priority Action"
        out.append({
            "rank": idx,
            "code": z.code,
            "name": z.name,
            "net_zero_score": z.net_zero_score,
            "target_net_zero_year": z.target_net_zero_year,
            "badge": badge,
            "primary_hotspot": z.primary_hotspot,
        })
    return out


@router.get("/geo/features")
async def get_geo_features():
    """Bengaluru lakes and major arterial carbon/traffic corridors for map overlays."""
    return {
        "lakes": BENGALURU_LAKES,
        "corridors": BENGALURU_CORRIDORS,
    }
