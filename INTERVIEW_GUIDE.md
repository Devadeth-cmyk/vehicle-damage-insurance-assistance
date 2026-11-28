# AutoInsight: Vehicle Damage Insurance Assistance

## Interview preparation guide

This guide explains the repository as implemented, with a narrative you can use in a technical interview. It is based on the code and the checked-in evaluation notes. Model weights, private policy PDFs, local databases, and user uploads are not included in source control, so a fresh checkout does not contain all runtime data.

## 1. Project in one minute

**AutoInsight** is a claim-management prototype for vehicle insurance. Customers maintain vehicle records, submit accident claims, upload evidence, and follow claim progress. A service-center user reviews assigned claims, sees computer-vision findings, records technician decisions and repair estimates, and creates a claim package. An administrator manages service centers and staff access. A policy assistant searches insurer documents and can draft an answer grounded in retrieved passages.

The system is a **modular monolith**: one FastAPI backend serves a React/TypeScript frontend, persists business records with SQLAlchemy, runs local YOLO inference for vehicle photos, and provides claim artifact generation and a retrieval-augmented generation (RAG) assistant. AI findings and indicative cost ranges are decision support; they do not determine policy coverage or settlement.

### Interview opening

> “I built AutoInsight, a vehicle insurance claim workflow prototype. It combines customer, repair-center, and administrator portals with a FastAPI backend. Customers register vehicles, submit claims and evidence; the backend analyzes vehicle photos with YOLO damage and part models, associates damage with parts, estimates a provisional repair range, and stores the results for technician review. It also generates a claim package and offers insurer-filtered policy search using embeddings and optional LLM generation. A key design choice was to keep AI outputs reviewable and separate from technician-entered data.”

## 2. Users and product workflow

| Role | Main responsibilities in the app |
| --- | --- |
| Customer (`user`) | Register/login, maintain vehicles, submit a claim, upload evidence, view status and assessment, use policy assistant. |
| Service-center staff (`service_center`) | Work on claims routed to their service center, inspect evidence and AI results, record review/status/repair estimate, generate claim artifacts. |
| Platform administrator (`admin`) | Manage service centers and staff/invitations, and oversee platform operations. |

The React application uses one codebase for all three portals. By default, Vite ports `5173`, `5174`, and `5175` select customer, service-center, and administrator experiences. `VITE_PORTAL_MODE` can override the port-based selection. The frontend uses client-side history routing and checks that the logged-in account role corresponds to the current portal. API authorization remains a backend responsibility.

### End-to-end claim lifecycle

1. A user registers or logs in. The backend hashes passwords and returns a bearer JWT.
2. The customer registers a vehicle and submits an accident claim. The claim service links it to the authenticated owner and vehicle and attempts to select an active center based on supported make and location.
3. The customer uploads evidence. Evidence metadata is stored in the relational database; files are stored on disk under the configured upload directory.
4. An authorized user runs the assessment. The service filters out non-image documents and duplicate files, then processes the remaining photos.
5. Findings, part detections, severity information, fusion results, and an indicative repair estimate are stored as JSON fields on an `Assessment` record. The claim status advances to assessment complete, or human review on a failure.
6. Service-center staff review findings, especially low-confidence, unmatched, ambiguous, or heuristic cases. Technician overrides and workshop estimates are preserved independently from AI suggestions.
7. Package generation uses the **persisted assessment** and current claim data. It builds JSON, a PDF report, a manifest, and a ZIP archive. It does not rerun computer vision during package creation.
8. The customer can track the claim and access the resulting documents through the portal.

## 3. Architecture and technology

```mermaid
flowchart LR
  C[Customer React portal] -->|HTTPS/JSON, bearer token| API[FastAPI /api/v1]
  S[Service-center React portal] --> API
  A[Admin React portal] --> API
  API --> ORM[SQLAlchemy services]
  ORM --> DB[(SQLite by default)]
  API --> AS[Assessment service]
  AS --> D[YOLO damage detector]
  AS --> P[YOLO part segmentation]
  AS --> V[Optional severity detector]
  D --> F[Fusion and review flags]
  P --> F
  F --> R[Indicative repair estimator]
  AS --> DB
  API --> PKG[Claim package service]
  PKG --> FILES[JSON / PDF / ZIP on disk]
  API --> RAG[Policy RAG pipeline]
  PDFs[Insurer policy PDFs] --> ING[Extract / clean / chunk / embed]
  ING --> VDB[(ChromaDB persistent index)]
  RAG --> VDB
  RAG --> LLM[Optional Groq chat completion]
```

