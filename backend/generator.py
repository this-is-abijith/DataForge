import random
import string
import numpy as np
import pandas as pd
from faker import Faker

fake = Faker()


# ── value generators per column type ────────────────────────────────────────

def gen_integer(spec, n):
    lo = spec.get("min")
    hi = spec.get("max")
    mean = spec.get("mean")
    std = spec.get("std")

    if mean is not None and std:
        values = np.random.normal(mean, std, n)
        if lo is not None:
            values = np.clip(values, lo, hi if hi is not None else None)
        return np.round(values).astype(int)

    if lo is None:
        lo = 0
    if hi is None:
        hi = lo + 100
    return np.random.randint(lo, hi + 1, n)


def gen_float(spec, n):
    lo = spec.get("min")
    hi = spec.get("max")
    mean = spec.get("mean")
    std = spec.get("std")

    if mean is not None and std:
        values = np.random.normal(mean, std, n)
        if lo is not None or hi is not None:
            values = np.clip(values, lo if lo is not None else -np.inf, hi if hi is not None else np.inf)
        return np.round(values, 2)

    if lo is None:
        lo = 0.0
    if hi is None:
        hi = lo + 100.0
    return np.round(np.random.uniform(lo, hi, n), 2)


def gen_categorical(spec, n):
    cats = spec.get("categories") or ["A", "B", "C"]
    return np.random.choice(cats, n)


def gen_boolean(spec, n):
    return np.random.choice([True, False], n)


def gen_name(spec, n):
    return [fake.name() for _ in range(n)]


def gen_email(spec, n):
    return [fake.email() for _ in range(n)]


def gen_phone(spec, n):
    return [fake.phone_number() for _ in range(n)]


def gen_date(spec, n):
    start = spec.get("min") or "2018-01-01"
    end = spec.get("max") or "2025-12-31"
    try:
        start_date = pd.to_datetime(start)
        end_date = pd.to_datetime(end)
    except Exception:
        start_date = pd.to_datetime("2018-01-01")
        end_date = pd.to_datetime("2025-12-31")

    delta_days = max((end_date - start_date).days, 1)
    dates = [start_date + pd.Timedelta(days=random.randint(0, delta_days)) for _ in range(n)]
    return [d.strftime("%Y-%m-%d") for d in dates]


def gen_id(spec, n):
    prefix = spec.get("categories", [None])
    prefix = prefix[0] if prefix else None
    if prefix:
        return [f"{prefix}{1000 + i}" for i in range(n)]
    return [f"ID{1000 + i}" for i in range(n)]


def gen_text(spec, n):
    return [fake.sentence(nb_words=6) for _ in range(n)]


GENERATORS = {
    "integer": gen_integer,
    "float": gen_float,
    "categorical": gen_categorical,
    "boolean": gen_boolean,
    "name": gen_name,
    "email": gen_email,
    "phone": gen_phone,
    "date": gen_date,
    "id": gen_id,
    "text": gen_text,
}


# ── messiness injectors ───────────────────────────────────────────────────────

FAKE_NULL_STRINGS = ["N/A", "n/a", "NA", "null", "-", "", " ", "none"]
TYPO_CHARS = string.ascii_lowercase


def inject_missing_values(df: pd.DataFrame, rate: float):
    """Randomly null out values, mixing real NaN with fake-null strings for messiness."""
    if rate <= 0:
        return df

    for col in df.columns:
        n = len(df)
        n_missing = int(n * rate * random.uniform(0.5, 1.5))
        n_missing = min(n_missing, n)
        if n_missing == 0:
            continue

        idx = np.random.choice(df.index, n_missing, replace=False)

        # mix of real NaN and fake-null strings for object columns
        if df[col].dtype == object:
            for i in idx:
                if random.random() < 0.5:
                    df.at[i, col] = np.nan
                else:
                    df.at[i, col] = random.choice(FAKE_NULL_STRINGS)
        else:
            df[col] = df[col].astype(object)
            for i in idx:
                df.at[i, col] = np.nan

    return df


