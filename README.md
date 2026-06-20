# PaperCut — healthcare document to structured data demo

PaperCut is a local-only Next.js demo that converts scanned or handwritten healthcare documents into reviewed structured data. It supports English and French source content, typed clinical sections, confidence-aware human review, and FHIR R4, HL7 v2.5.1, CSV, PDF, and DOCX exports.

> Demo boundary: use synthetic data only. This project has no authentication, audit logging, encryption management, or compliance controls and must not be used for real PHI.

## Prerequisites

- Node.js 22 or newer
- PostgreSQL 17 locally, or Docker Desktop with Docker Compose
- Poppler (`pdftoppm`) for PDF page rendering
- An OpenAI API key with access to the configured vision-capable model

On macOS, Poppler is available with `brew install poppler`.

## Setup

```bash
cp .env.example .env
# Add OPENAI_API_KEY and your local PostgreSQL DATABASE_URL to .env
npm install
npm run db:migrate
npm run fixtures:generate
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The default `OPENAI_VISION_MODEL` is `gpt-5.5`; override it in `.env` when account availability or model policy requires another vision-capable structured-output model.

## Workflow

1. Upload a PDF, PNG, JPEG, or WebP document.
2. PDFs are rendered to 200-DPI PNG pages; images are orientation-normalized.
3. All pages are sent in one OpenAI Responses API call with strict structured output.
4. Review the original document beside every extracted field. Values below `0.75` confidence are highlighted amber.
5. Edit, add, or remove values, then approve the reviewed data.
6. Download FHIR JSON, HL7 v2.5.1, CSV, PDF, or DOCX.

Editing approved data returns the document to review and invalidates prior exports.

## Data and storage

- The default setup uses PostgreSQL on `localhost:5432` with database `papercut`.
- `docker-compose.yml` remains available as an alternative and exposes its database on host port `5433` to avoid conflicts with a system PostgreSQL installation.
- Raw files and rendered pages live under `storage/uploads`.
- Generated files live under `storage/exports`.
- Both storage directories are ignored by Git apart from `.gitkeep` placeholders.

Database commands:

```bash
npm run db:generate
npm run db:migrate
npm run db:studio
```

## Verification

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The tests cover confidence normalization, edit provenance, FHIR resource/reference integrity, HL7 segment round-tripping, CSV flattening, and generated PDF/DOCX signatures. Synthetic acceptance fixtures are in [`samples`](./samples).

FHIR validation uses the official HL7 FHIR R4 `fhir.schema.json` vendored under `src/test/schemas` from `https://hl7.org/fhir/R4/fhir.schema.json.zip`.

To inspect the review screen without making an OpenAI call, first upload a synthetic fixture, then seed that uploaded document with the built-in synthetic extraction:

```bash
npm run demo:seed-review -- <document-id>
```

## API

- `POST /api/documents` — upload and render a document
- `POST /api/documents/:id/extract` — run one multimodal extraction request
- `GET /api/documents/:id` — fetch document and latest extraction
- `GET /api/documents/:id/pages/:page` — serve a normalized source page
- `PUT /api/documents/:id/extraction` — save reviewed edits and invalidate approval
- `POST /api/documents/:id/approve` — generate the approved FHIR Bundle
- `POST /api/documents/:id/export?format=fhir|hl7|csv|pdf|docx` — generate and download an approved export

## Interoperability notes

FHIR output is an R4 collection Bundle containing Patient and Task plus Organization, MedicationStatement, AllergyIntolerance, and Condition resources when the reviewed document contains those sections. Unexpected fields are retained in Task notes.

HL7 uses `ADT^A04` for registration, `ADT^A02` for transfer, `REF^I12` for referral, and `ADT^A28` for other/update documents. Allergies map to AL1, conditions to DG1, and medications plus unmatched fields to OBX. This demo produces downloadable messages only; live HL7 transport is intentionally out of scope.