| Layer | Main technology and responsibility |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Axios, Lucide. Role-specific portals and workflow pages share `frontend/src`. |
| API | FastAPI + Pydantic schemas. Routers group endpoints by authentication, users, vehicles, claims, assessments, documents, chatbot, and service-center operations. |
| Business logic | Service modules implement authentication, claims, documents, assessment, routing, package generation, and chatbot orchestration. |
| Persistence | SQLAlchemy ORM. SQLite is the configured local default. Assessment outputs use JSON columns; uploads and generated artifacts are filesystem files. |
| Vision | Ultralytics YOLO, PyTorch, OpenCV, NumPy, Pillow. Damage and vehicle-part weights are loaded at backend startup when available. |
| Policy assistant | PyMuPDF extraction, sentence-transformer embeddings, ChromaDB similarity search, optional Groq generation. |
| Artifacts | ReportLab PDF generation and standard-library ZIP creation. |

## 4. Repository map

- `backend/app/api/v1/endpoints/`: HTTP routes and dependency wiring.
- `backend/app/services/`: workflow and domain logic, including `assessment_service.py`, `claim_service.py`, `document_service.py`, and `chatbot_service.py`.
- `backend/app/db/models/`: SQLAlchemy entities and relationships.
- `backend/app/schemas/`: request/response validation models.
- `backend/app/ai/`: model loading, damage/part/severity inference, fusion, and cost estimation.
- `backend/app/claim_package/` and `backend/app/services/claim_package_servicev2.py`: claim report/package creation. The assessment snapshot is fed into this workflow.
- `backend/rag_pipeline/scripts/`: policy ingestion, chunking, vector index creation, search, chat, and retrieval evaluation.
- `backend/tests/`: pytest coverage for authentication, users, vehicles, claims, documents, assessments, and chatbot.
- `frontend/src/`: shared app shell, role portals, customer workflow pages, API client, and service-center/admin views.
- `inference/`: reusable/experimental inference utilities separate from the backend's production-facing `app/ai/` wrappers.
- `evaluation/` and `MODEL_EVALUATION.md`: recorded model and retrieval metrics plus chart-generation code.
- `upgrades/POTENTIAL_DEVELOPMENTS.md`: known risks and staged production-readiness ideas.

## 5. Backend request and data design

### API structure

The primary API prefix is `/api/v1`. The route tree is assembled in `backend/app/api/v1/router.py`; `backend/app/main.py` creates the FastAPI app, configures CORS and static mounts, includes the router, and exposes root and health endpoints. FastAPI dependencies provide a database session and the current authenticated user.

The API surface includes:

- `/auth`: registration, JSON login, and OAuth2 form login for Swagger.
- `/users`: current profile read/update.
- `/vehicles`: customer vehicle CRUD.
- `/claims`: claim creation/list/detail and package download routes.
- `/documents`: claim evidence upload and related document operations.
- `/assessments`: health, run/retrieve assessment, and package-generation operations.
- `/chatbot`: health and authenticated chat.
- `/service-center`: service-center dashboard and claim/review workflows.
- `/service-centers`: center lookup and administrator center/member/invitation management.

Swagger UI is exposed at `/docs` during development. Request and response models live in `backend/app/schemas/`.

### Core entities

| Entity | Purpose and notable relationships |
| --- | --- |
| `User` | Account, email, hashed password, role, profile fields, and optional service-center membership. |
| `Vehicle` | Customer-owned vehicle identity and registration/specification fields. One vehicle can have multiple claims. |
| `Claim` | Public claim identifier, owner, vehicle, optional service center, accident/policy details, lifecycle status, and evidence/assessment relationships. |
| `ClaimEvidence` | Stored filename/path/type and upload timestamp for each file attached to a claim. |
| `Assessment` | One-to-one with a claim; stores status/timestamps and JSON results for damage, parts, severity, fusion, and repair estimate. |
| `ServiceCenter` | Center details, supported vehicle makes, membership, active state, claim routing information, and invitation-code data. |
| `ChatMessage` | User/session-scoped user and assistant messages for policy assistant history. |

The database model is deliberately practical for a prototype: claim/assessment data is relational at the workflow level while evolving detector outputs are serialized in JSON columns. That makes it easier to persist varied model metadata, though querying individual findings analytically is less convenient than a normalized finding table.

