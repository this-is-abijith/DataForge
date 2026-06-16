import pandas as pd
import numpy as np
import warnings


MAX_HIST_BINS = 12
MAX_CORR_COLUMNS = 10
MAX_DIST_COLUMNS = 6


def classify_column(series: pd.Series) -> str:
    """Classify a column as numeric, categorical, datetime, boolean, or text."""
    if pd.api.types.is_bool_dtype(series):
        return "boolean"
    if pd.api.types.is_numeric_dtype(series):
        return "numeric"
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime"

    # Treat object and string dtypes the same (pandas may use either)
    if series.dtype == object or pd.api.types.is_string_dtype(series):
        sample = series.dropna().head(20)
        if len(sample) > 0:
            try:
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    parsed = pd.to_datetime(sample, errors="coerce")
                if parsed.notna().mean() > 0.8:
                    return "datetime"
            except Exception:
                pass

        unique_ratio = series.nunique() / max(len(series), 1)
        if unique_ratio < 0.5 or series.nunique() <= 50:
            return "categorical"
        return "text"

    return "other"


def build_type_breakdown(df: pd.DataFrame) -> list:
    """Returns [{type: 'numeric', count: 12}, ...] for column type donut chart."""
    counts = {}
    for col in df.columns:
        ctype = classify_column(df[col])
        counts[ctype] = counts.get(ctype, 0) + 1
    return [{"type": t, "count": c} for t, c in sorted(counts.items(), key=lambda x: -x[1])]


def build_null_comparison(before_df: pd.DataFrame, after_df: pd.DataFrame) -> list:
    """
    Returns per-column null counts before vs after cleaning.
    Only includes columns that exist in 'before' (dropped columns will show after=0 or omitted).
    Limited to columns that actually had nulls, sorted descending.
    """
    result = []
    for col in before_df.columns:
        before_nulls = int(before_df[col].isnull().sum())
        if before_nulls == 0:
            continue
        after_nulls = int(after_df[col].isnull().sum()) if col in after_df.columns else 0
        result.append({
            "column": col,
            "before": before_nulls,
            "after": after_nulls,
        })

    result.sort(key=lambda x: -x["before"])
    return result


def build_distributions(before_df: pd.DataFrame, after_df: pd.DataFrame) -> list:
    """
    For top numeric columns (by having outliers/nulls fixed, or just first N),
    build histogram bin data for before vs after overlay.
    """
    numeric_cols = [c for c in before_df.columns if pd.api.types.is_numeric_dtype(before_df[c])]

    # Prioritize columns present in both and that changed
    candidates = []
    for col in numeric_cols:
        if col not in after_df.columns:
            continue
        before_series = before_df[col].dropna()
        after_series = after_df[col].dropna()
        if len(before_series) == 0:
            continue
        changed = not before_series.equals(after_series) if len(before_series) == len(after_series) else True
        candidates.append((col, changed))

    # Sort: changed columns first, then by name for stability
    candidates.sort(key=lambda x: (not x[1], x[0]))
    selected = [c for c, _ in candidates[:MAX_DIST_COLUMNS]]

    distributions = []
    for col in selected:
        before_series = before_df[col].dropna()
        after_series = after_df[col].dropna()

        combined = pd.concat([before_series, after_series])
        if combined.empty:
            continue

        min_val = float(combined.min())
        max_val = float(combined.max())
        if min_val == max_val:
            continue

        bins = np.linspace(min_val, max_val, MAX_HIST_BINS + 1)

        before_hist, _ = np.histogram(before_series, bins=bins)
        after_hist, _ = np.histogram(after_series, bins=bins)

        bin_labels = []
        for i in range(len(bins) - 1):
            lo, hi = bins[i], bins[i + 1]
            if max_val - min_val > 100:
                bin_labels.append(f"{int(lo)}–{int(hi)}")
            else:
                bin_labels.append(f"{lo:.1f}–{hi:.1f}")

        bins_data = [
            {"bin": bin_labels[i], "before": int(before_hist[i]), "after": int(after_hist[i])}
            for i in range(len(bin_labels))
        ]

        distributions.append({
            "column": col,
            "bins": bins_data,
        })

    return distributions


def build_correlation(after_df: pd.DataFrame) -> dict:
    """
    Correlation matrix for top numeric columns (after cleaning).
    Returns {columns: [...], matrix: [[...], ...]}
    """
    numeric_df = after_df.select_dtypes(include=[np.number])

    if numeric_df.shape[1] < 2:
        return {"columns": [], "matrix": []}

    # If too many numeric columns, pick those with highest variance (most informative)
    if numeric_df.shape[1] > MAX_CORR_COLUMNS:
        variances = numeric_df.var().sort_values(ascending=False)
        top_cols = variances.head(MAX_CORR_COLUMNS).index.tolist()
        numeric_df = numeric_df[top_cols]

    corr = numeric_df.corr().round(2)
    corr = corr.fillna(0)

    return {
        "columns": corr.columns.tolist(),
        "matrix": corr.values.tolist(),
    }


def build_shape_comparison(before_df: pd.DataFrame, after_df: pd.DataFrame) -> dict:
    """Simple before/after row & column counts."""
    return {
        "before": {"rows": int(before_df.shape[0]), "columns": int(before_df.shape[1])},
        "after": {"rows": int(after_df.shape[0]), "columns": int(after_df.shape[1])},
    }


def build_visuals(input_path: str, output_path: str) -> dict:
    """
    Main entry point: reads both before and after CSVs and builds
    all chart-ready data structures for the frontend.
    """
    before_df = pd.read_csv(input_path, encoding="utf-8", low_memory=False)
    after_df = pd.read_csv(output_path, encoding="utf-8", low_memory=False)

    return {
        "shape_comparison": build_shape_comparison(before_df, after_df),
        "type_breakdown": build_type_breakdown(before_df),
        "null_comparison": build_null_comparison(before_df, after_df),
        "distributions": build_distributions(before_df, after_df),
        "correlation": build_correlation(after_df),
    }
