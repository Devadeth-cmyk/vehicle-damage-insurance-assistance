# AutoInsight

AutoInsight is a vehicle insurance claim management platform with customer, service center, and platform administrator portals. It combines claim workflows with vehicle damage assessment and retrieval over insurance policy documents.

The project is intended for local development, demonstration, and evaluation. AI assessment results and indicative repair estimates are decision support; they do not determine policy coverage, claim approval, or settlement.

> **Demo notice.** The hosted deployment is a public demo. Do not upload real personal documents, identity details, or photos that show number plates or people. Demo data may be deleted at any time. See [Security and privacy](#security-and-privacy).

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Demo deployment](#demo-deployment)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Policy knowledge base](#policy-knowledge-base)
- [Administrator setup](#administrator-setup)
- [API overview](#api-overview)
- [Evaluation](#evaluation)
- [Project layout](#project-layout)
- [Troubleshooting](#troubleshooting)
- [Security and privacy](#security-and-privacy)
- [Contributing](#contributing)
- [License and acknowledgements](#license-and-acknowledgements)

## Features

- Customer portal for vehicle registration, claim submission, evidence uploads, and claim tracking.
- Service center portal for assigned claims, technician reviews, repair estimates, and claim package generation.
- Platform administrator portal for service center management, staff invitations, and claim routing configuration.
- FastAPI backend with SQLAlchemy persistence and SQLite as the local default.
- YOLO-based vehicle damage and part assessment, with severity and repair estimate logic.
- Policy retrieval using ChromaDB and `all-MiniLM-L6-v2` embeddings, with optional Groq generated answers and source references.
- PDF and ZIP claim package generation.

## Architecture

The React frontend runs three Vite development servers. Each portal calls the same FastAPI service. The API stores application records in SQLite by default, invokes the vehicle assessment pipeline, and uses the policy RAG code to retrieve relevant passages from a local ChromaDB index.

```mermaid
flowchart LR
  Customer[Customer :5173] --> API[FastAPI :8000]
  ServiceCenter[Service center :5174] --> API
  Admin[Administrator :5175] --> API
  API --> DB[(SQLite)]
  API --> Vision[YOLO assessment]
  API --> Packages[PDF and ZIP packages]
  API --> RAG[Policy retrieval]
  PDFs[Authorized policy PDFs] --> Ingest[Extract, clean, chunk, embed]
  Ingest --> Index[(ChromaDB)]
  RAG --> Index
```

## Demo deployment

The customer, service center, and administrator portals are deployed on Vercel. The FastAPI backend is hosted on Render:

- [Customer portal](https://vehicle-damage-insurance-assistance.vercel.app/) (Vercel)
- [Service center portal](https://vehicle-damage-insurance-assistance-ashy.vercel.app/service-center) (Vercel)
- [Administrator portal](https://vehicle-damage-insurance-assistance-eight.vercel.app/admin/login) (Vercel)
- [API health check](https://vehicle-damage-insurance-assistance.onrender.com/health) (Render)

Notes for evaluators:

- The API runs on a free hosting tier. After a period of inactivity the first request can be slow while the service wakes up.
- Storage on the demo is temporary. Accounts, claims, and uploads may be reset without notice.
- Interactive API documentation (`/docs`, `/redoc`, `/openapi.json`) is disabled outside development mode. Run the project locally to browse it.
- Service center and administrator access requires the appropriate account credentials and role permissions.
- Do not upload real personal documents, identity details, or photos that show number plates or people to the public demo.
- If Groq is unavailable or no API key is configured, the assistant returns retrieved policy excerpts without a generated summary. A local policy corpus and vector index are required for policy retrieval.

## Requirements

- Git.
- Python 3.10 or newer. Use a Python version supported by the installed PyTorch and Ultralytics packages.
- Node.js 20.19+ or 22.12+ and npm, as required by the Vite version in the lockfile.
- Internet access to install dependencies and, when not cached, download the sentence-transformer model. Groq generated answers require API access and a valid key.
- Optional: authorized insurance policy PDFs, compatible YOLO model weights, and a Groq API key.

## Quick start

Commands are shown for Windows PowerShell, with macOS and Linux equivalents where they differ.

### 1. Get the source

```bash
git clone https://github.com/Devadeth-cmyk/vehicle-damage-insurance-assistance.git
cd vehicle-damage-insurance-assistance
```

### 2. Set up Python

Create one virtual environment at the repository root, then install both the backend and RAG requirements into it. The RAG requirements are separate because they add the LangChain integrations used by the current chat pipeline.

```powershell
# Windows PowerShell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r backend\requirements.txt
python -m pip install -r backend\rag_pipeline\requirements_langchain.txt
```

```bash
# macOS / Linux
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.txt
python -m pip install -r backend/rag_pipeline/requirements_langchain.txt
```

If PowerShell blocks activation, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` in that terminal, then activate the environment again. This changes the policy for that terminal only.

### 3. Set up the frontend

In a second terminal from the repository root:

```bash
cd frontend
npm ci
```

### 4. Configure local data and secrets

Copy the template and edit it. Never commit the resulting `.env` file.

```powershell
Copy-Item backend\.env.example backend\.env      # Windows PowerShell
```

```bash
cp backend/.env.example backend/.env             # macOS / Linux
```

Then set a long random `SECRET_KEY` in `backend/.env`. Generate one with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

Add `GROQ_API_KEY` if you want generated answers. The template sets `DEBUG=true` for local development only.

The policy assistant requires authorized policy PDFs under the repository-root `data/` directory and a built vector index. Local policy documents, model weights, databases, uploads, and generated indexes are not included in Git. If you are starting from a clean clone, create the local data and artifact directories before building the knowledge base:

```powershell
New-Item -ItemType Directory -Force data, backend\rag_pipeline\processed | Out-Null   # Windows PowerShell
```

```bash
mkdir -p data backend/rag_pipeline/processed                                          # macOS / Linux
```

Place the policy PDFs you are authorized to use in `data/`; then follow [Policy knowledge base](#policy-knowledge-base).

### 5. Start the backend and portals

Keep one terminal open for each server. Start the backend from the `backend` directory while the root `.venv` is active:

```bash
cd backend
python main.py
```

Start each portal from `frontend` in separate terminals:

```bash
npm run dev                    # customer portal
npm run dev:service-center     # service center portal
npm run dev:admin              # administrator portal
```

| Portal or service | URL |
| --- | --- |
| Customer | <http://localhost:5173> |
| Service center | <http://localhost:5174> |
| Platform administrator | <http://localhost:5175/admin/login> |
| Backend health | <http://127.0.0.1:8000/health> |
| API documentation (`DEBUG=true` only) | <http://127.0.0.1:8000/docs> |
| ReDoc (`DEBUG=true` only) | <http://127.0.0.1:8000/redoc> |

The backend creates missing SQLAlchemy tables at startup. Existing local databases may also receive additive compatibility changes. This behavior is for development; use a reviewed migration process for deployments.

## Configuration

The backend loads `backend/.env` when launched from the `backend` directory. A template with every variable is provided in [`backend/.env.example`](backend/.env.example). The RAG configuration also checks the repository-root `.env`, `backend/.env`, and `backend/rag_pipeline/scripts/.env`. Existing environment variables take precedence over values loaded from `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `APP_NAME` | `Vehicle Damage Insurance AI` | API application name |
| `APP_VERSION` | `1.0.0` | API version |
| `DEBUG` | `false` | Development mode. When `true`, interactive API docs are served and error detail is more verbose. Never enable on an internet-facing deployment |
| `DATABASE_URL` | `sqlite:///./vehicle_insurance.db` | SQLAlchemy database URL; relative SQLite paths are resolved from the backend working directory |
| `SECRET_KEY` | none (required) | JWT signing key. The API refuses to start with the placeholder value `CHANGE_THIS_SECRET_KEY` unless `DEBUG=true`. Use a long random value and keep it out of Git |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `60` | Access token lifetime |
| `UPLOAD_DIR` | `../uploads` | Evidence upload location relative to the backend working directory |
| `GENERATED_DIR` | `../generated` | Generated artifact location |
| `DAMAGE_MODEL_PATH` | `./models/damage/best.pt` | Damage model weights |
| `PARTS_MODEL_PATH` | `./models/parts/parts.pt` | Vehicle parts model weights |
| `SEVERITY_MODEL_PATH` | `./models/severity/best.pt` | Optional severity model weights |
| `DAMAGE_CONF` | `0.35` | Damage detection confidence threshold |
| `PARTS_CONF` | `0.35` | Parts detection confidence threshold |
| `SEVERITY_CONF` | `0.35` | Severity detection confidence threshold |
| `IMG_SIZE` | unset | Optional inference image size |
| `VEHICLE_SEGMENT_DEFAULT` | `economy` | Default indicative repair pricing segment: `economy`, `mid-range`, or `luxury` |
| `MAX_UPLOAD_SIZE_MB` | `20` | Maximum configured upload size |
| `CORS_ORIGINS` | Local development origins on ports 3000, 5173, 5174, and 5175 | Comma-separated browser origins allowed by the API. In deployment, list only your exact portal origins and never use `*` |
| `GROQ_API_KEY` | unset | Optional key for generated RAG answers; retrieval can return excerpts without it |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Primary Groq model |
| `GROQ_FALLBACK_MODEL` | `llama-3.1-8b-instant` | Fallback Groq model |
| `GROQ_API_URL` | Groq chat completions endpoint | Groq-compatible API endpoint |
| `GROQ_TIMEOUT` | `30` | LLM request timeout in seconds |
| `GROQ_MAX_RETRIES` | `2` | Retry count after the initial request |
| `LLM_TEMPERATURE` | `0.1` | Generation temperature |
| `LLM_MAX_TOKENS` | `600` | Maximum generated response tokens |
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence-transformer model used by the RAG index and query encoder |
| `RAG_TOP_K` | `5` | Maximum retrieved passages |
| `RAG_MIN_SIMILARITY` | `0.25` | Minimum accepted cosine similarity |
| `RAG_MAX_CHARS_PER_CHUNK` | `1800` | Maximum context characters per passage |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000/api/v1` | Frontend API base URL override |
| `VITE_PORTAL_MODE` | Inferred from the development port | Optional frontend mode: `customer`, `service_center`, or `admin` |

The administrator bootstrap script uses `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME` from the process environment. Its password must be 12–72 UTF-8 bytes. Set these only in a local terminal; do not commit them.

## Policy knowledge base

The main website calls the RAG pipeline in the FastAPI backend; the separate RAG API is optional. The pipeline reads PDF files from `data/`, extracts and cleans their text, chunks the documents, then builds a persistent ChromaDB collection.

From the `backend` directory, with the root `.venv` active, run the scripts in order:

```bash
python -m rag_pipeline.scripts.extract_text
python -m rag_pipeline.scripts.clean_text
python -m rag_pipeline.scripts.chunk_text
python -m rag_pipeline.scripts.build_vector_db
```

Generated text, cleaned text, chunk JSON, and the vector database are written to `backend/rag_pipeline/processed/` when the repository-root `processed/` directory does not exist. If a root `processed/` directory exists, the scripts use that location instead. Both locations are ignored by Git. The path resolver uses the same selected location for ingestion and chat retrieval.

The vector build replaces the existing `insurance_policies` Chroma collection. Keep source PDFs and any required backups before rebuilding. The first embedding model use may download `all-MiniLM-L6-v2`; later runs use the local cache.

To run the optional standalone RAG API from `backend/`:

```bash
python -m uvicorn rag_pipeline.scripts.app:app --reload --host 127.0.0.1 --port 8100
```

Its documentation is available at <http://127.0.0.1:8100/docs> when run locally. The standalone service provides health, company list, search, and chat endpoints. It is for local use only; do not expose it publicly.

## Administrator setup

From the `backend` directory with the root `.venv` active, provide administrator credentials for the current terminal session only, then run the bootstrap script. Reading the password interactively keeps it out of your shell history.

```powershell
# Windows PowerShell
$env:ADMIN_EMAIL = "admin@example.com"
$secure = Read-Host "Admin password (12+ characters)" -AsSecureString
$env:ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
python -m scripts.bootstrap_admin
Remove-Item Env:ADMIN_PASSWORD
```

```bash
# macOS / Linux
export ADMIN_EMAIL="admin@example.com"
read -rs -p "Admin password (12+ characters): " ADMIN_PASSWORD && export ADMIN_PASSWORD && echo
python -m scripts.bootstrap_admin
unset ADMIN_PASSWORD
```

Sign in at <http://localhost:5175/admin/login>. Register a service center and generate an invitation code for staff. The current center workflow infers supported vehicle makes from the center name; use a supported make in that name. Supported makes include Maruti Suzuki, Hyundai, Tata Motors, Mahindra, Toyota, and Kia.

## API overview

The API prefix is `/api/v1`; use the OpenAPI page at `/docs` (local, `DEBUG=true`) for current request and response schemas. Most endpoints require a bearer token and are restricted by account role, claim ownership, or service center assignment.

| Area | Example endpoints | Purpose |
| --- | --- | --- |
| Authentication | `POST /auth/register`, `POST /auth/login`, `POST /auth/token` | Register and authenticate accounts |
| Users and vehicles | `GET /users/me`, `GET /vehicles`, `POST /vehicles` | Profile and vehicle management |
| Claims | `GET /claims`, `POST /claims`, `GET /claims/{claim_id}` | Submit and track claims |
| Evidence and assessment | `POST /documents/claims/{claim_id}/evidence`, `POST /assessments/{claim_id}/run` | Upload evidence and run damage assessment |
| Claim packages | `GET /claims/{claim_id}/package/pdf`, `GET /claims/{claim_id}/package/zip` | Retrieve generated claim packages |
| Policy assistant | `GET /chatbot/health`, `POST /chatbot/chat` | Check the chatbot and ask policy questions |
| Service center | `/service-center/dashboard`, `/service-center/claims`, `/service-center/claims/{claim_id}` | Review and manage assigned claims |
| Center administration | `/service-centers` and `/service-centers/{center_id}/invite-code` | Manage centers and staff invitations |

Example: sign in, then call the authenticated chat endpoint. The login response format is described in the OpenAPI page; the token field is shown here as `access_token`.

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"you@example.com","password":"your-password"}' | python -c "import sys,json; print(json.load(sys.stdin)['access_token'])")

curl -s -X POST http://127.0.0.1:8000/api/v1/chatbot/chat \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"message":"What documents do I need to file a claim?"}'
```

Send a JSON body with `message`, and optionally `session_id` and `company` to constrain retrieval to a specific insurer.

## Evaluation

Backend tests, frontend lint, and frontend build commands are:

```bash
# From backend/ with the root .venv active
python -m pytest

# From frontend/
npm run lint
npm run build
```

After building the policy index, run the retrieval benchmark from `backend/`:

```bash
python -m rag_pipeline.scripts.evaluate_retrieval
python -m rag_pipeline.scripts.evaluate_retrieval --per-company
```

The retrieval benchmark uses ten hand-written questions and checks expected keyword hits in retrieved passages. A recorded run reached 10/10 pooled keyword hits across 1,043 chunks and 11 insurers.

### Traditional RAG vs. LangChain RAG

A recorded comparison on the same ten-question retrieval set found:

| Metric | Traditional RAG | LangChain RAG |
| --- | ---: | ---: |
| Retrieval keyword hits | 10/10 | 10/10 |
| Mean reciprocal rank (MRR) | 0.733 | 0.733 |
| Identical top-five results and order | — | 10/10 questions |
| Retrieval-only median latency | 46.2 ms | 15.9 ms |
| Retrieval-only p95 latency | 59.6 ms | 17.5 ms |
| Full-answer median latency | 15.33 s | 15.26 s |
| Answers with citations | 9/10 | 9/10 |
| Follow-up questions on-topic | 5/5 | 5/5 |

In the retrieval-only run, LangChain reduced median search latency by about 66% (approximately 2.9× faster) without changing the retrieved top-five ranking. Full-answer latency was nearly unchanged because both implementations used the same language model and generation dominates request time. These are recorded, small-sample timings rather than a statistically controlled load test. Keyword hits and citation presence do not establish answer correctness, policy coverage, or hallucination rate.

See [MODEL_EVALUATION.md](MODEL_EVALUATION.md) and [evaluation/](evaluation/) for model evaluation evidence and its limitations. The original labeled datasets are not included, so the recorded vision metrics cannot be reproduced from this repository alone.

## Project layout

```text
.
├── backend/
│   ├── app/                         # FastAPI routes, models, services, and assessment code
│   ├── rag_pipeline/scripts/        # Policy ingestion, retrieval, chat, and evaluation
│   ├── scripts/                     # Administrative utilities
│   ├── tests/                       # Backend tests
│   ├── .env.example                 # Configuration template (copy to .env)
│   └── requirements.txt             # Core backend dependencies
├── data/                            # Local policy PDFs; not committed
├── evaluation/                      # Evaluation metrics and visualizations
├── frontend/                        # React, TypeScript, and Vite portals
├── inference/                       # Reusable vehicle inference utilities
├── metadata/                        # Document metadata
├── notebooks/                       # Model training and inference experiments
├── uploads/                         # Local uploaded evidence; not committed
├── upgrades/                        # Development and production readiness notes
├── MODEL_EVALUATION.md              # Vision evaluation evidence and limitations
├── SECURITY.md                      # How to report a vulnerability
└── README.md
```

Local model weights live under `backend/models/`. Generated RAG artifacts live under `backend/rag_pipeline/processed/` or the repository-root `processed/` directory. These local inputs and outputs are excluded by `.gitignore`.

## Troubleshooting

### Frontend cannot reach the backend

Confirm that the API is running at <http://127.0.0.1:8000/health>. The frontend defaults to `http://127.0.0.1:8000/api/v1`; set `VITE_API_BASE_URL` if the API uses another address. Check `CORS_ORIGINS` if browser developer tools report a CORS error.

### The API refuses to start because of `SECRET_KEY`

The API will not start with the placeholder `SECRET_KEY` unless `DEBUG=true`. Set a long random value in `backend/.env` (see [Quick start](#4-configure-local-data-and-secrets)).

### `/docs` returns 404

Interactive API documentation is served only when `DEBUG=true`. Set it in your local `backend/.env`, restart the backend, and do not enable it on a deployed server.

### RAG imports fail or the chatbot says the knowledge base is unavailable

Activate the root `.venv` and install both `backend/requirements.txt` and `backend/rag_pipeline/requirements_langchain.txt`. Confirm that `data/` contains authorized PDFs and that the RAG artifact directory contains `chunks/all_chunks.json` and `vector_db/`. If the index has not been built, run all four ingestion commands in order.

### The assistant returns policy excerpts instead of a generated answer

This is the retrieval-only fallback. Check that a valid `GROQ_API_KEY` is configured in `backend/.env`, the model name is supported by the configured Groq account, the machine can reach the API, and the backend has been restarted. Retrieved excerpts remain available when Groq generation is unavailable.

### The embedding model cannot be loaded

The first use may need internet access to download `all-MiniLM-L6-v2`. If the machine is offline, install or cache the model before querying or building the index. Use the same embedding model for indexing and query-time retrieval.

### AI assessment reports missing model weights

Place compatible weights at the configured `DAMAGE_MODEL_PATH` and `PARTS_MODEL_PATH`; severity weights are optional and heuristic severity logic is available when absent. Model weights are not distributed in this repository, so you must supply your own YOLO weights to run the AI assessment.

### A local portal port is already in use

Vite uses strict ports `5173`, `5174`, and `5175`. Stop the process using the required port or configure a different development port and matching portal mode.

### A fresh clone has no policies, weights, database, or uploads

These are local inputs or generated artifacts and are not committed. Restore authorized policy PDFs and model weights from their approved source. The database, vector index, and generated artifacts can be initialized locally. Do not add private documents, credentials, user data, or large model files to a public repository.

## Security and privacy

To report a vulnerability, follow [SECURITY.md](SECURITY.md). Please do not open a public issue for security problems.

### Data handling

- Claim evidence can contain personal data, including number plates, faces, addresses, and policy details. Treat uploads as sensitive.
- When `GROQ_API_KEY` is set, chat messages and the retrieved policy passages are sent to the Groq API to generate an answer. Do not type personal details into the assistant. Without a key, nothing is sent to a third-party language model.
- The public demo is not suitable for real customer data. Before handling real data, define retention and deletion rules, access auditing, backups, and monitoring, and check the data protection law that applies to you.

### Before exposing the API to the internet

Required:

- [ ] Set a unique, random `SECRET_KEY` and keep `DEBUG=false`. The API refuses to start with the placeholder key outside debug mode, and does not serve `/docs`, `/redoc`, or `/openapi.json` unless `DEBUG=true`.
- [ ] Serve everything over HTTPS and set `CORS_ORIGINS` to your exact portal origins.
- [ ] Use a managed production database with backups and a reviewed migration process instead of local SQLite and automatic table changes.
- [ ] Store uploads on durable, access-controlled storage and validate file type, size, and file names on upload.
- [ ] Add rate limiting or lockout for login, registration, uploads, and the chat endpoint. This is not included in the project.
- [ ] Confirm that public registration cannot create service center or administrator accounts, and that staff accounts require an invitation code.
- [ ] Add security headers (content security policy, `X-Content-Type-Options`, frame protection) on the frontend hosts.
- [ ] Turn on dependency and secret scanning (for example Dependabot and a secret scanner), and run `pip-audit` and `npm audit` regularly.
- [ ] Keep the standalone RAG API (port 8100) private.

### Known limitations

- The application documents local development, not production deployment. No Docker Compose setup or supported cloud deployment manifest is provided.
- Policy assistant answers are informational summaries based on the local corpus and may be wrong or incomplete. Verify cited policy wording; the assistant does not determine coverage or claim settlement. Policy documents and user messages are treated as untrusted input, but prompt-injection defences have not been audited.
- Indicative repair ranges are not workshop quotations, insurer offers, or settlement values. Qualified technicians, surveyors, and insurers make those determinations.
- Hiding a portal link is not access control. The service center and administrator portals rely on authentication and role checks in the API.

## Contributing

Contributions are welcome. Create a focused branch from `main`, keep changes scoped, and document relevant setup or behavior changes. Before committing, check that no `.env` files, credentials, customer documents, uploads, databases, generated indexes, or model weights are staged. Run the relevant backend tests and/or frontend lint and build commands for your change.

## License and acknowledgements

The project's own code is licensed under the [MIT License](LICENSE).

Third-party components keep their own licences, and some have terms that affect how you can distribute or host this project:

- **Ultralytics YOLO** is released under AGPL-3.0, with a separate commercial licence available. Review its terms before offering a modified version of this project as a network service or distributing it.
- **Llama models** accessed through Groq are subject to the Meta Llama community licence, which includes attribution requirements.
- **`all-MiniLM-L6-v2`** and the other Python and JavaScript dependencies have their own licences; see their packages.

Check the current terms of each component before redistributing this project or hosting it commercially. Add appropriate attribution for datasets, pretrained weights, and policy documents before redistributing those materials or outputs. Third-party libraries are listed in `backend/requirements.txt`, `backend/rag_pipeline/requirements_langchain.txt`, and `frontend/package.json`.

Maintainer: Devadeth B ([@Devadeth-cmyk](https://github.com/Devadeth-cmyk)). Questions and bug reports: open a GitHub issue.
