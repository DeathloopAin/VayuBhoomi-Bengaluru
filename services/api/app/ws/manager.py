"""WebSocket connection manager & live Bengaluru telemetry tick generator."""

import asyncio
import math
import random
from datetime import datetime, timezone
from typing import Any

from fastapi import WebSocket

from app.core.config import get_settings
from app.services.external_aqi import fetch_bengaluru_air_quality


class LiveTelemetryHub:
    """Broadcasts live simulated carbon & waste telemetry ticks to all connected browsers."""

    def __init__(self) -> None:
        self.active_connections: list[WebSocket] = []
        self._task: asyncio.Task | None = None
        self._tick_count: int = 0
        self._rng = random.Random(42)

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in self.active_connections:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def generate_tick(self, base_city_tco2e_day: float = 17850.0, base_waste_tpd: float = 5120.0) -> dict[str, Any]:
        """Generate a realistic live city heartbeat tick modulated by diurnal rhythm."""
        self._tick_count += 1
        now = datetime.now(timezone.utc)
        # Convert to IST hour (UTC + 5:30)
        ist_hour = (now.hour + 5 + (now.minute + 30) / 60.0) % 24.0
        # Peak morning (9am) & evening (6:30pm) traffic + gentle wave
        diurnal = 0.84 + 0.14 * math.sin((ist_hour - 7.0) / 24.0 * 2.0 * math.pi)
        wave = 0.025 * math.sin(self._tick_count * 0.45)
        jitter = self._rng.uniform(-0.015, 0.015)

        mult = diurnal + wave + jitter
        instant_co2e_rate_t_hr = round((base_city_tco2e_day / 24.0) * mult, 1)
        transport_pct = round(38.5 + 3.2 * math.sin(self._tick_count * 0.3) + self._rng.uniform(-0.6, 0.6), 1)
        power_pct = round(29.0 + self._rng.uniform(-0.8, 0.8), 1)
        waste_pct = round(17.2 + self._rng.uniform(-0.5, 0.5), 1)
        industry_pct = round(11.3 + self._rng.uniform(-0.4, 0.4), 1)
        burning_pct = round(max(1.5, 100.0 - (transport_pct + power_pct + waste_pct + industry_pct)), 1)

        hotspots = [
            {"name": "Bellandur ORR", "zone_code": "MAHADEVAPURA", "lat": 12.926, "lng": 77.676, "intensity": round(0.82 + self._rng.uniform(-0.08, 0.12), 2), "kind": "traffic_emission"},
            {"name": "Silk Board Junction", "zone_code": "BOMMANAHALLI", "lat": 12.917, "lng": 77.623, "intensity": round(0.88 + self._rng.uniform(-0.06, 0.09), 2), "kind": "traffic_emission"},
            {"name": "Mittaganahalli Landfill", "zone_code": "YELAHANKA", "lat": 13.101, "lng": 77.659, "intensity": round(0.91 + self._rng.uniform(-0.05, 0.07), 2), "kind": "methane_plume"},
            {"name": "Bingipura Site", "zone_code": "BOMMANAHALLI", "lat": 12.828, "lng": 77.635, "intensity": round(0.84 + self._rng.uniform(-0.07, 0.09), 2), "kind": "methane_plume"},
            {"name": "Peenya Industrial", "zone_code": "DASARAHALLI", "lat": 13.028, "lng": 77.519, "intensity": round(0.79 + self._rng.uniform(-0.06, 0.10), 2), "kind": "industrial_stack"},
            {"name": "Jayanagar DWCC", "zone_code": "SOUTH", "lat": 12.931, "lng": 77.584, "intensity": round(0.32 + self._rng.uniform(-0.05, 0.05), 2), "kind": "low_emission_node"},
        ]

        aqi = await fetch_bengaluru_air_quality()
        return {
            "type": "telemetry_tick",
            "tick": self._tick_count,
            "timestamp": now.isoformat(),
            "ist_hour": round(ist_hour, 2),
            "city_co2e_rate_t_per_hr": instant_co2e_rate_t_hr,
            "daily_projected_co2e_t": round(instant_co2e_rate_t_hr * 24.0, 1),
            "waste_collected_tpd": round(base_waste_tpd * (0.94 + 0.06 * math.cos(self._tick_count * 0.25)), 1),
            "methane_flux_tco2e_hr": round(instant_co2e_rate_t_hr * (waste_pct / 100.0), 1),
            "active_compactor_trucks": 412 + self._rng.randint(-12, 18),
            "emission_mix_pct": {
                "transport": transport_pct,
                "power_buildings": power_pct,
                "waste_methane": waste_pct,
                "industry": industry_pct,
                "open_burning": burning_pct,
            },
            "hotspots": hotspots,
            "air_quality": aqi,
            "data_source": "simulated_live_telemetry",
        }

    async def _run_loop(self) -> None:
        settings = get_settings()
        interval = max(1.5, settings.LIVE_TICK_INTERVAL_SECONDS)
        while True:
            if self.active_connections:
                payload = await self.generate_tick()
                await self.broadcast(payload)
            await asyncio.sleep(interval)

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._run_loop())

    async def stop(self) -> None:
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass


telemetry_hub = LiveTelemetryHub()
