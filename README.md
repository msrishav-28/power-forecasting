# POWERGRID ER-I Intelligence Dashboard

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Neon](https://img.shields.io/badge/Neon-00E599?style=for-the-badge&logo=neon&logoColor=000000)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white)
![Qdrant](https://img.shields.io/badge/Qdrant-DC244C?style=for-the-badge&logo=qdrant&logoColor=white)
![XGBoost](https://img.shields.io/badge/XGBoost-EB4034?style=for-the-badge&logo=xgboost&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-F7931E?style=for-the-badge&logo=scikitlearn&logoColor=white)
![SafeTensors](https://img.shields.io/badge/SafeTensors-0F172A?style=for-the-badge&logo=huggingface&logoColor=FFD21E)
![Google Gemini](https://img.shields.io/badge/Google%20Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)

POWERGRID Eastern Region-I (ER-I) transmission asset health, grid load & outage forecasting, and vegetation corridor intelligence workspace deployed on a free cloud tier:

- **Live Dashboard:** [power-forecasting.vercel.app](https://power-forecasting.vercel.app) (`frontend/` React + Vite + Tailwind)
- **Live API:** [powergrid-eri-api-0m4x.onrender.com](https://powergrid-eri-api-0m4x.onrender.com) (`backend/` FastAPI service on Render)
- `data/`: synthetic datasets and ingestion-ready PDFs
- `models/`: trained local artifacts verified via SHA-256 manifest

See the [Operator guide](docs/USER-GUIDE.md) for dashboard workflows, [Developer guide](docs/DEVELOPER-GUIDE.md) for architecture and runbooks, and [Design system](docs/DESIGN-SYSTEM.md) for UI tokens.

## Stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Recharts, React-Leaflet
- Backend: FastAPI, SQLAlchemy, Alembic, Neon PostgreSQL (`aws-us-west-2`), Gemini 3.5 Flash, Qdrant Cloud (`free2` / strict mode)
- ML/runtime: scikit-learn, XGBoost, Prophet, LightGBM, SafeTensors, and NumPy for autoencoder inference
- Hosting: Vercel (frontend) + Render (`oregon` free web service) + Neon PostgreSQL + Qdrant Cloud

## Repo layout

```text
power-forecasting/
├── .gitattributes             # Binary preservation for models/** SHA-256 integrity
├── .gitignore
├── frontend/                  # Vite dashboard deployed on Vercel
│   ├── public/snapshots/      # Split JSON contracts consumed on boot
│   ├── src/
│   ├── index.html
│   ├── package.json
│   └── vercel.json
├── backend/                   # FastAPI service deployed on Render
│   ├── app/
│   ├── alembic/
│   ├── ingestion/
│   ├── models/                # Optional local override directory
│   ├── tests/
│   ├── .env.example
│   ├── alembic.ini
│   ├── pyproject.toml
│   ├── requirements.txt
│   └── requirements-train.txt
├── data/
│   ├── synthetic/
│   └── ingestion/
├── docs/
│   ├── DESIGN-SYSTEM.md
│   ├── DEVELOPER-GUIDE.md
│   └── USER-GUIDE.md
├── models/                    # Model artifacts and manifest.sha256
├── train_models.py
├── train_models_fast.py
├── render.yaml                # Render blueprint for the API service
└── utils/
    ├── __init__.py
    ├── export_dashboard_snapshot.py
    └── synthetic_generator.py
```

## How it works

```mermaid
flowchart LR
    files["Snapshot boot (frontend/public/snapshots/*.json)"] --> ui["Dashboard"]
    ui -->|"Live authenticated API"| api["FastAPI"]
    api --> registry["ModelRegistry (auto / core / full)"]
    api --> db["Neon PostgreSQL"]
    api --> ai["Gemini / Qdrant"]
```

### 1. Static snapshot boot

The dashboard always starts from split snapshot files:

- `frontend/public/snapshots/meta.json`
- `frontend/public/snapshots/assets.json`
- `frontend/public/snapshots/grid.json`
- `frontend/public/snapshots/corridors.json`

The exporter writes directly to this directory. Charts remain viewable while Render starts.

### 2. Live API layer

Use **Sign in** for live actions. At startup, `MODEL_PROFILE=auto` selects Core for 768 MB or less or unknown memory, and Full above 768 MB. FastAPI provides:

- RUL prediction
- anomaly scoring
- load forecasting
- outage cause prediction
- NDVI risk prediction
- DLL prediction and corridor NDVI forecasting (Full only)
- Gemini insight generation
- Qdrant-backed RAG chat

### 3. Database and cache

Neon PostgreSQL stores:

- `assets`
- `predictions`
- `llm_insights`
- `corridor_risks`
- `documents`

LLM responses are cached with TTL. Gemini is never called on dashboard page load.

## Local development

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Backend

Copy `backend/.env.example` to `backend/.env` and set `OPERATOR_PASSWORD` for local sign-in.

```bash
cd backend
pip install -r requirements.txt
alembic upgrade head
python -m app.services.database_seed
uvicorn app.main:app --reload --port 8000
```

### Refresh snapshots

From the repo root:

```bash
py utils/export_dashboard_snapshot.py
```

Or from `frontend/`:

```bash
npm run sync:data
```

## Environment variables

### Frontend

- `VITE_API_BASE_URL=http://localhost:8000`
- Optional map templates: `VITE_MAP_TILE_DARK_URL`, `VITE_MAP_TILE_LIGHT_URL`

### Backend

Use `backend/.env.example` as the template.

Key variables:

- `DATABASE_URL` (pooled), `DATABASE_URL_UNPOOLED` (direct)
- `AUTH_SECRET_KEY`, `OPERATOR_USERNAME`, `OPERATOR_PASSWORD_HASH`, `AUTH_TOKEN_TTL_HOURS`
- `MODEL_PROFILE=auto`, optional process variable `MODEL_MEMORY_LIMIT_MB`
- `GEMINI_DAILY_CALL_CAP=500`, `LLM_CACHE_TTL_HOURS=6`, `RAG_CORPUS_ENABLED=false`
- `FRONTEND_ORIGINS`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `GEMINI_EMBEDDING_MODEL`
- `QDRANT_URL`
- `QDRANT_API_KEY`
- `QDRANT_COLLECTION`
- `HUGGINGFACE_MODEL_REPO`, `HUGGINGFACE_MODEL_REVISION`

## Deployment

### Vercel

1. Import the repo (`msrishav-28/power-forecasting`)
2. Set Framework Preset to `Vite`, Root Directory to `frontend`, Build Command to `npm run build`, and Output Directory to `dist`
3. Add `VITE_API_BASE_URL` pointing to the Render backend (`https://powergrid-eri-api-0m4x.onrender.com`)
4. Deploy

Snapshots used by the dashboard live in `frontend/public/snapshots/` and are bundled at build time. If you regenerate the underlying data, run `py utils/export_dashboard_snapshot.py` and commit the refreshed snapshots before triggering a Vercel build.

### Render and Qdrant Cloud

The root `render.yaml` provisions the API service (`powergrid-eri-api-0m4x` in `oregon`). Supply Neon connection strings (`aws-us-west-2` to match Render `oregon`) and the other applicable `sync: false` values in Render. Note `.gitattributes` preserves `models/**` as binary so Linux checkouts match `models/manifest.sha256` byte-for-byte.

If you configure Qdrant Cloud Document Q&A later: ensure billing details are saved on Qdrant Cloud before creating the `free2` cluster, wire `QDRANT_URL`, `QDRANT_API_KEY`, and `GEMINI_API_KEY`, ingest `data/ingestion/*.pdf` via `backend/ingestion/ingest_documents.py` (which also creates Qdrant strict-mode payload indexes), and set `RAG_CORPUS_ENABLED=true`.

If you configure it manually:

1. Create a new Web Service
2. Set Root Directory to `backend`
3. Build command: `pip install -r requirements.txt`
4. Start command: `alembic upgrade head && python -m app.services.database_seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Set both Neon URLs, a unique `AUTH_SECRET_KEY` of at least 32 bytes, `OPERATOR_PASSWORD_HASH` and `ENVIRONMENT=production`
6. Set `FRONTEND_ORIGINS` to your Vercel URL (comma-separate to add custom domains)

### Production environment variables

| Variable | Where | Required? | Notes |
|---|---|---|---|
| `VITE_API_BASE_URL` | Vercel | Yes | Render service URL, e.g. `https://powergrid-eri-api.onrender.com`. Baked at build time — redeploy after changes. |
| `DATABASE_URL` | Render | Yes | Neon pooled runtime URL. |
| `DATABASE_URL_UNPOOLED` | Render | Yes | Direct Neon URL for Alembic. |
| `AUTH_SECRET_KEY` | Render | Auto | Generated by the blueprint for JWT signing. |
| `OPERATOR_PASSWORD_HASH` | Render | Yes | Operator sign-in for the blueprint user `operator`. |
| `MODEL_PROFILE` | Render | Auto | Defaults to `auto`. Override with `core` or `full`. |
| `FRONTEND_ORIGINS` | Render | Yes | Comma-separated list of Vercel/custom-domain origins. CORS will reject everything else. |
| `ENVIRONMENT` | Render | Auto | Set to `production` by the blueprint. |
| `PYTHON_VERSION` | Render | Auto | Pinned to `3.12.14` by the blueprint. |
| `GEMINI_API_KEY` | Render | Optional | Gemini insights, document ingestion and remote Q&A. |
| `QDRANT_URL`, `QDRANT_API_KEY` | Render | Optional | Vector ingestion and retrieval. Set `RAG_CORPUS_ENABLED=true` after indexing. |
| `HUGGINGFACE_MODEL_REPO` | Render | Optional | Fallback for missing local files. Pin `HUGGINGFACE_MODEL_REVISION` to a full commit SHA. |

## Public API

- `GET /health`
- `GET /api/capabilities`
- `POST /api/auth/login`

The following routes require an operator Bearer token.

- `GET /api/auth/me`
- `POST /api/predict/dll` (Full only)
- `GET /api/forecast/corridor-ndvi` (Full only)
- `POST /api/predict/rul`
- `POST /api/predict/anomaly`
- `GET /api/forecast/load`
- `POST /api/predict/outage-cause`
- `POST /api/predict/ndvi-risk`
- `POST /api/llm/insight`
- `POST /api/chat/rag`

## Ingestion

Place the complete set of approved public PDFs into `data/ingestion/`, then run:

```bash
py backend/ingestion/ingest_documents.py
```

That script chunks the documents, embeds them with Gemini, writes vectors to Qdrant, and mirrors chunks and metadata into PostgreSQL. It prunes entries for missing PDFs.

## Verification

From the repo root, with frontend dependencies installed, run the suites and build.

```bash
cd frontend
npm test
npm run lint
npm run build
cd ../backend
pip install -r requirements-train.txt
pytest tests -v
```
