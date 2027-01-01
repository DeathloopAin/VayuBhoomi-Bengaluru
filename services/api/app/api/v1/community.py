"""Citizen carbon/waste calculator, logs, and ward incident reporting endpoints."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user_optional, require_roles
from app.db.session import get_db
from app.models.entities import CitizenLog, Facility, IncidentReport, User
from app.schemas.api import (
    CitizenCalcRequest,
    IncidentCreateRequest,
    IncidentStatusUpdateRequest,
)

router = APIRouter(tags=["Citizen & Ward Officer"])

COMMUTE_FACTORS = {
    "petrol_car": (0.171, "Solo petrol car — switch to Namma Metro to cut ~87% CO₂e."),
    "two_wheeler": (0.068, "Two-wheeler — carpooling or Metro/BMTC EV cuts 55–68% CO₂e."),
    "diesel_bus": (0.045, "BMTC bus is already low-carbon per passenger!"),
    "ev_metro": (0.022, "Great choice! Namma Metro / EV is Bengaluru's cleanest commute."),
}


@router.get("/incidents")
async def list_incidents(
    zone_code: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(IncidentReport)
    if zone_code:
        stmt = stmt.where(IncidentReport.zone_code == zone_code.upper())
    if status_filter:
        stmt = stmt.where(IncidentReport.status == status_filter.lower())
    rows = (await db.execute(stmt.order_by(desc(IncidentReport.created_at)))).scalars().all()
    return [
        {
            "id": r.id,
            "title": r.title,
            "category": r.category,
            "severity": r.severity,
            "status": r.status,
            "zone_code": r.zone_code,
            "location_name": r.location_name,
            "lat": r.lat,
            "lng": r.lng,
            "description": r.description,
            "estimated_waste_kg": r.estimated_waste_kg,
            "estimated_risk_co2e_kg": r.estimated_risk_co2e_kg,
            "reporter_name": r.reporter_name,
            "officer_note": r.officer_note,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/incidents", status_code=status.HTTP_201_CREATED)
async def create_incident(
    payload: IncidentCreateRequest,
    db: AsyncSession = Depends(get_db),
    user: Optional[User] = Depends(get_current_user_optional),
):
    risk_mult = 2.05 if payload.category == "open_burning" else 1.18
    inc = IncidentReport(
        title=payload.title.strip(),
        category=payload.category,
        severity=payload.severity,
        status="open",
        zone_code=payload.zone_code.upper(),
        location_name=payload.location_name.strip(),
        lat=payload.lat,
        lng=payload.lng,
        description=payload.description.strip(),
        estimated_waste_kg=payload.estimated_waste_kg,
        estimated_risk_co2e_kg=round(payload.estimated_waste_kg * risk_mult, 1),
        reporter_name=user.full_name if user else payload.reporter_name.strip(),
        reporter_id=user.id if user else None,
    )
    db.add(inc)
    if user:
        user.eco_points += 25
    await db.commit()
    await db.refresh(inc)
    return {
        "id": inc.id,
        "title": inc.title,
        "category": inc.category,
        "severity": inc.severity,
        "status": inc.status,
        "zone_code": inc.zone_code,
        "location_name": inc.location_name,
        "lat": inc.lat,
        "lng": inc.lng,
        "estimated_waste_kg": inc.estimated_waste_kg,
        "estimated_risk_co2e_kg": inc.estimated_risk_co2e_kg,
        "reporter_name": inc.reporter_name,
        "created_at": inc.created_at.isoformat(),
    }


@router.patch("/incidents/{incident_id}/status")
async def update_incident_status(
    incident_id: int,
    payload: IncidentStatusUpdateRequest,
    db: AsyncSession = Depends(get_db),
    officer: User = Depends(require_roles("officer", "admin")),
):
    inc = await db.scalar(select(IncidentReport).where(IncidentReport.id == incident_id))
    if not inc:
        raise HTTPException(status_code=404, detail="Incident report not found.")
    inc.status = payload.status
    inc.officer_note = payload.officer_note.strip() or f"Updated by {officer.full_name}"
    await db.commit()
    await db.refresh(inc)
    return {
        "id": inc.id,
        "status": inc.status,
        "officer_note": inc.officer_note,
        "updated_at": inc.updated_at.isoformat(),
    }


@router.post("/citizen/calculate")
async def calculate_citizen_footprint(
    payload: CitizenCalcRequest,
    db: AsyncSession = Depends(get_db),
    user: Optional[User] = Depends(get_current_user_optional),
):
    zone_code = payload.zone_code.upper()
    # Recommend nearest matching Bengaluru facility in that zone
    target_types = {
        "wet_waste": ["biomethanation", "composting"],
        "dry_waste": ["dwcc_mrf"],
        "ewaste": ["ewaste", "dwcc_mrf"],
    }
    recommended_facility = None
    if payload.activity_type in target_types:
        facs = (
            await db.execute(
                select(Facility).where(
                    Facility.facility_type.in_(target_types[payload.activity_type])
                )
            )
        ).scalars().all()
        z_fac = next((f for f in facs if f.zone_code == zone_code), None)
        chosen = z_fac or (facs[0] if facs else None)
        if chosen:
            recommended_facility = {
                "name": chosen.name,
                "facility_type": chosen.facility_type,
                "zone_code": chosen.zone_code,
            }

    if payload.activity_type == "commute":
        key = payload.sub_option if payload.sub_option in COMMUTE_FACTORS else "petrol_car"
        factor, guidance = COMMUTE_FACTORS[key]
        co2e_kg = payload.quantity * factor
        car_baseline = payload.quantity * 0.171
        avoided_kg = max(0.0, car_baseline - co2e_kg)
        unit = f"km ({key.replace('_', ' ')})"
    elif payload.activity_type == "electricity":
        co2e_kg = payload.quantity * 0.72
        avoided_kg = co2e_kg * 0.45 if payload.sub_option == "rooftop_solar" else 0.0
        if payload.sub_option == "rooftop_solar":
            co2e_kg *= 0.55
            guidance = "Rooftop solar offsets ~45% of your BESCOM grid electricity footprint."
        else:
            guidance = "Every 100 kWh saved or shifted to solar avoids ~72 kg CO₂e."
        unit = "kWh"
    elif payload.activity_type == "wet_waste":
        if payload.sub_option == "composted":
            co2e_kg = payload.quantity * 0.08
            avoided_kg = payload.quantity * 0.94
            guidance = "Composting/biomethanation prevents potent landfill methane (CH₄)!"
        else:
            co2e_kg = payload.quantity * 1.18
            avoided_kg = 0.0
            guidance = "Landfilled wet waste releases ~1.18 kg CO₂e/kg as methane. Segregate green bin daily!"
        unit = "kg wet waste"
    elif payload.activity_type == "dry_waste":
        if payload.sub_option == "recycled":
            co2e_kg = payload.quantity * 0.12
            avoided_kg = payload.quantity * 1.48
            guidance = "Clean dry waste sent to a BBMP DWCC displaces virgin plastic & paper!"
        else:
            co2e_kg = payload.quantity * 0.65
            avoided_kg = 0.0
            guidance = "Rinse and drop paper, metal & plastic at your nearest DWCC instead of mixing."
        unit = "kg dry waste"
    else:  # ewaste
        if payload.sub_option == "formal_recovery":
            co2e_kg = payload.quantity * 0.25
            avoided_kg = payload.quantity * 2.65
            guidance = "Formal e-waste recycling recovers copper/gold safely and prevents toxic leaching."
        else:
            co2e_kg = payload.quantity * 2.1
            avoided_kg = 0.0
            guidance = "Never dump electronics in regular bins — route to Peenya/authorized e-waste hubs."
        unit = "kg e-waste"

    if recommended_facility:
        guidance = f"{guidance} Nearest hub: {recommended_facility['name']}."

    result = {
        "activity_type": payload.activity_type,
        "quantity": payload.quantity,
        "unit": unit,
        "co2e_kg": round(co2e_kg, 2),
        "avoided_co2e_kg": round(avoided_kg, 2),
        "trees_days_equivalent": round((co2e_kg / 21.8) * 365, 1),
        "guidance": guidance,
        "recommended_facility": recommended_facility,
    }

    if payload.save_log:
        log = CitizenLog(
            user_name=user.full_name if user else payload.user_name.strip(),
            zone_code=zone_code,
            activity_type=payload.activity_type,
            quantity=payload.quantity,
            unit=unit,
            co2e_kg=result["co2e_kg"],
            avoided_co2e_kg=result["avoided_co2e_kg"],
            guidance=guidance,
        )
        db.add(log)
        if user:
            user.eco_points += int(10 + avoided_kg * 3)
        await db.commit()

    return result


@router.get("/citizen/logs")
async def list_citizen_logs(db: AsyncSession = Depends(get_db)):
    rows = (await db.execute(select(CitizenLog).order_by(desc(CitizenLog.created_at)).limit(25))).scalars().all()
    return [
        {
            "id": r.id,
            "user_name": r.user_name,
            "zone_code": r.zone_code,
            "activity_type": r.activity_type,
            "quantity": r.quantity,
            "unit": r.unit,
            "co2e_kg": r.co2e_kg,
            "avoided_co2e_kg": r.avoided_co2e_kg,
            "guidance": r.guidance,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
