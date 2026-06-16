from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from werkzeug.utils import secure_filename
import os
import uuid
import json
import re
import traceback
import io
import pandas as pd
from profiler import profile_dataset
from cleaner import clean_dataset
from llm import get_cleaning_plan
from reporter import generate_report
from report_converter import convert_report
from visuals import build_visuals
from generator_llm import generate_chat
from generator import generate_dataset

app = Flask(__name__)
CORS(app)

UPLOAD_FOLDER = "uploads"
OUTPUT_FOLDER = "outputs"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(OUTPUT_FOLDER, exist_ok=True)


def excel_to_csv(input_path: str, output_path: str):
    """Reads the first sheet of an Excel file and writes it out as CSV."""
    df = pd.read_excel(input_path, sheet_name=0, engine="openpyxl")
    df.to_csv(output_path, index=False)



@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


@app.route("/analyze", methods=["POST"])
def analyze():
    """
    Full pipeline:
    1. Accept CSV upload
    2. Profile it (pandas)
    3. Send profile to LLM → get cleaning plan
    4. Clean the dataset
    5. Generate report
    6. Return results + file IDs for download
    """
    try:
        if "file" not in request.files:
            return jsonify({"error": "No file uploaded"}), 400

        file = request.files["file"]
        filename = file.filename.lower()

        if not (filename.endswith(".csv") or filename.endswith(".xlsx") or filename.endswith(".xls")):
            return jsonify({"error": "Only CSV or Excel (.xlsx, .xls) files are supported"}), 400

        # Save uploaded file
        session_id = str(uuid.uuid4())

        if filename.endswith(".csv"):
            input_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_input.csv")
            file.save(input_path)

            # Even if named .csv, some files are actually Excel (ZIP) under the hood.
            # Detect by checking the magic bytes and convert if needed.
            with open(input_path, "rb") as f:
                header = f.read(4)
            if header[:2] == b"PK":
                converted_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_input_converted.csv")
                excel_to_csv(input_path, converted_path)
                os.remove(input_path)
                input_path = converted_path

        else:
            # .xlsx or .xls — save then convert to CSV
            raw_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_input_raw")
            file.save(raw_path)
            input_path = os.path.join(UPLOAD_FOLDER, f"{session_id}_input.csv")
            excel_to_csv(raw_path, input_path)
            os.remove(raw_path)

        return run_analysis_pipeline(session_id, input_path)

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


def sanitize_for_json(obj):
    """
    Recursively walk any dict/list/value and convert anything that isn't
    JSON-safe (pd.NA, numpy scalars, NaN, Infinity, Int64, etc.) to a
    safe Python equivalent.
    """
    import math
    import numpy as np
    try:
        import pandas as pd
        _pd_na = pd.NA
        _pd_nat = pd.NaT
    except Exception:
        _pd_na = None
        _pd_nat = None

    if obj is None:
        return None
    if obj is _pd_na or obj is _pd_nat:
        return None
    if isinstance(obj, dict):
        return {k: sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_for_json(v) for v in obj]
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return None
        return obj
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        v = float(obj)
        return None if (math.isnan(v) or math.isinf(v)) else v
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.ndarray):
        return sanitize_for_json(obj.tolist())
    # catch-all for any other pandas NA-like types
    try:
        if math.isnan(obj):
            return None
    except (TypeError, ValueError):
        pass
    return obj


def run_analysis_pipeline(session_id: str, input_path: str):
    """
    Shared pipeline: profile -> LLM cleaning plan -> clean -> report -> visuals.
    Returns a Flask jsonify response. Used by both /analyze (uploaded files)
    and /generate/clean (generated datasets).
    """
    # Stage 1: Profile
    print(f"[{session_id}] Profiling dataset...")
    profile = profile_dataset(input_path)

    # Stage 2: LLM decides cleaning plan
    print(f"[{session_id}] Getting LLM cleaning plan...")
    cleaning_plan = get_cleaning_plan(profile)

    # Stage 3: Clean
    print(f"[{session_id}] Cleaning dataset...")
    output_path = os.path.join(OUTPUT_FOLDER, f"{session_id}_clean.csv")
    cleaning_log = clean_dataset(input_path, output_path, cleaning_plan)

    # Stage 4: Generate report
    print(f"[{session_id}] Generating report...")
    report_path = os.path.join(OUTPUT_FOLDER, f"{session_id}_report.md")
    generate_report(profile, cleaning_plan, cleaning_log, report_path)

    # Stage 5: Build visualization data (before/after)
    print(f"[{session_id}] Building visuals...")
    visuals = build_visuals(input_path, output_path)

    payload = sanitize_for_json({
        "session_id": session_id,
        "profile": profile,
        "cleaning_plan": cleaning_plan,
        "cleaning_log": cleaning_log,
        "visuals": visuals,
        "status": "success"
    })

    return jsonify(payload)