### Claim statuses

`ClaimStatus` includes draft, submitted, under review, assessment in progress/completed, human review, package generated, ready for insurer, approved, rejected, and needs information. `AssessmentStatus` includes queued, processing, completed, and failed. These status types communicate workflow stages; a more mature implementation should validate every permitted state transition centrally and audit changes.

### Authentication and authorization

The API authenticates requests through a bearer token dependency. Passwords are stored as hashes, and `python-jose` is used for JWT handling. The frontend stores the access token in `localStorage` and attaches it to Axios requests. The UI's portal selection is not a security boundary: endpoints must enforce ownership, role, and service-center scope on the server.

For an interview, distinguish the current implementation from future hardening: local development defaults include a placeholder JWT secret and SQLite, and the repository roadmap calls for stronger production configuration, authorization tests, audit events, secure file access, and clearer tenant isolation. Do not describe the prototype as production-ready.

## 6. Computer-vision assessment in detail

The primary flow is implemented in `backend/app/services/assessment_service.py` and delegates to modules under `backend/app/ai/`.

### Startup and inference

At application startup, `preload_models()` attempts to load configured damage, part, and optional severity weights. Missing weights are reported in the health/model status instead of silently pretending the detector found no damage. Damage and part models are required to run a full assessment; severity weights are optional. Model objects are cached in memory. A shared re-entrant lock serializes YOLO inference because the loaded model objects are not treated as thread-safe.

The path resolver tries backend-root-relative, working-directory-relative, and parent-relative locations. Weight paths and confidence thresholds are configurable via backend settings. Defaults include `0.35` confidence for damage, parts, and severity; image size is left to the model library unless configured.

### Per-image processing

1. **Evidence selection:** only image extensions (`jpg`, `jpeg`, `png`, `webp`) are considered. Policy/registration/license and other document-like evidence, non-images, and duplicate paths are recorded as skipped so document scans do not become false damage input.
2. **Severity detection (optional):** if severity weights are loaded, candidate severity boxes are computed first.
3. **Damage detection:** the damage model returns class, confidence, and bounding box. Severity is resolved from an overlapping severity-model box where IoU is at least `0.30`; otherwise the code falls back to a rule map and may escalate one level when a damage box covers at least 30% of the image.
4. **Part segmentation:** the parts model returns class, confidence, bounding box, and pixel mask. Retina masks are requested to align masks to original image coordinates.
5. **Fusion:** each damage box is converted into a binary mask and scored against each part mask as intersection area divided by damage-box area. A score threshold of `0.20` is used; if that fails, the damage box centroid is checked against part masks. If no part matches, the finding is `unknown` and requires review.
6. **Review flags:** low damage/part confidence, ambiguous top part matches, centroid fallback, or no matched part can mark a finding for technician attention. Stable IDs use the photo name plus damage detection index.
7. **Deduplication for pricing:** detections across images are grouped by part and damage type to avoid charging several times for the same kind of repair simply because it appears in multiple photos. The most severe/high-confidence representative is retained, with linked finding IDs and source images.
8. **Indicative cost:** a rule-based INR table maps `(part, damage type, severity)` to a min/max range. Unknown combinations use a generic severity range. A segment multiplier is applied: economy `1.0`, mid-range `1.3`, luxury `2.0`. Lines flagged for review remain provisional.
9. **Persistence:** separate per-image damage, part, and severity outputs are stored alongside fused findings and repair output. The service records model version labels, short weight fingerprints, model availability, skipped files, and a summary of warnings. Existing technician overrides/review notes are preserved across reruns if their finding IDs still exist.

### Important AI limitations

- Detection quality varies by class. The recorded damage metrics are weaker for common subtle scratches, dents, and cracks than for glass/tire/lamp classes.
- Severity often comes from deterministic heuristics, not a trained severity classifier. The system marks its source.
- Repair prices are approximate lookup values, not insurer quotations, local shop commitments, or settlement values.
- A model can miss damage; zero findings is not evidence that a car is undamaged. The service explicitly warns that manual inspection is required.
- A technician is expected to review uncertain output. AI does not decide liability, coverage, or approval.

## 7. Policy assistant / RAG workflow

The chatbot endpoint requires an authenticated user and delegates to `chatbot_service.py`, which lazily imports the shared policy RAG pipeline. Lazy import lets the core API start even where optional retrieval dependencies or the local index are not ready; the endpoint returns a service-unavailable error if the knowledge base cannot answer.

