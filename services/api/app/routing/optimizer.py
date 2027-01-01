"""Garbage truck route optimizer using Haversine distance + Nearest Neighbor + 2-opt local search."""

from math import atan2, cos, radians, sin, sqrt
from typing import Sequence

EARTH_RADIUS_KM = 6371.0
DIESEL_KM_PER_LITER = 3.2  # Heavy municipal compactor truck baseline
DIESEL_KG_CO2E_PER_LITER = 2.68


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two coordinates in kilometers."""
    d_lat = radians(lat2 - lat1)
    d_lng = radians(lng2 - lng1)
    a = (
        sin(d_lat / 2) ** 2
        + cos(radians(lat1)) * cos(radians(lat2)) * sin(d_lng / 2) ** 2
    )
    return EARTH_RADIUS_KM * 2 * atan2(sqrt(a), sqrt(1 - a))


def route_distance_km(points: Sequence[tuple[float, float]]) -> float:
    """Total path distance across an ordered sequence of (lat, lng) points."""
    if len(points) < 2:
        return 0.0
    # Slight Bengaluru urban road detour multiplier (1.28x straight-line distance)
    return round(
        sum(
            haversine_km(points[i][0], points[i][1], points[i + 1][0], points[i + 1][1])
            for i in range(len(points) - 1)
        )
        * 1.28,
        2,
    )


def optimize_stop_order(
    depot: tuple[float, float],
    stops: Sequence[dict],
    destination: tuple[float, float],
) -> tuple[list[dict], list[dict], float, float]:
    """
    Compare a naive/unoptimized pickup sequence against a Nearest-Neighbor + 2-opt optimized sequence.

    Each stop dict must contain {"name", "lat", "lng"}.
    Returns (baseline_seq, optimized_seq, baseline_km, optimized_km).
    """
    baseline_seq = list(stops)
    baseline_points = [depot] + [(s["lat"], s["lng"]) for s in baseline_seq] + [destination]
    baseline_km = route_distance_km(baseline_points)

    if len(stops) <= 2:
        return baseline_seq, list(stops), baseline_km, baseline_km

    # Step 1: Nearest-Neighbor greedy tour starting from depot
    remaining = list(stops)
    current = depot
    ordered: list[dict] = []
    while remaining:
        nxt = min(remaining, key=lambda s: haversine_km(current[0], current[1], s["lat"], s["lng"]))
        ordered.append(nxt)
        current = (nxt["lat"], nxt["lng"])
        remaining.remove(nxt)

    # Step 2: 2-opt refinement minimizing depot -> stops -> destination
    def full_dist(seq: list[dict]) -> float:
        pts = [depot] + [(s["lat"], s["lng"]) for s in seq] + [destination]
        return route_distance_km(pts)

    best_seq = ordered
    best_dist = full_dist(best_seq)
    improved = True
    while improved:
        improved = False
        for i in range(len(best_seq) - 1):
            for j in range(i + 1, len(best_seq)):
                candidate = best_seq[:i] + list(reversed(best_seq[i : j + 1])) + best_seq[j + 1 :]
                cand_dist = full_dist(candidate)
                if cand_dist + 0.05 < best_dist:
                    best_seq = candidate
                    best_dist = cand_dist
                    improved = True

    return baseline_seq, best_seq, baseline_km, round(best_dist, 2)


def compute_route_savings(baseline_km: float, optimized_km: float, truck_count: int) -> dict:
    """Estimate fuel and CO2e saved per day across a zone's truck fleet."""
    km_saved_per_truck = max(0.0, baseline_km - optimized_km)
    total_km_saved = km_saved_per_truck * truck_count
    diesel_saved = total_km_saved / DIESEL_KM_PER_LITER
    co2e_saved_kg = diesel_saved * DIESEL_KG_CO2E_PER_LITER
    pct_saved = ((baseline_km - optimized_km) / baseline_km * 100.0) if baseline_km > 0 else 0.0

    return {
        "baseline_distance_km": round(baseline_km, 2),
        "optimized_distance_km": round(optimized_km, 2),
        "distance_saved_pct": round(max(0.0, pct_saved), 1),
        "diesel_saved_liters_day": round(diesel_saved, 1),
        "co2e_saved_kg_day": round(co2e_saved_kg, 1),
    }
