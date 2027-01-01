"""Pydantic request and response schemas for VayuBhoomi API."""

from datetime import date, datetime
from typing import Any, Optional
from pydantic import BaseModel, Field


class SimulatorInput(BaseModel):
    source_segregation_pct: float = Field(45.0, ge=0, le=100, description="% of waste segregated at source")
    wet_to_biogas_pct: float = Field(24.0, ge=0, le=100, description="% of segregated wet waste sent to biomethanation/CBG")
    ev_metro_shift_pct: float = Field(12.0, ge=0, le=80, description="% of fossil road commute shifted to EV/Namma Metro")
    rooftop_solar_pct: float = Field(14.0, ge=0, le=80, description="% of building power shifted to rooftop solar")
    route_optimization_pct: float = Field(20.0, ge=0, le=100, description="% of garbage fleet using AI-optimized routes")
    open_burn_enforcement_pct: float = Field(30.0, ge=0, le=100, description="% reduction in illegal open waste burning")
    zone_code: Optional[str] = Field(None, description="Optional single BBMP zone filter")


class SaveScenarioRequest(BaseModel):
    name: str = Field(..., min_length=3, max_length=120)
    inputs: SimulatorInput


class CustomRouteRequest(BaseModel):
    depot_lat: float
    depot_lng: float
    depot_name: str = "Fleet Depot"
    destination_lat: float
    destination_lng: float
    destination_name: str = "Processing Plant"
    stops: list[dict[str, Any]]
    truck_count: int = Field(5, ge=1, le=50)


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=100)
    zone_code: str = "SOUTH"


class IncidentCreateRequest(BaseModel):
    title: str = Field(..., min_length=5, max_length=140)
    category: str = Field(..., pattern="^(overflow|open_burning|illegal_dump|smell_methane|missed_pickup)$")
    severity: str = Field("medium", pattern="^(low|medium|high|critical)$")
    zone_code: str
    location_name: str = Field(..., min_length=3, max_length=140)
    lat: float = Field(..., ge=12.75, le=13.20)
    lng: float = Field(..., ge=77.38, le=77.85)
    description: str = ""
    estimated_waste_kg: float = Field(250.0, ge=1, le=100000)
    reporter_name: str = "Bengaluru Citizen"


class IncidentStatusUpdateRequest(BaseModel):
    status: str = Field(..., pattern="^(open|dispatched|resolved)$")
    officer_note: str = ""


class CitizenCalcRequest(BaseModel):
    user_name: str = "Bengaluru Citizen"
    zone_code: str = "SOUTH"
    activity_type: str = Field(..., pattern="^(commute|electricity|wet_waste|dry_waste|ewaste)$")
    quantity: float = Field(..., gt=0, le=100000)
    sub_option: str = "default"
    save_log: bool = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]
    expires_at: Optional[datetime] = None


class OverviewPoint(BaseModel):
    date: date
    total_tco2e: float
    transport_tco2e: float
    power_buildings_tco2e: float
    waste_methane_tco2e: float
    industry_tco2e: float
    open_burning_tco2e: float
