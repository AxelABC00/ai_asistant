from __future__ import annotations

from typing import Any


DEFAULT_MEASUREMENT_ERROR_PCT = 0.03


def _round4(value: float) -> float:
    return round(float(value), 4)


def _confidence_label(total_mm3: float, tumor_count: int) -> str:
    if total_mm3 <= 0:
        return "Low"
    if tumor_count <= 1:
        return "High"
    if tumor_count <= 5:
        return "Moderate"
    return "Moderate"


def _with_ci(value: float, error_pct: float) -> dict[str, float]:
    margin = value * error_pct
    return {
        "value": _round4(value),
        "lower": _round4(max(0.0, value - margin)),
        "upper": _round4(value + margin),
    }


def add_confidence_intervals(metrics: dict[str, Any], measurement_error_pct: float = DEFAULT_MEASUREMENT_ERROR_PCT) -> dict[str, Any]:
    enriched = dict(metrics)
    total_mm3 = float(enriched.get("total_tumor_volume_mm3", enriched.get("volume_mm3", 0.0)) or 0.0)
    tumor_count = int(
        enriched.get("segmented_component_count", enriched.get("tumor_count", 0)) or 0
    )
    label_volumes = enriched.get("label_volumes_mm3", {})
    label_volumes = label_volumes if isinstance(label_volumes, dict) else {}

    uncertainty = {
        "measurement_uncertainty_pct": round(measurement_error_pct * 100.0, 2),
        "confidence_label": _confidence_label(total_mm3, tumor_count),
        "total_tumor_volume_mm3": _with_ci(total_mm3, measurement_error_pct),
        "total_tumor_volume_cm3": _with_ci(total_mm3 / 1000.0, measurement_error_pct),
        "label_volumes_mm3": {
            str(name): _with_ci(float(value or 0.0), measurement_error_pct)
            for name, value in label_volumes.items()
        },
    }

    max_diameter_mm = float(enriched.get("max_diameter_mm", 0.0) or 0.0)
    if max_diameter_mm > 0:
        uncertainty["max_diameter_mm"] = _with_ci(max_diameter_mm, measurement_error_pct)

    enriched["uncertainty"] = uncertainty
    return enriched
