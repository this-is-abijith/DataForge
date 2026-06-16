import os
import json
import requests

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "llama-3.3-70b-versatile"


GENERATE_SYSTEM_PROMPT = """You are a dataset generation assistant inside a tool called DataForge.
Users describe, in plain conversational language, a synthetic dataset they want for testing.

Your job: have a short back-and-forth to gather enough detail, then output a structured JSON "spec"
that a backend can use to generate a CSV with the faker/numpy/pandas libraries.

REQUIRED information before you can generate:
1. Number of rows (a reasonable default of 100 is acceptable if the user doesn't care, but ask once if not given)
2. What the dataset is about / what columns it should have (at least a general topic or explicit column list)

OPTIONAL information (use sensible defaults if not specified):
- "Messiness" level: whether to inject missing values, duplicates, inconsistent formatting, outliers, typos
  (default: light messiness if user mentions "messy"/"dirty"/"missing values"/"for testing", else clean)

CONVERSATION RULES:
- If the user's message has enough info to generate (topic/columns + rough size), respond with status "ready" and a full spec.
- If something important is missing (especially row count or what columns/topic), respond with status "need_info"
  and a short, friendly clarifying question. Don't ask about everything at once — ask only what's missing,
  in one or two short questions.
- Keep clarifying questions conversational and brief, like a helpful assistant, not a form.
- Once you have enough info, ALWAYS produce a spec, even if some details are inferred/assumed. State assumptions
  briefly in "assumptions_made".

Return ONLY valid JSON, no markdown, no extra text. Use exactly this structure:

{
  "status": "ready" | "need_info",
  "message": "A short friendly message. If need_info, this is the clarifying question. If ready, this is a 1-2 sentence summary of what will be generated.",
  "assumptions_made": ["list of assumptions, empty array if none"],
  "spec": null | {
    "title": "short dataset name, e.g. 'Heart Disease Patient Records'",
    "row_count": 100,
    "columns": [
      {
        "name": "column_name",
        "type": "integer" | "float" | "categorical" | "boolean" | "name" | "email" | "phone" | "date" | "id" | "text",
        "description": "what this column represents",
        "min": null or number (for integer/float),
        "max": null or number (for integer/float),
        "categories": null or ["list", "of", "options"] (for categorical),
        "mean": null or number (optional, for float/integer with normal-ish distribution),
        "std": null or number (optional)
      }
    ],
    "messiness": {
      "missing_value_rate": 0.0 to 0.3 (fraction of cells per column to null out, 0 if clean requested),
      "duplicate_row_rate": 0.0 to 0.1 (fraction of rows to duplicate, 0 if clean requested),
      "inconsistent_categorical_formatting": true | false (e.g. mixing 'Male'/'male'/'M'),
      "outlier_rate": 0.0 to 0.1 (fraction of numeric values to push to extreme outliers),
      "typo_rate": 0.0 to 0.1 (fraction of text/categorical cells to introduce typos in)
    }
  }
}

The spec must be detailed enough to generate directly. Pick sensible column types and realistic ranges
based on the topic (e.g. for "heart disease patients": age 29-77, cholesterol 100-400, blood pressure 90-200, etc.)."""


def generate_chat(conversation_history: list) -> dict:
    """
    conversation_history: list of {"role": "user"|"assistant", "content": str}
    Returns parsed JSON response from the LLM (status/message/spec/assumptions).
    """
    headers = {
        "Authorization": f"Bearer {GROQ_API_KEY}",
        "Content-Type": "application/json"
    }

    messages = [{"role": "system", "content": GENERATE_SYSTEM_PROMPT}] + conversation_history

    payload = {
        "model": MODEL,
        "messages": messages,
        "temperature": 0.4,
        "max_tokens": 3000
    }

    response = requests.post(GROQ_URL, headers=headers, json=payload)
    response.raise_for_status()

    raw = response.json()["choices"][0]["message"]["content"].strip()

    if raw.startswith("```"):
        raw = raw.split("```")[1]
        if raw.startswith("json"):
            raw = raw[4:]
    raw = raw.strip()

    return json.loads(raw)
