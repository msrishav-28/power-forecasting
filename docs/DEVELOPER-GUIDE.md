# POWERGRID ER-I developer guide

React loads four JSON snapshots from `frontend/public/snapshots/`. Run `python utils/export_dashboard_snapshot.py` from the repository root to refresh them before a frontend build. FastAPI loads `ModelRegistry` once at startup. Public `GET /api/capabilities` reports the requested and active profiles, memory source, per-model availability and document flag.

## Model selection

```mermaid
flowchart TD
    env["MODEL_PROFILE"] -->|auto| detect["First available memory reading"]
    detect --> sources["MODEL_MEMORY_LIMIT_MB, Linux cgroup v2 or v1, /proc/meminfo, then Windows memory"]
    sources --> limit{"Detected memory in MB?"}
    limit -->|"<= 768 MB or unknown"| core["core (7 models)"]
    limit -->|"> 768 MB"| full["full (all 9 models)"]
    env -->|core| core
    env -->|full| full
    core --> paused["503 for DLL and corridor NDVI forecast"]
```

Set `MODEL_MEMORY_LIMIT_MB` in the process environment to a positive integer to reproduce a memory budget. Linux falls back to `MemAvailable` and Windows uses `GlobalMemoryStatusEx`. Explicit profiles override selection. Restart after changes. Counts include the combined load forecast and its two components. Core retains NDVI risk classification.

## Operator authentication and API

```mermaid
sequenceDiagram
    participant UI as Dashboard
    participant API as FastAPI
    participant DB as Neon PostgreSQL
    participant AI as Gemini
    UI->>API: POST /api/auth/login (username and password)
    API->>API: Rate limit and validate credentials
    API-->>UI: JWT access token
    UI->>API: GET /api/auth/me with Authorization Bearer JWT
    API-->>UI: Operator identity
    UI->>API: Protected request with Bearer JWT
    API->>API: Verify JWT and apply route rate limits
    alt Load forecast
        API->>DB: Check prediction cache (15 minutes)
        DB-->>API: Hit or miss
        opt Cache miss
            API->>API: Run ModelRegistry forecast
            API->>DB: Upsert prediction
        end
    else Insight
        API->>DB: Check insight cache
        opt Cache miss with Gemini configured
            API->>DB: Reserve one call under daily quota cap
            DB-->>API: Allowed or exhausted
            opt Allowed
                API->>AI: Generate insight
                AI-->>API: Response
            end
        end
    end
    API-->>UI: Result or fallback
```

Send `Authorization: Bearer <token>`. Tokens expire after 12 hours by default. Login allows 10 requests per minute, prediction routes 30 per minute and AI routes 5 per minute and 30 per hour. The default insight TTL is six hours. Remote document chat reserves two calls against `GEMINI_DAILY_CALL_CAP` (default 500) for embedding and generation. Quota exhaustion returns HTTP 429 for remote chat. Insights can fall back locally.

## Neon, Render, and Qdrant Cloud

1. Set `DATABASE_URL` to the pooled Neon URL for SQLAlchemy (colocated in `aws-us-west-2` with Render `oregon`). Export `DATABASE_URL_UNPOOLED` as the direct URL for the same database in the migration process. Alembic reads this override from the environment and otherwise falls back to the runtime URL or local SQLite.
2. Use the root `render.yaml` with working directory `backend` (`powergrid-eri-api-0m4x`). Supply explicit `FRONTEND_ORIGINS` and `OPERATOR_PASSWORD_HASH` in `pbkdf2_sha256$rounds$hexsalt$hexdigest` format. Render generates `AUTH_SECRET_KEY`. Keep credentials out of Vite variables.
3. On Free, the blueprint runs the following `startCommand`. A 512 MB cgroup limit selects Core automatically via `/sys/fs/cgroup/memory.max`.

```bash
alembic upgrade head && python -m app.services.database_seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

On Starter+, move `alembic upgrade head && python -m app.services.database_seed` to `preDeployCommand` and leave only Uvicorn in `startCommand`. Full still requires more than 768 MB in auto mode. Check `alembic current`, then query `/health` and `/api/capabilities` to verify the deployment.

## Retrain and verify

Run from the repository root in a training environment with the synthetic data available. Training replaces the model artifacts and regenerates `models/manifest.sha256`. Root `.gitattributes` marks `models/**` as `binary` so Git preserves exact bytes (including LF line endings in `outage_classifier.txt`) between Windows and Linux checkouts.

```bash
python -m pip install -r backend/requirements-train.txt
python train_models_fast.py
(cd models && sha256sum -c manifest.sha256)
```

Require every file to pass before publishing the artifacts and manifest together. Startup verifies the selected files before parsing them. Check `backend/models/` for overrides before debugging root `models/`. Missing local files can fall back to `HUGGINGFACE_MODEL_REPO` pinned by a 40-character commit SHA in `HUGGINGFACE_MODEL_REVISION`.

## Document ingestion and pruning

Migrate the target database first. Creating a Qdrant Cloud `free2` cluster requires payment details on the Qdrant Cloud account first. Once provisioned, set `GEMINI_API_KEY`, `QDRANT_URL`, `QDRANT_COLLECTION` and any required `QDRANT_API_KEY`. Put the complete approved PDF set directly in `data/ingestion/`, then run `python backend/ingestion/ingest_documents.py` from the root.

The script rejects an empty folder, creates strict-mode payload indexes (`source_path`, `title` as `keyword`; `page_number` as `integer`) in Qdrant if absent, and deletes Qdrant points and PostgreSQL rows for missing filenames before indexing. Review removals before running it. It embeds text chunks into 768-dimensional vectors and mirrors content and page metadata in PostgreSQL. Verify both stores, set `RAG_CORPUS_ENABLED=true` for the dashboard, restart and check a cited answer against a known page.

## CI checks

Run these steps from the root with Node.js 20+ and an isolated Python environment. Use a test database and keep production credentials out of the test environment.

```bash
cd backend
python -m pip install -r requirements-train.txt
pytest tests -v
cd ../frontend
npm ci
npm test
npm run lint
npm run build
```

`npm test` runs Vitest once. Require passing tests, lint and the TypeScript/Vite build before release.
