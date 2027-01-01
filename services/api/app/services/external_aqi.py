"""Open-Meteo live Bengaluru air-quality & weather fetcher with graceful fallback cache."""

import time
from typing import Any

import httpx

from app.core.config import get_settings

_cache: dict[str, Any] = {"timestamp": 0.0, "data": None}
CACHE_TTL_SECONDS = 300.0  # 5 minutes


def _fallback_air_quality() -> dict[str, Any]:
    return {
        "source": "calibrated_fallback",
        "is_live": False,
        "pm2_5": 38.4,
        "pm10": 69.2,
        "carbon_monoxide": 485.0,
        "nitrogen_dioxide": 29.1,
        "european_aqi": 56,
        "us_aqi": 108,
        "note": "Offline/fallback baseline used when external Open-Meteo API is unreachable.",
    }


async def fetch_bengaluru_air_quality() -> dict[str, Any]:
    """Fetch live air quality for Bengaluru from free Open-Meteo API (no key needed)."""
    settings = get_settings()
    if not settings.ENABLE_OPEN_METEO:
        return _fallback_air_quality()

    now = time.time()
    if _cache["data"] and (now - _cache["timestamp"] < CACHE_TTL_SECONDS):
        return _cache["data"]

    url = "https://air-quality-api.open-meteo.com/v1/air-quality"
    params = {
        "latitude": settings.BENGALURU_LAT,
        "longitude": settings.BENGALURU_LON,
        "current": "pm2_5,pm10,carbon_monoxide,nitrogen_dioxide,european_aqi,us_aqi",
        "timezone": "Asia/Kolkata",
    }
    try:
        async with httpx.AsyncClient(timeout=4.5) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()
            curr = payload.get("current", {})
            data = {
                "source": "open_meteo_live",
                "is_live": True,
                "pm2_5": curr.get("pm2_5", 38.4),
                "pm10": curr.get("pm10", 69.2),
                "carbon_monoxide": curr.get("carbon_monoxide", 485.0),
                "nitrogen_dioxide": curr.get("nitrogen_dioxide", 29.1),
                "european_aqi": curr.get("european_aqi", 56),
                "us_aqi": curr.get("us_aqi", 108),
                "observed_at": curr.get("time"),
            }
            _cache["timestamp"] = now
            _cache["data"] = data
            return data
    except Exception:
        return _cache["data"] or _fallback_air_quality()
