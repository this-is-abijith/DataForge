# DataForge

**Automated AI-powered dataset cleaning and synthetic data generation.**

Upload a messy CSV and DataForge automatically profiles every column, understands what the data represents, and cleans it — no manual EDA, no repetitive pandas scripts. It also generates realistic synthetic datasets from a plain English description via a conversational chat interface.

---

## Features

### Clean a dataset
- Upload any CSV or Excel file
- AI profiles every column (types, nulls, outliers, duplicates, inconsistent values)
- LLM (Llama 3.3 70B via Groq) understands the dataset semantically and produces a column-by-column cleaning plan
- Cleaning executes automatically: null imputation, outlier capping, value standardization, duplicate removal
- Full before/after visual dashboard: missing value chart, distribution histograms, correlation heatmap, column type breakdown
- Downloadable cleaning report in **PDF, Word (.docx), Markdown, or plain text**
- Rename and download the clean CSV

### Generate a dataset
- Describe what you want in plain English: *"create a dataset of 200 hospital patients with heart disease info, add some missing values and messy formatting"*
- Conversational chat interface — system asks follow-up questions if anything is unclear
- Generates realistic synthetic data with configurable messiness: fake nulls, outliers, inconsistent formatting, typos, duplicates
- Download the generated CSV, or send it straight through the cleaner in one click

---

## Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React, Framer Motion, Recharts, Lucide React |
| Backend | Flask, Flask-CORS |
| AI / LLM | Groq API (Llama 3.3 70B) |
| Data | pandas, numpy, scipy, faker |
| Report export | reportlab (PDF), python-docx (Word) |
| File support | openpyxl, xlrd (Excel ingestion) |

---

## Project Structure

```
DataForge/
├── backend/
│   ├── app.py              # Flask server + all routes
│   ├── profiler.py         # Dataset profiling (nulls, outliers, types)
│   ├── llm.py              # Groq API — cleaning plan generation
│   ├── cleaner.py          # Executes cleaning plan with pandas
│   ├── reporter.py         # Generates markdown cleaning report
│   ├── report_converter.py # Converts report to PDF/DOCX/TXT/MD
│   ├── visuals.py          # Before/after chart data for frontend
│   ├── generator_llm.py    # Groq API — conversational dataset spec building
│   ├── generator.py        # Builds synthetic CSV from spec (faker + numpy)
│   └── requirements.txt
└── frontend/
    └── src/
        ├── App.js          # Full React app (upload, generate, results, visuals)
        └── index.css       # Global styles + CSS variables
```

---

## Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- A free [Groq API key](https://console.groq.com)

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # Mac/Linux

pip install -r requirements.txt

# Create .env file
echo GROQ_API_KEY=your_key_here > .env

python app.py
# Running on http://localhost:5000
```

### Frontend

```bash
cd frontend
npm install
npm start
# Running on http://localhost:3000
```

---

## How It Works

```
CSV Upload
    └── profiler.py        → scans every column for issues
         └── llm.py        → LLM understands data semantically, returns JSON cleaning plan
              └── cleaner.py    → executes plan automatically
                   └── visuals.py    → builds before/after chart data
                        └── reporter.py   → generates plain-English report
```

For dataset generation:
```
User prompt (chat)
    └── generator_llm.py   → LLM builds spec (or asks clarifying questions)
         └── generator.py  → builds realistic synthetic CSV with faker/numpy
              └── (optional) full cleaning pipeline above
```

---

## Screenshots

![Visuals](screenshots/Screenshot.png)

---

## License

MIT
