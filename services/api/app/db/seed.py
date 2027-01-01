"""Idempotent database seeder creating Bengaluru geography, 90-day time series, flows, routes & users."""

import json
import math
import random
from datetime import date, timedelta
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.db.bengaluru_data import (
    EMISSION_FACTORS,
    FACILITIES,
    INITIAL_INCIDENTS,
    WARDS,
    ZONES,
)
from app.models.entities import (
    CitizenLog,
    EmissionFactor,
    EmissionRecord,
    Facility,
    IncidentReport,
    ScenarioRun,
    TruckRoute,
    User,
    Ward,
    WasteFlow,
    WasteRecord,
    Zone,
)
from app.routing.optimizer import compute_route_savings, optimize_stop_order


def _compute_risk_level(segregation_pct: float, daily_co2e_t: float) -> str:
    if segregation_pct < 38 or daily_co2e_t >= 750:
        return "critical"
    if segregation_pct < 50 or daily_co2e_t >= 520:
        return "high"
    if segregation_pct < 65 or daily_co2e_t >= 380:
        return "moderate"
    return "low"


def _sector_shares(land_use: str) -> tuple[float, float, float, float, float]:
    """Return (transport, power_buildings, waste_methane, industry, open_burning) shares summing to 1.0."""
    if land_use == "it_hub":
        return (0.44, 0.34, 0.11, 0.08, 0.03)
    if land_use == "industrial":
        return (0.28, 0.24, 0.14, 0.29, 0.05)
    if land_use == "residential":
        return (0.37, 0.32, 0.21, 0.06, 0.04)
    return (0.41, 0.27, 0.18, 0.10, 0.04)


def _export_geojson() -> None:
    """Export the 8 BBMP zones as a reusable GeoJSON file in data/geo/."""
    try:
        geo_dir = Path(__file__).resolve().parents[4] / "data" / "geo"
        geo_dir.mkdir(parents=True, exist_ok=True)
        features = [
            {
                "type": "Feature",
                "properties": {
                    "code": z["code"],
                    "name": z["name"],
                    "population": z["population"],
                    "area_sqkm": z["area_sqkm"],
                    "net_zero_score": z["net_zero_score"],
                    "target_net_zero_year": z["target_net_zero_year"],
                    "data_source": "calibrated_baseline",
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": z["polygon_coords"],
                },
            }
            for z in ZONES
        ]
        fc = {"type": "FeatureCollection", "features": features}
        (geo_dir / "bengaluru_zones.geojson").write_text(json.dumps(fc, indent=2), encoding="utf-8")
    except OSError:
        pass