def inject_duplicates(df: pd.DataFrame, rate: float):
    if rate <= 0:
        return df
    n_dupes = int(len(df) * rate)
    if n_dupes == 0:
        return df
    dupe_rows = df.sample(n=n_dupes, replace=True)
    df = pd.concat([df, dupe_rows], ignore_index=True)
    return df.sample(frac=1).reset_index(drop=True)  # shuffle so dupes aren't all at the end


def inject_inconsistent_formatting(df: pd.DataFrame, columns_spec: list):
    """For categorical columns, randomly vary case/whitespace on some values."""
    for col_spec in columns_spec:
        if col_spec["type"] != "categorical":
            continue
        col = col_spec["name"]
        if col not in df.columns:
            continue

        def vary(val):
            if pd.isna(val) or not isinstance(val, str):
                return val
            roll = random.random()
            if roll < 0.15:
                return val.upper()
            elif roll < 0.30:
                return val.lower()
            elif roll < 0.40:
                return f" {val} "  # stray whitespace
            elif roll < 0.45 and len(val) > 1:
                return val[0]  # abbreviation like "M" for "Male"
            return val

        df[col] = df[col].apply(vary)

    return df


def inject_outliers(df: pd.DataFrame, columns_spec: list, rate: float):
    if rate <= 0:
        return df

    for col_spec in columns_spec:
        if col_spec["type"] not in ("integer", "float"):
            continue
        col = col_spec["name"]
        if col not in df.columns:
            continue

        n = len(df)
        n_outliers = int(n * rate)
        if n_outliers == 0:
            continue

        idx = np.random.choice(df.index, n_outliers, replace=False)
        current_max = df[col].max()
        current_min = df[col].min()
        spread = max(abs(float(current_max)), abs(float(current_min)), 1)

        # Upcast to float so we can assign extreme/negative values without dtype errors
        df[col] = df[col].astype(float)

        for i in idx:
            if random.random() < 0.5:
                df.at[i, col] = float(current_max) + spread * random.uniform(2, 5)
            else:
                # sometimes negative/invalid values for things that shouldn't be negative
                df.at[i, col] = -abs(float(current_min)) - spread * random.uniform(1, 3)

        if col_spec["type"] == "integer":
            df[col] = df[col].round().astype("Int64")

    return df


def inject_typos(df: pd.DataFrame, columns_spec: list, rate: float):
    if rate <= 0:
        return df

    for col_spec in columns_spec:
        if col_spec["type"] not in ("categorical", "text", "name"):
            continue
        col = col_spec["name"]
        if col not in df.columns:
            continue

        n = len(df)
        n_typos = int(n * rate)
        if n_typos == 0:
            continue

        idx = np.random.choice(df.index, n_typos, replace=False)
        for i in idx:
            val = df.at[i, col]
            if not isinstance(val, str) or len(val) < 3:
                continue
            pos = random.randint(0, len(val) - 1)
            char = random.choice(TYPO_CHARS)
            df.at[i, col] = val[:pos] + char + val[pos + 1:]

    return df


# ── main entry ──────────────────────────────────────────────────────────────

def generate_dataset(spec: dict) -> pd.DataFrame:
    """
    Takes a spec dict (as produced by generator_llm.generate_chat) and returns
    a pandas DataFrame matching it, with optional messiness applied.
    """
    n = spec.get("row_count", 100)
    n = max(1, min(n, 50000))  # sanity bounds

    columns_spec = spec.get("columns", [])
    data = {}

    for col_spec in columns_spec:
        col_type = col_spec.get("type", "text")
        generator = GENERATORS.get(col_type, gen_text)
        data[col_spec["name"]] = generator(col_spec, n)

    df = pd.DataFrame(data)

    messiness = spec.get("messiness", {}) or {}

    # Apply messiness in a sensible order
    df = inject_inconsistent_formatting(df, columns_spec) if messiness.get("inconsistent_categorical_formatting") else df
    df = inject_outliers(df, columns_spec, messiness.get("outlier_rate", 0))
    df = inject_typos(df, columns_spec, messiness.get("typo_rate", 0))
    df = inject_missing_values(df, messiness.get("missing_value_rate", 0))
    df = inject_duplicates(df, messiness.get("duplicate_row_rate", 0))

    return df