### Offline document-ingestion path

1. Put authorized insurer policy PDFs in the repository-root `data/` folder.
2. `extract_text` reads PDF content and page information using PyMuPDF.
3. `clean_text` normalizes extracted text.
4. `chunk_text` splits documents into retrievable passages while retaining source/page metadata.
5. `build_vector_db` embeds chunks with the configured SentenceTransformer model (default `all-MiniLM-L6-v2`) and writes a persistent ChromaDB collection under `processed/`.

### Query-time path

The request contains a question, optional session ID, and optional insurer/company constraint. The pipeline embeds the question, retrieves the configured top-k relevant chunks, applies similarity filtering, and either asks Groq to produce a grounded response or returns retrieved text if generation is unavailable. The endpoint stores the user and assistant turns in the database and returns source labels with insurer, document, and page range.

The recorded retrieval benchmark is a small hand-authored keyword-hit check, not a measure of answer correctness, safe advice, hallucination rate, or comprehensive recall. Policy content is external to the repository and must be current and authorized. The assistant should be presented as informational policy search, not a coverage determination.

## 8. Claim package generation

The package service treats database assessment data as the canonical snapshot and does not invoke YOLO a second time. It associates persisted findings with evidence photos, applies explicit technician overrides, records a summary and consistency checks, merges the stored technician estimate with the AI-indicative estimate, inspects supporting documents, and creates:

- structured `claim_package.json`;
- a generated PDF report via ReportLab;
- a package manifest;
- a ZIP containing the report, JSON, evidence, and related documents.

That separation makes package creation repeatable from stored workflow state and avoids running expensive inference during report generation. The artifacts are local filesystem outputs in the current setup; production use would require private storage, download authorization, retention rules, and artifact versioning.

## 9. Frontend design

`frontend/src/App.tsx` is the application shell. It detects the portal, checks an existing session with `/users/me`, controls login/logout, synchronizes browser history with application routes, and loads customer vehicles/claims. The role-specific portal components are `UserLayout`, `ServiceCenterPortal`, and `AdminPortal`.

Customer pages cover dashboard, vehicle list/add/detail, claim wizard/list/detail, assessment results, package view, policy assistant, and profile. Service-center and admin components support their respective queue and management workflows. `frontend/src/api.ts` defines TypeScript data shapes, configures Axios, and attaches the bearer token. API URL currently defaults directly to `http://127.0.0.1:8000/api/v1`; the README documents `VITE_API_BASE_URL` as an intended override, so verify the implementation before claiming the variable currently changes the API client.

## 10. Setup and running locally

### Requirements

- Python 3.10+ compatible with the installed PyTorch/Ultralytics versions.
- Node.js version compatible with the Vite version in the lockfile (README recommends Node 20.19+ or 22.12+).
- Backend Python requirements and frontend npm dependencies.
- Optional model weight files at configured paths for computer vision.
- Optional policy PDFs plus a built ChromaDB index for the assistant.
- Optional Groq API key for generated RAG answers.

### Typical local startup

Backend, from `backend/`:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python main.py
```

Frontend, from `frontend/`:

```powershell
npm ci
npm run dev                 # customer, port 5173
npm run dev:service-center  # port 5174
npm run dev:admin           # port 5175
```

The API health check is `http://127.0.0.1:8000/health`; Swagger is `/docs`. Configure a strong `SECRET_KEY`, database URL, upload/generated paths, model paths, CORS origins, and RAG settings in backend environment files. Bootstrap an administrator using `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` with `python -m scripts.bootstrap_admin` from `backend/`.

To build the RAG index, run the extraction, cleaning, chunking, and vector database scripts in that order from `backend/` after supplying authorized source PDFs.

## 11. Evaluation evidence and how to discuss it

The checked-in report records YOLO26m-seg training/evaluation outputs from notebooks, trained on dual Tesla T4 GPUs, with Ultralytics 8.4.184 and PyTorch 2.11 as reported in the evaluation notes.

| Task | Split | Precision | Recall | mAP50 | mAP50–95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Damage boxes | Validation, 810 images / 1,744 instances | 0.831 | 0.726 | 0.789 | 0.614 |
| Damage boxes | Held-out test, 374 images / 785 instances | 0.792 | 0.723 | 0.763 | 0.594 |
| Damage masks | Validation | 0.838 | 0.730 | 0.783 | 0.599 |
| Damage masks | Held-out test | 0.797 | 0.722 | 0.760 | 0.574 |
| Vehicle-part boxes | Validation, 401 images / 2,041 instances | 0.843 | 0.847 | 0.881 | 0.772 |
| Vehicle-part masks | Validation | 0.863 | 0.855 | 0.904 | 0.767 |

