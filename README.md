# PolyglotBench

**Same words, higher price.** AI models read and charge by the token. PolyglotBench counts one document in 439 languages and shows what each language costs.

### [Open the live site](https://polyglot-bench.vercel.app)

[![A star with 451 rays, one for each translation. Longer rays need more tokens than English](docs/assets/home.jpg)](https://polyglot-bench.vercel.app)

[API documentation](https://polyglotbench-api.onrender.com/docs) · [Paper: The Script Tax](https://arxiv.org/abs/2602.11174)

## What it found

The same thirty articles of the Universal Declaration of Human Rights, counted by each tokenizer and compared with English:

| Language | GPT-4 | GPT-4o | mBERT | XLM-R |
|---|---:|---:|---:|---:|
| Spanish | 1.47× | 1.23× | 1.22× | 1.12× |
| Hindi | 5.48× | 1.59× | 1.69× | 1.24× |
| Tamil | 9.59× | 2.34× | 2.54× | 1.56× |
| Burmese | 15.70× | 4.20× | 3.84× | 2.17× |
| Amharic | 10.00× | 6.75× | can't read it | 2.08× |
| Dhivehi | 18.04× | 18.06× | can't read it | can't read it |

- On GPT-4o, 446 of the 450 other translations need more tokens than the English one. There are 451 translations of 439 languages, because 12 are written in two scripts.
- Newer tokenizers help a lot, but not everyone: Armenian fell from 10.7× to 1.5× between GPT-4 and GPT-4o. Dhivehi did not move.
- A low count can be a trap. mBERT replaces every Amharic word with "unknown", so it looks cheap while losing the text. The site marks these cases.

## Why it matters to a business

A support bot, search tool or tutor pays for every token it reads. With a million 400-word messages a month at $2.50 per million input tokens, Burmese costs about $43,000 a year more than English, and the same context window holds about a quarter as much. The cost page works this out for your own traffic.

| | |
|---|---|
| ![Where a tokenizer cuts English and Hindi](docs/assets/split.jpg) | ![What each language adds to the bill](docs/assets/cost.jpg) |
| ![GPT-4 compared with GPT-4o](docs/assets/progress.jpg) | ![Table of all languages](docs/assets/languages.jpg) |

## What you can do

- **Find your language** on the star and switch between four tokenizers
- **See where text splits**, piece by piece, and type your own. GPT tokenizers run in your browser, so nothing is sent
- **Price a workload** in any language
- **Search, sort and download** the numbers for all 439 languages
- **Compare models on your own text** in the live lab, with CSV and JSON export, a fairness ranking and a public list of saved results

The lab uses a free server that sleeps when nobody is using it, so its first answer can take about a minute. Everything else works at once.

![The live lab](docs/assets/lab.jpg)

## Research Motivation
Large language models are often expected to work equally well across different languages and writing systems. However, the way text is tokenized can vary significantly from one language to another.

Some languages require more tokens to represent the same information. This can increase cost, latency, and overall efficiency differences when using modern language models. These effects are often hidden from users and developers.

PolyglotBench was created to make these differences visible through an interactive observatory that allows users to compare tokenizer behavior across languages and models.

## Research Origin
PolyglotBench was built as a practical extension of the research paper *The Script Tax: Measuring Tokenization-Driven Efficiency and Latency Disparities in Multilingual Language Models*.

The paper studies how tokenization can create measurable efficiency and latency differences across writing systems. It shows that some scripts can experience higher token fragmentation, which can increase computational cost and reduce accessibility when using multilingual language models.

This project turns that research direction into a deployed interactive tool where researchers, students, and developers can test text, compare model tokenizers, and observe tokenization fairness metrics in practice.

### Research Links
- [arXiv Paper](https://arxiv.org/abs/2602.11174)
- [Google Scholar Citation](https://scholar.google.com/citations?view_op=view_citation&hl=en&user=sRBI_S4AAAAJ&citation_for_view=sRBI_S4AAAAJ:u-x6o8ySG0sC)

## Architecture Overview
```mermaid
flowchart LR
  A[Declaration in 439 languages] --> B[build_language_data.py] --> C[Data files] --> D[React site]
  E[Your text] --> F[GPT tokenizers in the browser] --> D
  E --> G[FastAPI lab] --> H[(SQLite or PostgreSQL)]
  G --> D
```

## Tech Stack
### Backend
- FastAPI
- Pydantic
- SQLAlchemy
- SQLite/PostgreSQL
- tiktoken
- Hugging Face Tokenizers and SentencePiece

### Frontend
- React
- TypeScript
- Vite
- Canvas for the star, plain HTML for the charts
- gpt-tokenizer, checked against tiktoken in every language

### DevOps
- Docker
- Docker Compose

## Metrics
- `token_count`: number of tokenizer-produced tokens for a given model.
- `fertility`: tokens per word (`token_count / word_count`).
- `token_multiplier`: token count relative to baseline model.
- `estimated_attention_cost_multiplier`: squared token multiplier (`token_multiplier^2`).
- `estimated_latency_multiplier`: current proxy equal to token multiplier.
- `fairness_score`: normalized 0-100 score where lower token inflation yields higher fairness.

### How to read the results
- The star, cost and language pages compare a language with English on the same tokenizer. Translations differ in length and style, so part of each gap comes from wording.
- Scores in the lab compare a tokenizer with the chosen baseline model, not one language with another. The baseline always scores 100.
- Latency and attention cost are estimates based on token counts. They are not measured.
- Words are split on spaces, so fertility is not meaningful for languages written without them, such as Chinese and Japanese.
- The leaderboard uses one sentence in each of 10 languages, so treat it as a demonstration rather than a full benchmark.

## Quickstart
You need Python 3.11 or newer, and Node.js 20 or newer. The first analysis downloads the tokenizer files.

### Backend
macOS or Linux:
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Windows PowerShell:
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Frontend
```bash
cd frontend
npm ci
npm run dev
```

Then open http://localhost:5173.

## Tests
```bash
cd backend
pip install -r requirements-dev.txt
pytest
```

```bash
cd frontend
npm test
npm run build
```

## Rebuild the language data
```bash
npm install --prefix /tmp/udhr udhr
pip install -r backend/requirements.txt protobuf
python research/build_language_data.py /tmp/udhr/node_modules/udhr frontend/public/data
```
The texts come from the [`udhr`](https://github.com/wooorm/udhr) package, which holds the Unicode Consortium's collection of translations.

## Docker Quickstart
```bash
docker compose up --build
```

## API Endpoints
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

## Example API Request
```bash
curl -X POST "http://localhost:8000/analyze" \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Artificial intelligence is changing how people build software.",
    "model_ids": ["gpt-4o-mini", "gpt-4o", "xlm-roberta-base"],
    "baseline_model_id": "gpt-4o-mini"
  }'
```

## Repository Structure
```text
polyglotbench/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── core/
│   │   ├── db/
│   │   ├── schemas/
│   │   ├── services/
│   │   └── tests/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── requirements-dev.txt
│   └── README.md
├── frontend/
│   ├── src/
│   ├── Dockerfile
│   └── nginx.conf
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API_EXAMPLES.md
│   ├── DATABASE.md
│   ├── DEMO_SCRIPT.md
│   ├── DEPLOYMENT.md
│   ├── METRICS.md
│   └── PROJECT_AUDIT.md
├── research/
├── docker-compose.yml
└── README.md
```

## Development Status
The MVP is complete and publicly deployed.

## Roadmap
- PDF reports
- Alembic migrations
- richer tokenizer registry
- admin-reviewed public leaderboard
- real latency benchmarking

## Research Attribution
This project is inspired by the Script Tax research direction on tokenization-driven disparities in multilingual language models.

## Additional Docs
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/API_EXAMPLES.md](docs/API_EXAMPLES.md)
- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [docs/DATABASE.md](docs/DATABASE.md)
- [docs/METRICS.md](docs/METRICS.md)
- [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md)
