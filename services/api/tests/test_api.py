"""Automated API & engine tests for VayuBhoomi."""

import pytest
from httpx import ASGITransport, AsyncClient

from app.db.seed import seed_database
from app.db.session import AsyncSessionLocal, init_db
from app.main import app
from app.routing.optimizer import optimize_stop_order


@pytest.fixture(scope="module", autouse=True)
async def setup_test_db():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)


@pytest.mark.asyncio
async def test_health_and_overview():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/health")
        assert res.status_code == 200
        assert res.json()["status"] == "healthy"

        ov = await client.get("/api/v1/overview")
        assert ov.status_code == 200
        data = ov.json()
        assert data["kpis"]["zones_count"] == 8
        assert data["kpis"]["wards_count"] == 32
        assert len(data["emission_mix"]) == 5
        assert len(data["trend_30d"]) >= 25


@pytest.mark.asyncio
async def test_zones_facilities_sankey():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        zones = await client.get("/api/v1/zones")
        assert zones.status_code == 200
        assert len(zones.json()) == 8

        detail = await client.get("/api/v1/zones/SOUTH")
        assert detail.status_code == 200
        assert len(detail.json()["wards"]) == 4

        sankey = await client.get("/api/v1/waste/sankey")
        assert sankey.status_code == 200
        assert sankey.json()["totals"]["total_tpd"] > 1000


@pytest.mark.asyncio
async def test_policy_simulator_reduces_emissions():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/simulator/run",
            json={
                "source_segregation_pct": 90,
                "wet_to_biogas_pct": 70,
                "ev_metro_shift_pct": 55,
                "rooftop_solar_pct": 50,
                "route_optimization_pct": 85,
                "open_burn_enforcement_pct": 95,
            },
        )
        assert res.status_code == 200
        body = res.json()
        assert body["reduction_pct"] > 20
        assert body["annual_co2e_saved_kt"] > 0
        assert len(body["trajectory"]) == 12


@pytest.mark.asyncio
async def test_forecast_anomalies_and_routes():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        fc = await client.get("/api/v1/forecast?horizon_days=30")
        assert fc.status_code == 200
        assert len(fc.json()["forecast_co2e"]) == 30

        an = await client.get("/api/v1/anomalies")
        assert an.status_code == 200
        assert "emissions" in an.json()

        rt = await client.get("/api/v1/routes")
        assert rt.status_code == 200
        assert rt.json()["summary"]["total_routes"] == 8
        assert rt.json()["summary"]["total_co2e_saved_kg_day"] >= 0


@pytest.mark.asyncio
async def test_route_optimizer_improves_or_matches():
    depot = (12.928, 77.596)
    dest = (12.936, 77.626)
    stops = [
        {"name": "A", "lat": 12.91, "lng": 77.58},
        {"name": "B", "lat": 12.95, "lng": 77.64},
        {"name": "C", "lat": 12.915, "lng": 77.585},
        {"name": "D", "lat": 12.945, "lng": 77.63},
    ]
    _, _, base_km, opt_km = optimize_stop_order(depot, stops, dest)
    assert opt_km <= base_km + 0.01


@pytest.mark.asyncio
async def test_auth_and_citizen_flow():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        calc = await client.post(
            "/api/v1/citizen/calculate",
            json={
                "user_name": "Test User",
                "zone_code": "SOUTH",
                "activity_type": "wet_waste",
                "quantity": 5.0,
                "sub_option": "composted",
                "save_log": False,
            },
        )
        assert calc.status_code == 200
        assert calc.json()["avoided_co2e_kg"] > 4.0

        login = await client.post(
            "/api/v1/auth/login",
            json={"email": "officer@vayubhoomi.blr", "password": "Officer@2027"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        assert token

        me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["role"] == "officer"


@pytest.mark.asyncio
async def test_reports_csv_and_geo_features():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        rep = await client.get("/api/v1/reports/executive")
        assert rep.status_code == 200
        body = rep.json()
        assert len(body["priority_wards"]) == 10
        assert len(body["policy_scenarios"]) == 2
        assert body["fleet_optimization"]["trucks_covered"] > 0

        csv_res = await client.get("/api/v1/reports/export/csv")
        assert csv_res.status_code == 200
        assert "ward_name" in csv_res.text
        assert "Indiranagar" in csv_res.text

        geo = await client.get("/api/v1/geo/features")
        assert geo.status_code == 200
        assert len(geo.json()["lakes"]) >= 5
        assert len(geo.json()["corridors"]) >= 5
