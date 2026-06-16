import pandas as pd
import numpy as np


def clean_dataset(input_path: str, output_path: str, cleaning_plan: dict) -> list:
    """
    Reads the CSV, applies every action from the cleaning plan, saves clean CSV.
    Returns a cleaning_log: list of dicts describing every change made.
    """
    df = pd.read_csv(input_path, encoding="utf-8", low_memory=False)
    log = []

    original_shape = df.shape

    # --- Global: Remove duplicates ---
    if cleaning_plan.get("global_actions", {}).get("remove_duplicates", False):
        before = len(df)
        df = df.drop_duplicates()
        removed = before - len(df)
        if removed > 0:
            log.append({
                "action": "remove_duplicates",
                "column": "ALL",
                "detail": f"Removed {removed} duplicate rows"
            })

    # --- Per-column actions ---
    columns_plan = cleaning_plan.get("columns", {})

    for col, plan in columns_plan.items():
        if col not in df.columns:
            continue

        actions = plan.get("actions", {})

        # Drop column entirely
        if actions.get("drop_column", False):
            reason = actions.get("drop_column_reason", "LLM decided column is not useful")
            df.drop(columns=[col], inplace=True)
            log.append({
                "action": "drop_column",
                "column": col,
                "detail": reason
            })
            continue

        # Fix fake nulls ("N/A", "null", "None", "-", etc.)
        if actions.get("fix_fake_nulls", False):
            fake_null_strings = ["null", "NULL", "None", "none", "N/A", "n/a", "NA", "na", "-", "", " "]
            before = df[col].isnull().sum()
            df[col] = df[col].replace(fake_null_strings, np.nan)
            after = df[col].isnull().sum()
            if after > before:
                log.append({
                    "action": "fix_fake_nulls",
                    "column": col,
                    "detail": f"Converted {after - before} fake null strings to NaN"
                })

        # Standardize values (e.g. "Male"/"male"/"M" → "Male")
        if actions.get("standardize_values", False):
            std_map = actions.get("standardize_map", {})
            if std_map:
                before_unique = df[col].nunique()
                df[col] = df[col].replace(std_map)
                after_unique = df[col].nunique()
                log.append({
                    "action": "standardize_values",
                    "column": col,
                    "detail": f"Standardized values using map. Unique values: {before_unique} → {after_unique}"
                })
            else:
                # Auto lowercase + strip for string columns
                if df[col].dtype == object:
                    df[col] = df[col].str.strip()
                    log.append({
                        "action": "strip_whitespace",
                        "column": col,
                        "detail": "Stripped leading/trailing whitespace"
                    })

        # Handle outliers (numeric only)
        if pd.api.types.is_numeric_dtype(df[col]):
            outlier_method = actions.get("outlier_method", "none")
            if outlier_method != "none" and actions.get("remove_outliers", False):
                q1 = df[col].quantile(0.25)
                q3 = df[col].quantile(0.75)
                iqr = q3 - q1
                lower = q1 - 1.5 * iqr
                upper = q3 + 1.5 * iqr
                outlier_mask = (df[col] < lower) | (df[col] > upper)
                outlier_count = outlier_mask.sum()

                if outlier_count > 0:
                    if outlier_method == "cap":
                        df[col] = df[col].clip(lower=lower, upper=upper)
                        log.append({
                            "action": "cap_outliers",
                            "column": col,
                            "detail": f"Capped {outlier_count} outliers to range [{round(lower,2)}, {round(upper,2)}]"
                        })
                    elif outlier_method == "drop_row":
                        df = df[~outlier_mask]
                        log.append({
                            "action": "drop_outlier_rows",
                            "column": col,
                            "detail": f"Dropped {outlier_count} rows with outlier values"
                        })

        # Impute nulls
        impute_method = actions.get("impute_nulls", "none")
        null_count = df[col].isnull().sum()

        if impute_method != "none" and null_count > 0:
            if impute_method == "mean" and pd.api.types.is_numeric_dtype(df[col]):
                fill_value = df[col].mean()
                df[col] = df[col].fillna(round(fill_value, 4))
                log.append({
                    "action": "impute_nulls_mean",
                    "column": col,
                    "detail": f"Filled {null_count} nulls with mean ({round(fill_value, 4)})"
                })

            elif impute_method == "median" and pd.api.types.is_numeric_dtype(df[col]):
                fill_value = df[col].median()
                df[col] = df[col].fillna(fill_value)
                log.append({
                    "action": "impute_nulls_median",
                    "column": col,
                    "detail": f"Filled {null_count} nulls with median ({fill_value})"
                })

            elif impute_method == "mode":
                mode_val = df[col].mode()
                if not mode_val.empty:
                    df[col] = df[col].fillna(mode_val[0])
                    log.append({
                        "action": "impute_nulls_mode",
                        "column": col,
                        "detail": f"Filled {null_count} nulls with mode ('{mode_val[0]}')"
                    })

            elif impute_method == "drop_row":
                before = len(df)
                df = df.dropna(subset=[col])
                dropped = before - len(df)
                log.append({
                    "action": "drop_null_rows",
                    "column": col,
                    "detail": f"Dropped {dropped} rows where '{col}' was null"
                })

    # Save clean CSV
    df.to_csv(output_path, index=False)

    log.append({
        "action": "summary",
        "column": "ALL",
        "detail": f"Original shape: {original_shape[0]} rows x {original_shape[1]} cols → Clean shape: {df.shape[0]} rows x {df.shape[1]} cols"
    })

    return log