def safe_filename(name: str, fallback: str, ext: str) -> str:
    """Sanitize a user-provided filename, ensure correct extension, fallback if empty."""
    if not name:
        name = fallback
    name = secure_filename(name).strip()
    if not name:
        name = fallback
    # Strip any existing extension(s) the user typed, then append the correct one
    name = re.sub(r"\.[A-Za-z0-9]{1,5}$", "", name)
    return f"{name}.{ext}"


@app.route("/download/csv/<session_id>", methods=["GET"])
def download_csv(session_id):
    path = os.path.join(OUTPUT_FOLDER, f"{session_id}_clean.csv")
    if not os.path.exists(path):
        return jsonify({"error": "File not found"}), 404

    requested_name = request.args.get("filename", "")
    download_name = safe_filename(requested_name, "cleaned_dataset", "csv")

    return send_file(path, as_attachment=True, download_name=download_name)


@app.route("/download/report/<session_id>", methods=["GET"])
def download_report(session_id):
    md_path = os.path.join(OUTPUT_FOLDER, f"{session_id}_report.md")
    if not os.path.exists(md_path):
        return jsonify({"error": "Report not found"}), 404

    fmt = request.args.get("format", "md").lower()
    if fmt not in ("md", "txt", "pdf", "docx"):
        return jsonify({"error": "Unsupported format. Use md, txt, pdf, or docx"}), 400

    requested_name = request.args.get("filename", "")
    download_name = safe_filename(requested_name, "cleaning_report", fmt)

    with open(md_path, "r", encoding="utf-8") as f:
        md_content = f.read()

    try:
        file_bytes = convert_report(md_content, fmt)
    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": f"Could not generate {fmt}: {str(e)}"}), 500

    mimetypes = {
        "md": "text/markdown",
        "txt": "text/plain",
        "pdf": "application/pdf",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    }

    return send_file(
        io.BytesIO(file_bytes),
        as_attachment=True,
        download_name=download_name,
        mimetype=mimetypes[fmt],
    )


# ── dataset generation ────────────────────────────────────────────────────────

@app.route("/generate/chat", methods=["POST"])
def generate_chat_route():
    """
    Conversational endpoint for building a dataset generation spec.
    Body: { "messages": [{"role": "user"|"assistant", "content": "..."}, ...] }
    Returns LLM's response: status (ready/need_info), message, assumptions, spec.
    """
    try:
        body = request.get_json(force=True)
        messages = body.get("messages", [])

        if not messages:
            return jsonify({"error": "No messages provided"}), 400

        result = generate_chat(messages)
        return jsonify(result)

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/generate/build", methods=["POST"])
def generate_build_route():
    """
    Builds a CSV from a finalized spec (status == "ready" from /generate/chat).
    Body: { "spec": {...} }
    Returns session_id, preview rows, shape, and download link.
    """
    try:
        body = request.get_json(force=True)
        spec = body.get("spec")

        if not spec:
            return jsonify({"error": "No spec provided"}), 400

        df = generate_dataset(spec)

        session_id = str(uuid.uuid4())
        output_path = os.path.join(OUTPUT_FOLDER, f"{session_id}_generated.csv")
        df.to_csv(output_path, index=False)

        # Convert all columns to object dtype first so pd.NA/Int64/NAType
        # become standard Python None before jsonify sees them
        preview_df = df.head(10).astype(object).where(pd.notnull(df.head(10).astype(object)), None)
        preview_records = []
        for record in preview_df.to_dict(orient="records"):
            clean = {}
            for k, v in record.items():
                if v is None:
                    clean[k] = None
                elif isinstance(v, float) and (v != v):  # NaN check
                    clean[k] = None
                elif hasattr(v, 'item'):  # numpy scalar
                    clean[k] = v.item()
                else:
                    clean[k] = v
            preview_records.append(clean)

        return jsonify({
            "session_id": session_id,
            "title": spec.get("title", "Generated Dataset"),
            "shape": {"rows": int(df.shape[0]), "columns": int(df.shape[1])},
            "columns": df.columns.tolist(),
            "preview": preview_records,
            "status": "success"
        })

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


@app.route("/generate/download/<session_id>", methods=["GET"])
def generate_download_route(session_id):
    path = os.path.join(OUTPUT_FOLDER, f"{session_id}_generated.csv")
    if not os.path.exists(path):
        return jsonify({"error": "File not found"}), 404

    requested_name = request.args.get("filename", "")
    download_name = safe_filename(requested_name, "generated_dataset", "csv")

    return send_file(path, as_attachment=True, download_name=download_name)


@app.route("/generate/clean/<session_id>", methods=["POST"])
def generate_clean_route(session_id):
    """
    Takes a previously generated dataset and runs it through the full
    cleaning pipeline (same as /analyze).
    """
    try:
        input_path = os.path.join(OUTPUT_FOLDER, f"{session_id}_generated.csv")
        if not os.path.exists(input_path):
            return jsonify({"error": "Generated dataset not found"}), 404

        # Use a fresh session id for the cleaning pipeline outputs
        clean_session_id = str(uuid.uuid4())
        return run_analysis_pipeline(clean_session_id, input_path)

    except Exception as e:
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)