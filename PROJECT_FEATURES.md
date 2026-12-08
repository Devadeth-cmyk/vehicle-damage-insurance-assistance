# AutoInsight Project Features

AutoInsight is a vehicle insurance claim assistance platform with separate customer, service-center, and platform-administrator portals. It supports claim intake, vehicle damage assessment, technician review, repair estimation, policy-document Q&A, and digital claim package generation.

This guide describes functionality present in the current codebase. It is a project overview, not a promise of insurer approval, settlement, or production-grade service.

## Contents

- [Portal overview](#portal-overview)
- [Customer features](#customer-features)
- [Service-center features](#service-center-features)
- [Administrator features](#administrator-features)
- [AI damage assessment](#ai-damage-assessment)
- [Policy and claim assistant](#policy-and-claim-assistant)
- [Digital claim package](#digital-claim-package)
- [Platform and security](#platform-and-security)
- [Limitations](#limitations)
- [Local development](#local-development)

## Portal overview

The frontend is a React and TypeScript application with three Vite entry modes. All three use the FastAPI backend.

| Portal | Development command | Local URL | Main purpose |
| --- | --- | --- | --- |
| Customer | `npm run dev` | <http://localhost:5173> | Register vehicles, report accidents, follow claims, and ask policy questions |
| Service center | `npm run dev:service-center` | <http://localhost:5174> | Review assigned claims, inspect damage, verify AI findings, and prepare repair estimates and packages |
| Platform administrator | `npm run dev:admin` | <http://localhost:5175/admin/login> | Manage service centers and staff access |
| Backend API | `python main.py` from `backend/` | <http://127.0.0.1:8000> | Authentication, application data, assessment, RAG, and claim package services |

The customer and service-center portals include public welcome pages. Admin access starts at its sign-in page. See [README.md](README.md) for installation and configuration instructions.

## Customer features

- **Customer registration and sign-in:** Create an account, sign in, and choose whether the login session should be remembered in the browser. Public registration is for customer accounts.
- **Customer dashboard:** See registered vehicle and claim totals, recent claims, claim statuses, and shortcuts to common actions.
- **Vehicle management:** Add, view, edit, and remove registered vehicles. Vehicle records support registration number, make, model, year, VIN, engine number, type, variant, transmission, color, registration details, and fuel type.
- **Guided claim submission:** Select a registered vehicle, enter accident date, time, type, location, and description, add policy information, upload required policy/vehicle documents, review the submission, and submit it.
- **Claim tracking:** Browse claims, open claim details, review claim and assessment information, and access available claim-package downloads.
- **Assessment results:** View assessment findings associated with a claim and their current review state.
- **Policy assistant:** Ask questions about policy coverage, deductibles, exclusions, required documents, and accident-claim procedures. Answers can include policy source references.
- **Landing page and account navigation:** The public customer page presents product features, workflow steps, FAQs, and account links. Theme selection is available and stored per portal in the browser.

## Service-center features

- **Service-center landing and access:** View service-center workflow information and sign in or register with an authorized center and invitation code.
- **Operations dashboard and claims queue:** See service-center workload, browse assigned claims, and filter/search the queue.
- **Claim review:** Inspect customer, vehicle, policy, accident, and evidence details for a claim visible to the service center.
- **Photo intake:** Upload damage photos and, in supported browser contexts, capture photos using the device camera. Existing damage-photo evidence can be replaced.
- **AI assessment workflow:** Run or retrieve the damage assessment for an assigned claim and inspect detected damage, part associations, confidence values, severity, and annotated evidence.
- **Technician verification:** Review individual findings, accept or reject them, apply technician overrides, and record the reviewer and notes. The review step is intended to keep uncertain model results subject to human judgment.
- **Repair estimates:** Review and edit repair line items, quantities, and prices, then save the workshop estimate against the claim.
- **Claim status and technician assignment:** Update claim workflow status and assign a technician to an authorized claim.
- **Evidence and package generation:** Upload service-center evidence and generate a digital claim package for review and download.
- **Technician profile:** View the signed-in service-center user profile.

## Administrator features

- **Service-center directory:** Create centers with name, location, and address details; view and search the directory; and filter by active status.
- **Center status controls:** Activate or deactivate a service center.
- **Staff access management:** Generate or rotate an invitation code for a center and associate an existing staff account with that center. The code is shown at generation time and rotating it invalidates the previous code.
- **Manufacturer routing overview:** View the vehicle-make coverage used by service-center claim routing. The current implementation infers supported makes from the center name and the supported-make catalogue; it is not a live manufacturer integration.

## AI damage assessment

The backend assessment pipeline is designed to combine vehicle-damage detection, vehicle-part detection, optional learned severity detection, and repair-estimate logic.

- Detected damage is matched to a vehicle part using region overlap and a centroid fallback.
- Findings can include the damage type, matched part, severity, model confidence, and review flags. Unmatched or ambiguous findings can be marked for technician review.
- If severity model weights are unavailable, the project has heuristic severity logic based on damage type and damage-region size.
- Assessment views show marked-up evidence alongside claim findings to support technician review.
- A rule-based repair estimator supplies indicative INR cost ranges based on part, damage type, severity, and vehicle segment. A generic severity-based range is used when a specific rate is not present.

Compatible model weights are local inputs and are not included in the repository. Available models and fallback behavior depend on the weights and configuration supplied for the local or deployed backend.

## Policy and claim assistant

- Policy PDFs are processed into searchable chunks and indexed in ChromaDB using the configured sentence-transformer embedding model.
- The application chat endpoint retrieves relevant passages and can use the configured Groq model to compose a concise answer with source references. If generation is unavailable, retrieved text can be returned without a generated summary.
- The chat accepts a session identifier and insurer filter. Recent turns in a session are passed as context for follow-up questions.
- Simple conversational intents, assistant identity/capability questions, unsupported off-topic prompts, and live claim-status lookup requests are handled before policy retrieval where recognized. Live claim status is directed to the customer's **My Claims** page.
- Policy questions not covered by the available documents may receive an insufficient-information response. The assistant is informational and does not decide coverage or settle a claim.

The policy corpus and built vector index are local data artifacts and must be supplied and indexed separately. See [Policy knowledge base in README](README.md#policy-knowledge-base).

## Digital claim package

The service-center workflow can generate a PDF and ZIP package for a claim. Package contents may include:

- Claim, customer, vehicle, insurer, workshop, and accident details available in the application.
- AI findings and technician decisions, with open review items called out.
- Separate workshop-entered estimate and AI indicative estimate where applicable.
- Supporting-document checklist and evidence register.
- Original and annotated photographs, photo quality metadata, and SHA-256 file hashes.
- A package manifest and validation information included with the ZIP.

Document matching and photo quality checks are informational. They do not establish that a document is valid, that a photograph is authentic, or that a claim is eligible for payment.

## Platform and security

- **Frontend:** React, TypeScript, Vite, and a shared portal interface with responsive layouts and theme support.
- **Backend:** FastAPI REST API, SQLAlchemy data models, and SQLite as the local default database.
- **Authentication:** Bearer-token authentication, password hashing, and account roles for customers, service-center users, and administrators.
- **Access controls:** API operations check the user's role, claim ownership, and/or service-center assignment for protected data and workflows.
- **Data areas:** User profiles, vehicles, claims, uploaded evidence, assessments, technician review, repair estimates, service centers, and chatbot conversation turns.
- **API documentation:** OpenAPI/Swagger and ReDoc are available in local development when `DEBUG=true`.
- **Evaluation material:** Vision model evaluation notes are in [MODEL_EVALUATION.md](MODEL_EVALUATION.md); RAG retrieval evaluation and recorded architecture comparison are described in [README.md](README.md#evaluation).

## Limitations

- There is no direct insurer system integration, claim filing with an insurer, payment processing, or automated claim settlement.
- The assistant does not access a live insurer policy account or live claim status. It answers from the local policy corpus and the application's available context.
- AI findings can be incorrect or incomplete. Technician review is important, especially when findings are flagged as uncertain.
- AI repair ranges are indicative estimates, not workshop quotations, insurer offers, or settlement values. The workshop's saved estimate and the insurer/surveyor's decision are separate.
- Model weights, local policy documents, vector indexes, uploads, and databases are not included in source control by default.
- The sign-in screen's **Forgot password?** control provides on-page guidance; a password reset email/verification service is not implemented.
- The deployment and local setup are intended for project demonstration and evaluation. Do not use the public demo with real personal, identity, vehicle, or insurance data. Review the security and privacy guidance in [README.md](README.md#security-and-privacy) before deployment.

## Local development

From `frontend/`, start the needed portal with one of:

```bash
npm run dev
npm run dev:service-center
npm run dev:admin
```

Start the backend in a separate terminal from `backend/` with the project's virtual environment active:

```bash
python main.py
```

For full dependency installation, environment setup, policy indexing, and administrator bootstrap steps, use [README.md](README.md).
