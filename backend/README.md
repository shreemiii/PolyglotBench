# Backend Setup

## 1. Create a virtual environment

macOS or Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

Windows PowerShell:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

## 2. Install dependencies

```bash
pip install -r requirements.txt
```

## 3. Run the FastAPI server

```bash
uvicorn app.main:app --reload
```

Tokenizer files download the first time they are needed. To fetch them all in advance:

```bash
python -m app.services.tokenizer_service
```

## 4. Run tests

```bash
pip install -r requirements-dev.txt
pytest
```

## 5. Available endpoints

- `GET /`
- `GET /health`
- `GET /ready`
- `GET /models`
- `POST /analyze`
- `POST /compare`
- `POST /export`
- `GET /leaderboard`
- `POST /submissions/from-analysis`
- `GET /submissions`

## 6. Sample request for `/analyze`

```json
{
  "text": "Hello world. नमस्ते दुनिया. こんにちは世界。",
  "model_ids": ["gpt-4o-mini", "gpt-4o", "bert-base-multilingual-cased"],
  "baseline_model_id": "gpt-4o-mini"
}
```

## 7. Sample request for `/compare`

`/compare` analyzes multiple text samples in one request using the same model set and baseline.

```json
{
  "texts": [
    "Hello world.",
    "नमस्ते दुनिया।"
  ],
  "model_ids": ["gpt-4o-mini", "gpt-4o"],
  "baseline_model_id": "gpt-4o-mini"
}
```

## 8. Sample request for `/export` (JSON)

```json
{
  "text": "Hello world. नमस्ते दुनिया.",
  "model_ids": ["gpt-4o-mini", "gpt-4o"],
  "baseline_model_id": "gpt-4o-mini",
  "format": "json"
}
```

## 9. Sample request for `/export` (CSV)

```json
{
  "text": "Hello world. नमस्ते दुनिया.",
  "model_ids": ["gpt-4o-mini", "gpt-4o"],
  "baseline_model_id": "gpt-4o-mini",
  "format": "csv"
}
```

CSV export can be used by researchers for spreadsheet analysis workflows.

## Current Features

- Token count, fertility, token multiplier, fairness score, and estimated cost and latency
- Side-by-side comparison of several texts
- JSON and CSV export
- Fairness leaderboard, computed once and then cached. A model whose tokenizer fails is listed in `unavailable_models` and is not ranked.
- Saved analyses in SQLite or PostgreSQL

## Limits

- `MAX_TEXT_LENGTH`: longest accepted text, 20,000 characters by default
- `MAX_COMPARE_TEXTS`: most texts in one `/compare` request, 50 by default