Damage per-class results are uneven: glass shatter, tire flat, and broken lamp scored strongly, while scratch, dent, and crack were more difficult. Part segmentation was strong for several common panels/windows, but the tailgate/trunk/wheel categories had lower or less reliable scores and few examples. The test split figures are reported only for damage models in the checked-in notes.

The RAG benchmark indexed 1,043 chunks from 11 insurers and reported 10/10 keyword-hit questions. It is a narrow retrieval sanity check: it does not prove answer quality or safety. The original labeled vision datasets and weight files are not in this repository, so the reported vision metrics cannot be reproduced from a fresh checkout using only checked-in artifacts.

When explaining metrics, define them briefly:

- **Precision:** fraction of predicted detections that are correct.
- **Recall:** fraction of labeled objects the model found.
- **mAP50:** average precision at an intersection-over-union match threshold of 0.50.
- **mAP50–95:** averaged across stricter IoU thresholds from 0.50 to 0.95; it rewards more precise localization.

## 12. Tests and engineering quality

Backend tests live in `backend/tests/` and cover major API areas including auth, users, vehicles, claims, documents, assessments, and chatbot. The README gives `python -m pytest` as the backend command. Frontend scripts include `npm run lint` and `npm run build` (TypeScript project compilation plus Vite production build). The README documents those commands; this guide has not run them.

The project also records known improvement areas in `upgrades/POTENTIAL_DEVELOPMENTS.md`: stronger production secrets/configuration, private evidence storage and authorization, strict role/tenant isolation, validated claim transitions, upload validation, Alembic migrations, PostgreSQL, background jobs, observability, and broader AI/RAG evaluation. These are useful interview discussion points because they show awareness of prototype-to-production gaps.

## 13. Good design decisions to highlight

- **Separated roles and server-side business modules:** the workflow is easier to explain and extend than a single large endpoint.
- **Model loading at startup and cached instances:** avoids loading large weights on every request.
- **Inference locking:** avoids concurrent calls against shared YOLO objects.
- **Explicit model availability and failure states:** distinguishes a missing model from a valid “no detection” result.
- **Evidence filtering and per-photo error handling:** avoids feeding policy scans to detectors and prevents one corrupt image from aborting all otherwise valid photos.
- **Damage/part fusion:** enriches raw damage boxes with interpretable vehicle part labels and surfaces ambiguous matches for people.
- **Stable finding IDs and retained overrides:** supports technician review across an assessment rerun.
- **Deduplicated estimates and transparent fallbacks:** reduces double counting across angles and indicates when generic rates or default vehicle segments were used.
- **Package generation from persisted data:** preserves traceability and avoids a second inference pass.
- **RAG source metadata:** returns document/page information so users can inspect the source text.

## 14. Tradeoffs and limitations to acknowledge

- The backend performs inference inside the request workflow; large photos or GPU/CPU limits can make requests slow. A durable queue/worker design would improve responsiveness and retries.
- Local SQLite and filesystem uploads/packages are simple for development, but need managed database/object storage, migration discipline, backups, and private access controls for deployment.
- Startup calls `create_all` and applies additive SQLite compatibility alterations. Alembic is installed, but the documented production migration process is not implemented.
- The UI stores JWTs in browser `localStorage`; the roadmap identifies session/XSS risks and calls for a considered production session model.
- Model evaluation is not fully reproducible from this repository; class imbalance and lower performance on subtle damage need attention.
- Severity and repair pricing rely partly or wholly on heuristics, and model results need human review.
- RAG retrieval success is not answer accuracy. Index freshness, source approval, insurer scoping, unsupported questions, prompt injection, and answer evaluation need more rigorous controls.
- Avoid claiming that the package is automatically submitted to an insurer or that AI approves/declines claims; the code generates a local review artifact.

## 15. Likely interview questions and answer outlines

### “What problem does the project solve?”
It brings customer intake, evidence collection, service-center review, AI-assisted damage assessment, policy search, and claim documentation into one workflow, reducing manual handoffs in a prototype claims process.