async def seed_database(db: AsyncSession) -> dict[str, int]:
    """Populate database if empty. Safe to run on every server startup."""
    existing_zones = await db.scalar(select(func.count(Zone.id)))
    if existing_zones and existing_zones > 0:
        return {"seeded": 0}

    rng = random.Random(20270101)
    _export_geojson()

    # 1. Emission Factors
    for f in EMISSION_FACTORS:
        db.add(EmissionFactor(**f))

    # 2. Zones
    zone_map: dict[str, Zone] = {}
    for z in ZONES:
        zone_obj = Zone(
            code=z["code"],
            name=z["name"],
            description=z["description"],
            population=z["population"],
            area_sqkm=z["area_sqkm"],
            center_lat=z["center_lat"],
            center_lng=z["center_lng"],
            polygon_geojson={
                "type": "Polygon",
                "coordinates": z["polygon_coords"],
            },
            net_zero_score=z["net_zero_score"],
            target_net_zero_year=z["target_net_zero_year"],
            primary_hotspot=z["primary_hotspot"],
        )
        db.add(zone_obj)
        zone_map[z["code"]] = zone_obj
    await db.flush()

    # 3. Wards
    ward_objs: list[Ward] = []
    for w in WARDS:
        ward_obj = Ward(
            ward_number=w["ward_number"],
            name=w["name"],
            zone_id=zone_map[w["zone_code"]].id,
            population=w["population"],
            lat=w["lat"],
            lng=w["lng"],
            land_use=w["land_use"],
            segregation_pct=w["segregation_pct"],
            ev_share_pct=w["ev_share_pct"],
            solar_coverage_pct=w["solar_coverage_pct"],
            green_cover_pct=w["green_cover_pct"],
            baseline_daily_waste_tpd=w["waste_tpd"],
            baseline_daily_co2e_t=w["co2e_t"],
            risk_level=_compute_risk_level(w["segregation_pct"], w["co2e_t"]),
        )
        db.add(ward_obj)
        ward_objs.append(ward_obj)
    await db.flush()

    # 4. Facilities
    fac_map: dict[str, Facility] = {}
    for fac in FACILITIES:
        fac_obj = Facility(**fac)
        db.add(fac_obj)
        fac_map[fac["code"]] = fac_obj
    await db.flush()

    # 5. 90-day Historical Emission & Waste Time-Series per Ward
    today = date.today()
    days = 90
    emission_rows: list[EmissionRecord] = []
    waste_rows: list[WasteRecord] = []

    for ward in ward_objs:
        t_s, p_s, w_s, i_s, b_s = _sector_shares(ward.land_use)
        for offset in range(days - 1, -1, -1):
            rec_date = today - timedelta(days=offset)
            weekday = rec_date.weekday()  # 0=Mon .. 6=Sun
            is_weekend = weekday >= 5
            # Realistic weekday traffic surge + gentle seasonal sine + small noise
            traffic_mult = 0.80 if is_weekend else (1.06 if weekday in (1, 2, 3) else 1.01)
            seasonal = 1.0 + 0.055 * math.sin(offset / 14.0)
            # Simulated festival waste spike ~22 days ago
            festival_boost = 1.16 if 20 <= offset <= 23 else 1.0
            noise = rng.uniform(0.95, 1.05)

            base_total = ward.baseline_daily_co2e_t * seasonal * noise
            transport = round(base_total * t_s * traffic_mult, 2)
            power = round(base_total * p_s * (0.94 if is_weekend and ward.land_use == "it_hub" else 1.02), 2)
            waste_ch4 = round(base_total * w_s * festival_boost * (1.0 - (ward.segregation_pct - 45) * 0.004), 2)
            industry = round(base_total * i_s * (0.86 if is_weekend else 1.04), 2)
            open_burn = round(base_total * b_s * (1.28 if ward.segregation_pct < 42 else 0.82), 2)
            total_co2e = round(transport + power + waste_ch4 + industry + open_burn, 2)

            emission_rows.append(
                EmissionRecord(
                    ward_id=ward.id,
                    record_date=rec_date,
                    transport_tco2e=transport,
                    power_buildings_tco2e=power,
                    waste_methane_tco2e=waste_ch4,
                    industry_tco2e=industry,
                    open_burning_tco2e=open_burn,
                    total_tco2e=total_co2e,
                    data_source="calibrated_baseline",
                )
            )

            # Waste stream composition calibrated around Bengaluru MSW profile
            waste_total = ward.baseline_daily_waste_tpd * seasonal * festival_boost * rng.uniform(0.96, 1.04)
            wet = round(waste_total * 0.56, 2)
            dry = round(waste_total * 0.28, 2)
            ewaste = round(waste_total * 0.025, 2)
            sanitary = round(waste_total * 0.035, 2)
            cd_waste = round(waste_total - (wet + dry + ewaste + sanitary), 2)

            seg_pct = round(max(18.0, min(92.0, ward.segregation_pct + rng.uniform(-2.2, 2.2))), 1)
            coll_pct = round(max(78.0, min(99.0, 86.0 + (seg_pct - 40.0) * 0.2 + rng.uniform(-1.5, 1.5))), 1)

            seg_ratio = seg_pct / 100.0
            composted = round(wet * seg_ratio * 0.62, 2)
            biogas = round(wet * seg_ratio * 0.24, 2)
            recycled = round(dry * seg_ratio * 0.78, 2)
            landfilled = round(max(0.0, (wet - composted - biogas) + (dry - recycled) * 0.8 + sanitary), 2)

            # Methane CO2e from landfilled wet waste + open-burned residual vs avoided
            wet_landfilled = max(0.0, wet - composted - biogas)
            methane_co2e = round(wet_landfilled * 1.18, 2)
            avoided_co2e = round(composted * 0.94 + biogas * 1.32 + recycled * 1.48, 2)

            waste_rows.append(
                WasteRecord(
                    ward_id=ward.id,
                    record_date=rec_date,
                    wet_tpd=wet,
                    dry_tpd=dry,
                    ewaste_tpd=ewaste,
                    sanitary_tpd=sanitary,
                    cd_waste_tpd=round(max(0.0, cd_waste), 2),
                    total_tpd=round(waste_total, 2),
                    segregation_pct=seg_pct,
                    collection_pct=coll_pct,
                    landfilled_tpd=landfilled,
                    composted_tpd=composted,
                    biogas_tpd=biogas,
                    recycled_tpd=recycled,
                    methane_generated_tco2e=methane_co2e,
                    avoided_tco2e=avoided_co2e,
                )
            )

    db.add_all(emission_rows)
    db.add_all(waste_rows)

    # 6. Waste Flows (zone -> processing facility edges for animated map arcs & Sankey)
    flow_routing = {
        "YELAHANKA": [("MITTAGANAHALLI", "mixed", "landfill", 0.42), ("YELAHANKA_BIO", "wet", "biogas", 0.30), ("MAVALLIPURA", "wet", "compost", 0.28)],
        "DASARAHALLI": [("MITTAGANAHALLI", "mixed", "landfill", 0.45), ("MS_PALYA", "wet", "compost", 0.35), ("PEENYA_EWASTE", "ewaste", "recycle", 0.20)],
        "WEST": [("KANNAHALLI", "wet", "compost", 0.44), ("MITTAGANAHALLI", "mixed", "landfill", 0.34), ("JAYANAGAR_DWCC", "dry", "recycle", 0.22)],
        "EAST": [("INDIRANAGAR_BIO", "wet", "biogas", 0.34), ("WHITEFIELD_MRF", "dry", "recycle", 0.31), ("MITTAGANAHALLI", "mixed", "landfill", 0.35)],
        "MAHADEVAPURA": [("BINGIPURA", "mixed", "landfill", 0.46), ("WHITEFIELD_MRF", "dry", "recycle", 0.26), ("MITTAGANAHALLI", "mixed", "landfill", 0.16), ("CHIKKANAGAMANGALA", "wet", "compost", 0.12)],
        "RR_NAGAR": [("KANNAHALLI", "wet", "compost", 0.38), ("SEEGEHALLI", "wet", "compost", 0.28), ("KENGERI_BIO", "wet", "biogas", 0.22), ("BINGIPURA", "mixed", "landfill", 0.12)],
        "SOUTH": [("KORAMANGALA_BIO", "wet", "biogas", 0.36), ("JAYANAGAR_DWCC", "dry", "recycle", 0.34), ("KCDC_KUDLU", "wet", "compost", 0.20), ("BINGIPURA", "mixed", "landfill", 0.10)],
        "BOMMANAHALLI": [("BINGIPURA", "mixed", "landfill", 0.43), ("KCDC_KUDLU", "wet", "compost", 0.27), ("HSR_SEG_PARK", "dry", "recycle", 0.18), ("CHIKKANAGAMANGALA", "wet", "compost", 0.12)],
    }

    for z_code, routes in flow_routing.items():
        zone_obj = zone_map[z_code]
        zone_tpd = sum(w.baseline_daily_waste_tpd for w in ward_objs if w.zone_id == zone_obj.id)
        for fac_code, stream, treatment, share in routes:
            fac_obj = fac_map[fac_code]
            tonnes = round(zone_tpd * share * 2.15, 1)  # scaled to represent total Greater Bengaluru zone volume (~5,100 TPD)
            if treatment == "landfill":
                net_co2e = round(tonnes * 1.18, 1)
            elif treatment == "biogas":
                net_co2e = round(-tonnes * 1.32, 1)
            elif treatment == "compost":
                net_co2e = round(-tonnes * 0.94, 1)
            else:
                net_co2e = round(-tonnes * 1.48, 1)
            db.add(
                WasteFlow(
                    source_zone_code=z_code,
                    source_name=f"{zone_obj.name} Zone",
                    source_lat=zone_obj.center_lat,
                    source_lng=zone_obj.center_lng,
                    facility_id=fac_obj.id,
                    waste_stream=stream,
                    daily_tonnes=tonnes,
                    treatment=treatment,
                    net_tco2e=net_co2e,
                )
            )

    # 7. Algorithmically Optimized Garbage Truck Routes (1 fleet corridor per zone)
    route_destinations = {
        "YELAHANKA": ("MITTAGANAHALLI", 6),
        "DASARAHALLI": ("MS_PALYA", 7),
        "WEST": ("KANNAHALLI", 8),
        "EAST": ("INDIRANAGAR_BIO", 6),
        "MAHADEVAPURA": ("WHITEFIELD_MRF", 10),
        "RR_NAGAR": ("KANNAHALLI", 6),
        "SOUTH": ("KORAMANGALA_BIO", 7),
        "BOMMANAHALLI": ("BINGIPURA", 9),
    }

    for z_code, (dest_code, truck_count) in route_destinations.items():
        z_obj = zone_map[z_code]
        z_wards = [w for w in ward_objs if w.zone_id == z_obj.id]
        dest = fac_map[dest_code]
        depot = (z_obj.center_lat, z_obj.center_lng)
        # Deliberately scrambled baseline sequence mimicking manual unoptimized dispatch
        naive_stops = [
            {"name": z_wards[i]["name"] if isinstance(z_wards[i], dict) else z_wards[i].name, "lat": z_wards[i].lat, "lng": z_wards[i].lng}
            for i in [0, 2, 1, 3]
            if i < len(z_wards)
        ]
        # Add two feeder points per zone for a more meaningful route optimization
        naive_stops.append({"name": f"{z_obj.name} Market Node", "lat": round(z_obj.center_lat + 0.018, 4), "lng": round(z_obj.center_lng - 0.022, 4)})
        naive_stops.append({"name": f"{z_obj.name} Transfer Bay", "lat": round(z_obj.center_lat - 0.016, 4), "lng": round(z_obj.center_lng + 0.020, 4)})

        b_seq, o_seq, b_km, o_km = optimize_stop_order(depot, naive_stops, (dest.lat, dest.lng))
        metrics = compute_route_savings(b_km, o_km, truck_count)
        depot_pt = {"name": f"{z_obj.name} Fleet Depot", "lat": depot[0], "lng": depot[1]}
        dest_pt = {"name": dest.name, "lat": dest.lat, "lng": dest.lng}

        db.add(
            TruckRoute(
                route_code=f"BLR-{z_code}-01",
                zone_code=z_code,
                depot_name=depot_pt["name"],
                destination_facility_name=dest.name,
                truck_count=truck_count,
                baseline_distance_km=metrics["baseline_distance_km"],
                optimized_distance_km=metrics["optimized_distance_km"],
                distance_saved_pct=metrics["distance_saved_pct"],
                diesel_saved_liters_day=metrics["diesel_saved_liters_day"],
                co2e_saved_kg_day=metrics["co2e_saved_kg_day"],
                baseline_path=[depot_pt] + b_seq + [dest_pt],
                optimized_path=[depot_pt] + o_seq + [dest_pt],
            )
        )

    # 8. Demo Users (for hackathon judges to test Citizen / Officer / Admin flows immediately)
    demo_users = [
        User(
            email="citizen@vayubhoomi.blr",
            full_name="Aarav Sharma",
            password_hash=hash_password("Citizen@2027"),
            role="citizen",
            zone_code="SOUTH",
            eco_points=420,
        ),
        User(
            email="officer@vayubhoomi.blr",
            full_name="Kavitha Gowda (Ward Officer)",
            password_hash=hash_password("Officer@2027"),
            role="officer",
            zone_code="MAHADEVAPURA",
            eco_points=180,
        ),
        User(
            email="admin@vayubhoomi.blr",
            full_name="Bengaluru Climate Admin",
            password_hash=hash_password("Admin@2027"),
            role="admin",
            zone_code="EAST",
            eco_points=950,
        ),
    ]
    db.add_all(demo_users)

    # 9. Initial Incident Reports
    for inc in INITIAL_INCIDENTS:
        risk_factor = 2.05 if inc["category"] == "open_burning" else 1.18
        db.add(
            IncidentReport(
                **inc,
                estimated_risk_co2e_kg=round(inc["estimated_waste_kg"] * risk_factor, 1),
            )
        )

    # 10. Sample Saved Policy Scenario
    db.add(
        ScenarioRun(
            name="Bengaluru Green 2035 Mission",
            created_by="VayuBhoomi Core",
            inputs={
                "source_segregation_pct": 85,
                "wet_to_biogas_pct": 55,
                "ev_metro_shift_pct": 45,
                "rooftop_solar_pct": 40,
                "route_optimization_pct": 80,
                "open_burn_enforcement_pct": 90,
            },
            summary={
                "annual_co2e_saved_kt": 4120.5,
                "reduction_pct": 34.8,
                "projected_net_zero_year": 2036,
            },
        )
    )

    # 11. Sample Citizen Logs
    db.add_all([
        CitizenLog(
            user_name="Aarav Sharma",
            zone_code="SOUTH",
            activity_type="wet_waste",
            quantity=3.5,
            unit="kg composted",
            co2e_kg=0.25,
            avoided_co2e_kg=3.29,
            guidance="Drop surplus organic waste at Koramangala Biomethanation Plant or home leaf composter.",
        ),
        CitizenLog(
            user_name="Diya Menon",
            zone_code="EAST",
            activity_type="commute",
            quantity=18.0,
            unit="km by Namma Metro",
            co2e_kg=0.40,
            avoided_co2e_kg=2.68,
            guidance="Purple Line metro cuts ~87% emissions vs solo petrol cab along ORR/MG Road.",
        ),
    ])

    await db.commit()
    return {
        "zones": len(ZONES),
        "wards": len(WARDS),
        "facilities": len(FACILITIES),
        "emission_records": len(emission_rows),
        "waste_records": len(waste_rows),
    }
