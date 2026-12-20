def classify_ndvi_risk(ndvi: float, delta_3m: float) -> str:
    if ndvi > 0.44 and delta_3m > 0.03:
        return "Critical"
    if ndvi > 0.37:
        return "High"
    if ndvi > 0.29:
        return "Medium"
    return "Low"