### “Walk me through image assessment.”
The backend selects vehicle photos, runs optional severity detection then damage detection and part segmentation, matches each damage box to a part mask using overlap and centroid fallback, marks uncertain results for human review, consolidates repeated findings for estimation, calculates indicative cost ranges, and persists outputs plus metadata.

### “Why use both a damage model and a parts model?”
The damage detector answers what damage is visible and where. The parts segmenter identifies the vehicle component regions. Fusion combines those outputs so a dent can be attributed to a hood or door, which makes review and repair-estimate lines more actionable.

### “How do you address model uncertainty?”
Confidence thresholds filter detections. Fusion also flags low confidence, ambiguous part matches, fallback matching, and unmatched findings. Severity source is recorded as model or heuristic, and the UI/workflow leaves room for technician overrides. This is decision support, not an automated claim decision.

### “How is the repair estimate calculated?”
A rule table maps part, damage type, and severity to an INR minimum/maximum range. Unknown combinations fall back to generic severity rates; a vehicle-segment multiplier adjusts the range. These are explicitly indicative rates; workshop-entered estimates are separate and authoritative for the service workflow.

### “Explain the RAG assistant.”
Policy PDFs are extracted, cleaned, chunked with source/page metadata, embedded into a persistent Chroma index, then queried by embedding similarity. An optional Groq model drafts a response from retrieved context. The response includes source labels, and the system can return retrieved passages when generation is not available.

### “How do you secure the endpoints?”
The app uses bearer JWT authentication and FastAPI dependencies to identify the current user; service functions/endpoints apply role and claim ownership/assignment checks. In discussing limitations, be candid that the local prototype needs a complete authorization audit, tenant-isolation tests, private file-download enforcement, stronger production secrets, and audit trails.

### “What would you improve next?”
Prioritize authorization and private file access, safe production configuration, explicit state-transition validation, upload hardening, Alembic migrations and managed storage, background assessment jobs, and stronger representative evaluation for both vision and RAG. Then add observability and a package completeness/audit trail.

### “What was technically challenging?”
A strong example is aligning damage boxes with part segmentation masks. The pipeline requests masks mapped back to the original image dimensions, converts damage boxes to binary masks, and uses overlap scoring plus a centroid fallback. It also records when the fallback is used because that lowers confidence in the attribution.

## 16. A concise demo narrative

> “I’ll start as a customer and show how a vehicle is registered and a claim is submitted with photos and supporting documents. Then I’ll show the assessment output: damage class, confidence, associated part, severity source, review flags, and the provisional repair range. In the service-center portal, a technician can review uncertain findings and enter workshop data. Finally, I’ll generate the claim package from the stored assessment and show the policy assistant returning an answer with document/page sources. The AI outputs support the workflow; final inspection and insurance decisions remain with people.”

## 17. Source files worth opening during an interview

- Application lifecycle/configuration: `backend/app/main.py`, `backend/app/core/config.py`.
- API routing/auth: `backend/app/api/v1/router.py`, `backend/app/api/deps.py`, `backend/app/core/security.py`.
- Claim and assessment logic: `backend/app/services/claim_service.py`, `backend/app/services/assessment_service.py`.
- Vision pipeline: `backend/app/ai/damage_detector.py`, `parts_detector.py`, `fusion_service.py`, `severity_service.py`, `repair_estimator.py`, `model_loader.py`.
- Persistence: `backend/app/db/models/claim.py`, `assessment.py`, `user.py`, `vehicle.py`.
- Package generation: `backend/app/services/claim_package_servicev2.py`, `backend/app/claim_package/claim_pdf_v2.py`.
- RAG: `backend/app/services/chatbot_service.py`, `backend/rag_pipeline/scripts/`.
- Frontend shell/API: `frontend/src/App.tsx`, `frontend/src/api.ts`.
- Metrics and roadmap: `MODEL_EVALUATION.md`, `upgrades/POTENTIAL_DEVELOPMENTS.md`.

## 18. Final accuracy checklist for your own interview

- Say **prototype/modular monolith**, not production-scale distributed system.
- Say YOLO damage/part detection plus mask/box fusion; severity can be model-based or heuristic.
- Call repair costs **indicative ranges**, not verified repair quotes.
- Describe RAG as policy retrieval with optional LLM drafting and returned source metadata.
- Distinguish recorded notebook metrics from results reproducible with the current checkout.
- State that final damage verification, repair pricing, coverage, and settlement need qualified human/insurer review.
