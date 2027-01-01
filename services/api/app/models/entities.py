"""Database models for VayuBhoomi (Bengaluru Carbon × Waste Digital Twin)."""

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Zone(Base):
    __tablename__ = "zones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(24), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    population: Mapped[int] = mapped_column(Integer)
    area_sqkm: Mapped[float] = mapped_column(Float)
    center_lat: Mapped[float] = mapped_column(Float)
    center_lng: Mapped[float] = mapped_column(Float)
    polygon_geojson: Mapped[dict] = mapped_column(JSON)
    net_zero_score: Mapped[float] = mapped_column(Float, default=50.0)
    target_net_zero_year: Mapped[int] = mapped_column(Integer, default=2045)
    primary_hotspot: Mapped[str] = mapped_column(String(120), default="")

    wards: Mapped[list["Ward"]] = relationship(back_populates="zone", cascade="all, delete-orphan")


class Ward(Base):
    __tablename__ = "wards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ward_number: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(100), index=True)
    zone_id: Mapped[int] = mapped_column(ForeignKey("zones.id"), index=True)
    population: Mapped[int] = mapped_column(Integer)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    land_use: Mapped[str] = mapped_column(String(40), default="mixed")  # residential, it_hub, industrial, mixed
    segregation_pct: Mapped[float] = mapped_column(Float, default=45.0)
    ev_share_pct: Mapped[float] = mapped_column(Float, default=8.0)
    solar_coverage_pct: Mapped[float] = mapped_column(Float, default=10.0)
    green_cover_pct: Mapped[float] = mapped_column(Float, default=14.0)
    baseline_daily_waste_tpd: Mapped[float] = mapped_column(Float, default=30.0)
    baseline_daily_co2e_t: Mapped[float] = mapped_column(Float, default=250.0)
    risk_level: Mapped[str] = mapped_column(String(20), default="moderate")  # low, moderate, high, critical

    zone: Mapped["Zone"] = relationship(back_populates="wards")
    emission_records: Mapped[list["EmissionRecord"]] = relationship(
        back_populates="ward", cascade="all, delete-orphan"
    )
    waste_records: Mapped[list["WasteRecord"]] = relationship(
        back_populates="ward", cascade="all, delete-orphan"
    )


class EmissionFactor(Base):
    __tablename__ = "emission_factors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    category: Mapped[str] = mapped_column(String(40))  # energy, transport, waste, lifecycle
    label: Mapped[str] = mapped_column(String(120))
    unit: Mapped[str] = mapped_column(String(40))  # kg_co2e_per_kg, kg_co2e_per_km, kg_co2e_per_kwh
    factor_kg_co2e: Mapped[float] = mapped_column(Float)
    gwp_basis: Mapped[str] = mapped_column(String(40), default="IPCC AR6 GWP100")
    source_note: Mapped[str] = mapped_column(String(200), default="Calibrated baseline factor")


class EmissionRecord(Base):
    __tablename__ = "emission_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ward_id: Mapped[int] = mapped_column(ForeignKey("wards.id"), index=True)
    record_date: Mapped[date] = mapped_column(Date, index=True)
    transport_tco2e: Mapped[float] = mapped_column(Float)
    power_buildings_tco2e: Mapped[float] = mapped_column(Float)
    waste_methane_tco2e: Mapped[float] = mapped_column(Float)
    industry_tco2e: Mapped[float] = mapped_column(Float)
    open_burning_tco2e: Mapped[float] = mapped_column(Float)
    total_tco2e: Mapped[float] = mapped_column(Float)
    data_source: Mapped[str] = mapped_column(String(40), default="calibrated_baseline")

    ward: Mapped["Ward"] = relationship(back_populates="emission_records")


class WasteRecord(Base):
    __tablename__ = "waste_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    ward_id: Mapped[int] = mapped_column(ForeignKey("wards.id"), index=True)
    record_date: Mapped[date] = mapped_column(Date, index=True)
    wet_tpd: Mapped[float] = mapped_column(Float)
    dry_tpd: Mapped[float] = mapped_column(Float)
    ewaste_tpd: Mapped[float] = mapped_column(Float)
    sanitary_tpd: Mapped[float] = mapped_column(Float)
    cd_waste_tpd: Mapped[float] = mapped_column(Float)
    total_tpd: Mapped[float] = mapped_column(Float)
    segregation_pct: Mapped[float] = mapped_column(Float)
    collection_pct: Mapped[float] = mapped_column(Float)
    landfilled_tpd: Mapped[float] = mapped_column(Float)
    composted_tpd: Mapped[float] = mapped_column(Float)
    biogas_tpd: Mapped[float] = mapped_column(Float)
    recycled_tpd: Mapped[float] = mapped_column(Float)
    methane_generated_tco2e: Mapped[float] = mapped_column(Float)
    avoided_tco2e: Mapped[float] = mapped_column(Float)

    ward: Mapped["Ward"] = relationship(back_populates="waste_records")


