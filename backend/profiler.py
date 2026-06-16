import pandas as pd
import numpy as np
import json


def profile_dataset(filepath: str) -> dict:
    """
    Reads a CSV and returns a full statistical + structural profile.
    This profile is what gets sent to the LLM for decision-making.
    """
    df = pd.read_csv(filepath, encoding="utf-8", low_memory=False)

    profile = {
        "shape": {"rows": int(df.shape[0]), "columns": int(df.shape[1])},
        "columns": {},
        "duplicate_rows": int(df.duplicated().sum()),
        "sample_rows": df.head(5).to_dict(orient="records"),
    }

    for col in df.columns:
        series = df[col]
        col_profile = {}

        # Basic type detection
        col_profile["dtype"] = str(series.dtype)
        col_profile["null_count"] = int(series.isnull().sum())
        col_profile["null_percent"] = round(series.isnull().mean() * 100, 2)
        col_profile["unique_count"] = int(series.nunique())
        col_profile["sample_values"] = series.dropna().head(10).tolist()

        # Detect common string representations of null
        if series.dtype == object:
            fake_nulls = series.isin(["null", "NULL", "None", "none", "N/A", "n/a", "NA", "na", "-", "", " "]).sum()
            col_profile["fake_null_count"] = int(fake_nulls)

            # Value frequency for low-cardinality columns
            if col_profile["unique_count"] <= 20:
                col_profile["value_counts"] = series.value_counts(dropna=False).head(20).to_dict()
                col_profile["value_counts"] = {str(k): int(v) for k, v in col_profile["value_counts"].items()}

        # Numeric stats
        if pd.api.types.is_numeric_dtype(series):
            clean = series.dropna()
            if len(clean) > 0:
                q1 = float(clean.quantile(0.25))
                q3 = float(clean.quantile(0.75))
                iqr = q3 - q1
                lower_fence = q1 - 1.5 * iqr
                upper_fence = q3 + 1.5 * iqr
                outlier_count = int(((clean < lower_fence) | (clean > upper_fence)).sum())

                col_profile["stats"] = {
                    "mean": round(float(clean.mean()), 4),
                    "median": round(float(clean.median()), 4),
                    "std": round(float(clean.std()), 4),
                    "min": float(clean.min()),
                    "max": float(clean.max()),
                    "q1": q1,
                    "q3": q3,
                    "iqr": iqr,
                    "outlier_count": outlier_count,
                    "outlier_lower_fence": round(lower_fence, 4),
                    "outlier_upper_fence": round(upper_fence, 4),
                }

        profile["columns"][col] = col_profile

    return profile
