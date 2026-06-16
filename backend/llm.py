import os
import json
import requests

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "llama-3.3-70b-versatile"


def get_cleaning_plan(profile: dict) -> dict:
    """
    Sends the dataset profile to Groq LLM.
    Returns a structured JSON cleaning plan per column.
    """

    profile_summary = build_profile_summary(profile)

    system_prompt = """You are a senior data scientist. You will be given a profile of a CSV dataset.
Your job is to produce a precise, structured cleaning plan in JSON format.

Return ONLY valid JSON. No explanation, no markdown, no extra text.

The JSON must follow this exact structure:
{
  "dataset_summary": "One sentence describing what this dataset appears to be about",
  "columns": {
    "<column_name>": {
      "semantic_meaning": "What this column represents",
      "issues": ["list of detected issues"],
      "actions": {
        "fix_fake_nulls": true or false,
        "impute_nulls": "none" | "mean" | "median" | "mode" | "drop_row",
        "remove_outliers": true or false,
        "outlier_method": "none" | "cap" | "drop_row",
        "standardize_values": true or false,
        "standardize_map": {},
        "drop_column": true or false,
        "drop_column_reason": ""
      },
      "explanation": "Plain English explanation of what will be done and why"
    }
  },
  "global_actions": {
    "remove_duplicates": true or false
  }
}"""

    user_prompt = f"""Here is the dataset profile:

{profile_summary}

Produce the cleaning plan JSON now."""

    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }

    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ],
        "temperature": 0.2,
        "max_tokens": 4096
    }

    response = requests.post(GROQ_URL, headers=headers, json=payload)
    response.raise_for_status()

    raw = response.json()["choices"][0]["message"]["content"].strip()

    # Strip markdown fences if present
    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    cleaning_plan = json.loads(raw)
    return cleaning_plan


def build_profile_summary(profile: dict) -> str:
    """Converts profile dict into a readable text summary for the LLM."""
    lines = []
    lines.append(f"Dataset shape: {profile['shape']['rows']} rows x {profile['shape']['columns']} columns")
    lines.append(f"Duplicate rows: {profile['duplicate_rows']}")
    lines.append("")
    lines.append("Sample rows (first 3):")
    for row in profile["sample_rows"][:3]:
        lines.append(f"  {row}")
    lines.append("")
    lines.append("Column profiles:")

    for col, info in profile["columns"].items():
        lines.append(f"\n--- Column: {col} ---")
        lines.append(f"  dtype: {info['dtype']}")
        lines.append(f"  null_count: {info['null_count']} ({info['null_percent']}%)")
        lines.append(f"  unique_values: {info['unique_count']}")
        lines.append(f"  sample_values: {info['sample_values'][:5]}")

        if "fake_null_count" in info:
            lines.append(f"  fake_null_strings: {info['fake_null_count']}")

        if "value_counts" in info:
            lines.append(f"  value_counts: {info['value_counts']}")

        if "stats" in info:
            s = info["stats"]
            lines.append(f"  min={s['min']}, max={s['max']}, mean={s['mean']}, median={s['median']}")
            lines.append(f"  outliers (IQR method): {s['outlier_count']} values outside [{s['outlier_lower_fence']}, {s['outlier_upper_fence']}]")

    return "\n".join(lines)
