"""
What-If Policy Digital Twin simulation engine.

Computes exact sector-by-sector CO2e reductions, landfill methane avoided,
municipal cost savings, trees equivalent, projected Net-Zero year, and zone impacts
relative to Bengaluru's calibrated baseline.
"""

from typing import Any, Sequence

from app.schemas.api import SimulatorInput

# Baseline policy reference levels matching current city average
BASELINE_POLICY = {
    "source_segregation_pct": 45.0,
    "wet_to_biogas_pct": 24.0,
    "ev_metro_shift_pct": 12.0,
    "rooftop_solar_pct": 14.0,
    "route_optimization_pct": 20.0,
    "open_burn_enforcement_pct": 30.0,
}

# Approximate economic/environmental conversion constants (transparently documented)
KG_CO2E_PER_TREE_YEAR = 21.8
INR_PER_TONNE_CO2E_SOCIAL_VALUE = 1850.0
INR_SAVED_PER_LITER_DIESEL = 91.0
DIESEL_KG_CO2E_PER_LITER = 2.68


def run_policy_simulation(
    params: SimulatorInput,
    zone_baselines: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    """
    Simulate policy levers across Bengaluru zones.

    Each item in zone_baselines contains:
    code, name, transport_tco2e, power_buildings_tco2e, waste_methane_tco2e,
    industry_tco2e, open_burning_tco2e, daily_waste_tpd, current_net_zero_score
    """
    filtered = (
        [z for z in zone_baselines if z["code"] == params.zone_code]
        if params.zone_code
        else list(zone_baselines)
    )
    if not filtered:
        filtered = list(zone_baselines)

    # Deltas relative to current baseline policy
    seg_delta = (params.source_segregation_pct - BASELINE_POLICY["source_segregation_pct"]) / 100.0
    biogas_delta = (params.wet_to_biogas_pct - BASELINE_POLICY["wet_to_biogas_pct"]) / 100.0
    ev_delta = (params.ev_metro_shift_pct - BASELINE_POLICY["ev_metro_shift_pct"]) / 100.0
    solar_delta = (params.rooftop_solar_pct - BASELINE_POLICY["rooftop_solar_pct"]) / 100.0
    route_delta = (params.route_optimization_pct - BASELINE_POLICY["route_optimization_pct"]) / 100.0
    burn_delta = (params.open_burn_enforcement_pct - BASELINE_POLICY["open_burn_enforcement_pct"]) / 100.0

    # Clamp sector multipliers safely so realistic floors are respected
    transport_mult = max(0.28, min(1.18, 1.0 - ev_delta * 0.72 - route_delta * 0.08))
    power_mult = max(0.30, min(1.15, 1.0 - solar_delta * 0.76))
    # Waste methane responds strongly to BOTH source segregation and biomethanation
    methane_mult = max(0.18, min(1.32, 1.0 - seg_delta * 0.78 - biogas_delta * 0.34))
    industry_mult = max(0.68, min(1.08, 1.0 - solar_delta * 0.22 - seg_delta * 0.08))
    burning_mult = max(0.12, min(1.30, 1.0 - burn_delta * 0.76 - seg_delta * 0.22))

    base_sectors = {"transport": 0.0, "power_buildings": 0.0, "waste_methane": 0.0, "industry": 0.0, "open_burning": 0.0}
    sim_sectors = {"transport": 0.0, "power_buildings": 0.0, "waste_methane": 0.0, "industry": 0.0, "open_burning": 0.0}
    zone_impacts: list[dict[str, Any]] = []

    total_waste_tpd = 0.0
    for z in filtered:
        total_waste_tpd += z["daily_waste_tpd"]

        b_tr = z["transport_tco2e"]
        b_pw = z["power_buildings_tco2e"]
        b_wm = z["waste_methane_tco2e"]
        b_in = z["industry_tco2e"]
        b_ob = z["open_burning_tco2e"]

        s_tr = b_tr * transport_mult
        s_pw = b_pw * power_mult
        s_wm = b_wm * methane_mult
        s_in = b_in * industry_mult
        s_ob = b_ob * burning_mult

        base_sectors["transport"] += b_tr
        base_sectors["power_buildings"] += b_pw
        base_sectors["waste_methane"] += b_wm
        base_sectors["industry"] += b_in
        base_sectors["open_burning"] += b_ob

        sim_sectors["transport"] += s_tr
        sim_sectors["power_buildings"] += s_pw
        sim_sectors["waste_methane"] += s_wm
        sim_sectors["industry"] += s_in
        sim_sectors["open_burning"] += s_ob

        b_tot = b_tr + b_pw + b_wm + b_in + b_ob
        s_tot = s_tr + s_pw + s_wm + s_in + s_ob
        z_red_pct = ((b_tot - s_tot) / b_tot * 100.0) if b_tot > 0 else 0.0
        new_score = max(10.0, min(98.0, z["current_net_zero_score"] + z_red_pct * 0.85))
        zone_impacts.append({
            "zone_code": z["code"],
            "zone_name": z["name"],
            "baseline_tco2e_day": round(b_tot, 1),
            "simulated_tco2e_day": round(s_tot, 1),
            "reduction_pct": round(z_red_pct, 1),
            "projected_net_zero_score": round(new_score, 1),
        })

    base_daily = sum(base_sectors.values())
    sim_daily = sum(sim_sectors.values())
    daily_saved = base_daily - sim_daily
    reduction_pct = (daily_saved / base_daily * 100.0) if base_daily > 0 else 0.0

    annual_saved_t = daily_saved * 365.0
    annual_saved_kt = annual_saved_t / 1000.0
    methane_avoided_t_day = base_sectors["waste_methane"] - sim_sectors["waste_methane"]
    # Estimate truck diesel saved from route optimization + less long-haul landfill waste
    diesel_saved_l_day = max(0.0, (route_delta * 2600.0) + (seg_delta * 1400.0))
    # Economic value (crore INR / year = / 1e7)
    economic_savings_inr_cr = (
        (annual_saved_t * INR_PER_TONNE_CO2E_SOCIAL_VALUE)
        + (diesel_saved_l_day * 365.0 * INR_SAVED_PER_LITER_DIESEL)
    ) / 1e7
    trees_equivalent = max(0, int((annual_saved_t * 1000.0) / KG_CO2E_PER_TREE_YEAR))

    # Landfill diversion rate projection
    baseline_diversion_pct = 38.0
    projected_diversion_pct = max(
        15.0,
        min(95.0, baseline_diversion_pct + seg_delta * 62.0 + biogas_delta * 24.0),
    )

    # Projected Net-Zero year (2048 baseline pulls earlier with strong reductions)
    projected_net_zero_year = int(max(2031, min(2062, round(2048 - reduction_pct * 0.34))))

    # 12-year decarbonization trajectory curve (2027..2038)
    trajectory = []
    for idx, year in enumerate(range(2027, 2039)):
        bau_factor = 1.0 + idx * 0.018  # gentle growth under business-as-usual
        policy_ramp = min(1.0, (idx + 1) / 6.0)
        sim_factor = 1.0 - (reduction_pct / 100.0) * policy_ramp * (1.0 + idx * 0.03)
        trajectory.append({
            "year": year,
            "bau_kt_co2e": round(base_daily * 365.0 * bau_factor / 1000.0, 1),
            "simulated_kt_co2e": round(max(base_daily * 365.0 * 0.14 / 1000.0, base_daily * 365.0 * max(0.14, sim_factor) / 1000.0), 1),
        })

    return {
        "scope": params.zone_code or "ALL_BENGALURU",
        "baseline_daily_tco2e": round(base_daily, 1),
        "simulated_daily_tco2e": round(sim_daily, 1),
        "daily_saved_tco2e": round(daily_saved, 1),
        "annual_co2e_saved_kt": round(annual_saved_kt, 1),
        "reduction_pct": round(reduction_pct, 1),
        "methane_avoided_tco2e_day": round(methane_avoided_t_day, 1),
        "landfill_diversion_pct": round(projected_diversion_pct, 1),
        "diesel_saved_liters_day": round(diesel_saved_l_day, 1),
        "economic_savings_inr_cr_year": round(economic_savings_inr_cr, 1),
        "trees_equivalent": trees_equivalent,
        "projected_net_zero_year": projected_net_zero_year,
        "sector_comparison": [
            {
                "sector": key,
                "label": label,
                "baseline_tco2e": round(base_sectors[key], 1),
                "simulated_tco2e": round(sim_sectors[key], 1),
                "delta_tco2e": round(sim_sectors[key] - base_sectors[key], 1),
            }
            for key, label in [
                ("transport", "Transport & Mobility"),
                ("power_buildings", "Power & Buildings"),
                ("waste_methane", "Waste Methane (CH₄)"),
                ("industry", "Industry & Freight"),
                ("open_burning", "Open Waste Burning"),
            ]
        ],
        "zone_impacts": sorted(zone_impacts, key=lambda x: x["reduction_pct"], reverse=True),
        "trajectory": trajectory,
        "data_source": "policy_digital_twin_model",
    }