class Facility(Base):
    __tablename__ = "facilities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120))
    facility_type: Mapped[str] = mapped_column(
        String(40)
    )  # landfill, composting, biomethanation, dwcc_mrf, transfer_station, ewaste
    zone_code: Mapped[str] = mapped_column(String(24), index=True)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    capacity_tpd: Mapped[float] = mapped_column(Float)
    current_load_tpd: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(24), default="operational")  # operational, strained, critical
    methane_capture_pct: Mapped[float] = mapped_column(Float, default=0.0)


class WasteFlow(Base):
    __tablename__ = "waste_flows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_zone_code: Mapped[str] = mapped_column(String(24), index=True)
    source_name: Mapped[str] = mapped_column(String(100))
    source_lat: Mapped[float] = mapped_column(Float)
    source_lng: Mapped[float] = mapped_column(Float)
    facility_id: Mapped[int] = mapped_column(ForeignKey("facilities.id"), index=True)
    waste_stream: Mapped[str] = mapped_column(String(30))  # wet, dry, mixed, ewaste
    daily_tonnes: Mapped[float] = mapped_column(Float)
    treatment: Mapped[str] = mapped_column(String(30))  # landfill, compost, biogas, recycle, open_burn
    net_tco2e: Mapped[float] = mapped_column(Float)


class TruckRoute(Base):
    __tablename__ = "truck_routes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    route_code: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    zone_code: Mapped[str] = mapped_column(String(24), index=True)
    depot_name: Mapped[str] = mapped_column(String(120))
    destination_facility_name: Mapped[str] = mapped_column(String(120))
    truck_count: Mapped[int] = mapped_column(Integer, default=4)
    baseline_distance_km: Mapped[float] = mapped_column(Float)
    optimized_distance_km: Mapped[float] = mapped_column(Float)
    distance_saved_pct: Mapped[float] = mapped_column(Float)
    diesel_saved_liters_day: Mapped[float] = mapped_column(Float)
    co2e_saved_kg_day: Mapped[float] = mapped_column(Float)
    baseline_path: Mapped[list] = mapped_column(JSON)
    optimized_path: Mapped[list] = mapped_column(JSON)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    full_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(24), default="citizen")  # citizen, officer, admin
    zone_code: Mapped[str] = mapped_column(String(24), default="SOUTH")
    eco_points: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class IncidentReport(Base):
    __tablename__ = "incident_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(140))
    category: Mapped[str] = mapped_column(String(40))  # overflow, open_burning, illegal_dump, smell_methane, missed_pickup
    severity: Mapped[str] = mapped_column(String(20), default="medium")  # low, medium, high, critical
    status: Mapped[str] = mapped_column(String(24), default="open")  # open, dispatched, resolved
    zone_code: Mapped[str] = mapped_column(String(24), index=True)
    location_name: Mapped[str] = mapped_column(String(140))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    description: Mapped[str] = mapped_column(Text, default="")
    estimated_waste_kg: Mapped[float] = mapped_column(Float, default=250.0)
    estimated_risk_co2e_kg: Mapped[float] = mapped_column(Float, default=0.0)
    reporter_name: Mapped[str] = mapped_column(String(100), default="Anonymous Citizen")
    reporter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    officer_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class ScenarioRun(Base):
    __tablename__ = "scenario_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120))
    created_by: Mapped[str] = mapped_column(String(100), default="Public Demo")
    inputs: Mapped[dict] = mapped_column(JSON)
    summary: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class CitizenLog(Base):
    __tablename__ = "citizen_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_name: Mapped[str] = mapped_column(String(100), default="Bengaluru Citizen")
    zone_code: Mapped[str] = mapped_column(String(24), default="SOUTH")
    activity_type: Mapped[str] = mapped_column(String(40))  # commute, electricity, wet_waste, dry_waste, ewaste
    quantity: Mapped[float] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(30))
    co2e_kg: Mapped[float] = mapped_column(Float)
    avoided_co2e_kg: Mapped[float] = mapped_column(Float, default=0.0)
    guidance: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
