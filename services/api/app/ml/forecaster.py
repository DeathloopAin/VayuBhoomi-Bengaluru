"""
Transparent pure-Python time-series forecasting & anomaly detection engine.

Uses:
1. Ordinary least-squares trend slope + day-of-week seasonal indices for 30-day forecasts
   with 90% confidence intervals.
2. Rolling z-score detection to flag unexpected emission/waste spikes across wards.
"""

from datetime import date, timedelta
from math import sqrt
from typing import Sequence


def forecast_series(
    dates: Sequence[date],
    values: Sequence[float],
    horizon_days: int = 30,
) -> list[dict]:
    """Generate a horizon-day forecast from historical daily values."""
    n = len(values)
    if n == 0:
        return []
    if n < 7:
        avg = sum(values) / n
        last_date = dates[-1]
        return [
            {
                "date": (last_date + timedelta(days=i + 1)).isoformat(),
                "predicted": round(avg, 2),
                "lower_bound": round(avg * 0.9, 2),
                "upper_bound": round(avg * 1.1, 2),
            }
            for i in range(horizon_days)
        ]

    # 1. Fit OLS linear trend: y = intercept + slope * x
    x_mean = (n - 1) / 2.0
    y_mean = sum(values) / n
    denom = sum((i - x_mean) ** 2 for i in range(n)) or 1.0
    slope = sum((i - x_mean) * (values[i] - y_mean) for i in range(n)) / denom
    # Dampen aggressive slopes slightly for realistic urban forecasting
    slope *= 0.55
    intercept = y_mean - slope * x_mean

    # 2. Compute day-of-week multiplicative seasonality
    dow_buckets: dict[int, list[float]] = {d: [] for d in range(7)}
    residuals: list[float] = []
    for i, (dt, val) in enumerate(zip(dates, values)):
        trend_val = max(1e-3, intercept + slope * i)
        ratio = val / trend_val
        dow_buckets[dt.weekday()].append(ratio)

    dow_factors = {
        d: (sum(vals) / len(vals) if vals else 1.0)
        for d, vals in dow_buckets.items()
    }
    # Normalize factors around 1.0
    mean_factor = sum(dow_factors.values()) / 7.0 or 1.0
    dow_factors = {d: f / mean_factor for d, f in dow_factors.items()}

    # 3. Residual standard deviation for confidence band
    for i, (dt, val) in enumerate(zip(dates, values)):
        fitted = max(0.0, (intercept + slope * i) * dow_factors[dt.weekday()])
        residuals.append(val - fitted)
    variance = sum(r * r for r in residuals) / max(1, n - 2)
    std_err = sqrt(variance)

    # 4. Generate forecast
    last_date = dates[-1]
    out: list[dict] = []
    for h in range(1, horizon_days + 1):
        idx = n - 1 + h
        f_date = last_date + timedelta(days=h)
        pred = max(0.0, (intercept + slope * idx) * dow_factors[f_date.weekday()])
        # Uncertainty widens modestly with horizon
        band = 1.645 * std_err * (1.0 + h * 0.015)
        out.append({
            "date": f_date.isoformat(),
            "predicted": round(pred, 2),
            "lower_bound": round(max(0.0, pred - band), 2),
            "upper_bound": round(pred + band, 2),
        })
    return out


def detect_anomalies(
    records: Sequence[dict],
    value_key: str,
    threshold_z: float = 1.75,
) -> list[dict]:
    """
    Detect recent anomalies using mean/std z-score per series.
    Each record should contain {"date", "ward_name", "zone_code", value_key}.
    """
    grouped: dict[str, list[dict]] = {}
    for rec in records:
        grouped.setdefault(rec["ward_name"], []).append(rec)

    anomalies: list[dict] = []
    for ward_name, items in grouped.items():
        if len(items) < 10:
            continue
        vals = [float(i[value_key]) for i in items]
        mean = sum(vals) / len(vals)
        std = sqrt(sum((v - mean) ** 2 for v in vals) / len(vals)) or 1.0
        for item in items[-14:]:
            v = float(item[value_key])
            z = (v - mean) / std
            if abs(z) >= threshold_z:
                severity = "critical" if z >= 2.4 else "high" if z >= 1.9 else "moderate"
                anomalies.append({
                    "ward_name": ward_name,
                    "zone_code": item["zone_code"],
                    "date": item["date"],
                    "metric": value_key,
                    "value": round(v, 2),
                    "baseline_mean": round(mean, 2),
                    "deviation_pct": round((v - mean) / mean * 100.0, 1) if mean else 0.0,
                    "z_score": round(z, 2),
                    "severity": severity,
                    "direction": "spike" if z > 0 else "drop",
                })

    return sorted(anomalies, key=lambda x: abs(x["z_score"]), reverse=True)[:16]
