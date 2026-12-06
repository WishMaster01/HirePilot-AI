# HirePilot AI

HirePilot AI is an AI-assisted career intelligence application for candidates. It brings career profiles, resume analysis, job matching, interview practice, DSA coaching, project and LinkedIn analysis, mentoring, and placement tracking into one authenticated workspace. Scoring is a mixture of deterministic algorithms and provider-generated analysis; it is not a hiring decision or a guarantee of employment.

## Product workflows

The primary journey is to maintain a career profile, upload and analyze a resume, review explainable career and job-match signals, practice interviews or DSA, and track applications and progress. Community, notifications, productivity, and gamification are supporting areas. Some integrations require provider configuration and will be unavailable without it.

## Architecture

```mermaid
flowchart TD
  Browser[React 19 + Vite] -->|HTTP, cookie session| API[Express 5 API]
  API --> Auth[Firebase token verification / server JWT]
  API --> Modules[Feature modules and services]
  Modules --> Algorithms[Deterministic scoring]
  Modules --> AI[Validated AI service]
  AI --> Providers[Gemini or OpenRouter]
  Modules --> Prisma[Prisma]
  Prisma --> DB[(PostgreSQL)]
  CareerDNA[Career DNA + evidence] --> Intelligence[Career Intelligence]
  Intelligence --> Actions[Prioritized actions]
  Actions --> Modules
  Modules -->|saved outcomes and evidence| CareerDNA
  API --> Razorpay[Razorpay orders and webhooks]
  Worker[Video analysis worker] --> Modules
```

- **Frontend:** `client/src` contains React routes, feature pages, shared API clients, auth state, and UI. Client route guards improve navigation UX only; API authorization is authoritative.
- **Backend:** `server/src/modules` owns feature routes/controllers/validators; shared middleware handles auth, validation, rate limits, errors, uploads, and request observability.
- **Data:** PostgreSQL is accessed through Prisma. Versioned migrations are in `server/prisma/migrations`. Apply deployed migrations with `npm run prisma:deploy`; never use a database reset against real data.
- **Career DNA:** The existing `CareerProfile` remains the canonical identity record. `UserSkill` is the canonical skill record; evidence rows identify their source and whether they are user-provided, deterministic, AI-derived, or hybrid. Confidence is calculated from accumulated evidence. AI extraction alone does not set a proficiency level. Target roles and goals are profile-owned records.
- **Career Intelligence:** `/api/career/intelligence` derives readiness from available persisted dimensions with normalized weights (technical coverage 20%, resume 15%, projects 15%, DSA 15%, interview 15%, saved-job compatibility 5%, communication 5%, 30-day practice consistency 5%, and LinkedIn role alignment 5%). Missing dimensions are excluded; the score is withheld until two scored dimensions exist. Snapshots are deduplicated by source fingerprint. Role gaps use saved role/job requirements and accumulated non-AI evidence; a lone AI-extracted skill mention does not establish capability. Application patterns appear only for role groups with at least five tracked applications.
- **Cross-module actions and history:** Resume, project, interview, DSA, job, placement, LinkedIn, and roadmap data feed Career Intelligence. Job matching, LinkedIn analysis, roadmaps, and mentor context use the saved target role and relevant evidence. Roadmap steps have owner-checked completion; completion is recorded as user-reported learning activity, not demonstrated proficiency. Recalculation records deduplicated source events, readiness snapshots, prioritized actions, and evidence-triggered milestones. Completing a career action alone never changes readiness. Career APIs are scoped to the authenticated user: `/api/career/readiness`, `/api/career/skill-gaps`, `/api/career/actions`, `/api/career/progress`, `/api/career/timeline`, `/api/career/milestones`, and `/api/career/recalculate`.
- **AI:** feature services call the shared provider layer, extract and validate structured results, and record usage. Configure one provider key on the server.
- **Long work:** video analysis has a separate worker entry point (`npm run worker:video-analysis`); deploy and monitor it separately when that workflow is enabled.

## Repository layout

```text
client/                 React/Vite application
server/src/modules/     Backend feature modules
server/src/services/    AI, billing, credit, and provider services
server/src/shared/      Algorithms, response and request helpers
server/prisma/          Schema and migration history
server/tests/           Node test-runner tests
```

## Requirements and local setup

Use Node.js 20 or later, npm, and a PostgreSQL database compatible with the Prisma schema.

1. Copy `server/.env.example` to `server/.env` and fill in local values. Copy `client/.env.example` to `client/.env` for Firebase client configuration if using Google sign-in.
2. Install dependencies in both packages: `cd server; npm ci`, then `cd ../client; npm ci`.
3. Generate the Prisma client and apply local migrations: from `server`, run `npm run prisma:generate` and `npm run prisma:deploy` (or `npm run prisma:migrate` when intentionally creating a local migration).
4. Start the API with `npm run dev` from `server`, and the UI with `npm run dev` from `client`.

The API defaults to port 8000; set `PORT` as needed. Configure `ALLOWED_ORIGINS` and `FRONTEND_URL` to the actual frontend origin(s). Production origins must use HTTPS. Do not commit `.env` files or put server secrets in `VITE_` variables.

## Environment variables

Required server settings are `DATABASE_URL` and a unique `JWT_SECRET` of at least 16 characters. Production startup rejects example JWT secrets and non-HTTPS allowed origins. `NODE_ENV`, `PORT`, `JWT_EXPIRES_IN`, CORS origins, rate limits, and upload size limits have defaults; production deployments should explicitly set the correct origins and limits.

Optional integrations:

- Firebase server verification: `FIREBASE_WEB_API_KEY`; the browser also needs the public Firebase settings in `client/.env.example`.
- AI: `AI_PROVIDER` (`gemini` or `openrouter`) plus `GEMINI_API_KEY` or `OPENROUTER_API_KEY`; model names are configurable. These keys belong only in the server environment.
- Payments: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. The checkout plan and entitlement amounts are server-configured.
- Upload limits: `MAX_FILE_SIZE_MB` and `MAX_VIDEO_SIZE_MB`.

Firebase browser configuration and the Razorpay public key ID are identifiers intended for browser use; private API keys, JWT secrets, database credentials, Razorpay secrets, and AI provider keys are not. Review both example files before deployment.

## Authentication and security

Google identity tokens are verified by the backend, which issues an HTTP-only, SameSite cookie. Protected APIs load the active user from that session. Role checks and resource ownership must be performed on the server. Admin pages and frontend guards are not authorization controls. Mutating cookie-authenticated API requests validate browser origins against the server allowlist; CORS is also allowlisted. Errors include a request ID and production responses avoid internal exception details.

Uploads are size/type constrained and stored under generated names. Payment amounts and credits are derived from server plan configuration; verification checks Razorpay signatures and settlement is transactional/idempotent. Credit debits use a conditional database update inside a transaction and create a usage ledger record.

## Billing and AI behavior

Checkout accepts a plan identifier, not a client-authoritative price or credit grant. Configure Razorpay webhooks for payment reconciliation. AI responses may fail because provider credentials, availability, rate limits, or response formats vary; validated failures should be retried by the user rather than treated as successful output. Deterministic scores are algorithmic signals and should be interpreted with their evidence and limitations.

## API and operations

The API is mounted under `/api`; `GET /health` exposes a safe liveness response. API errors use a structured envelope with a stable code and request ID. API documentation is represented by feature route modules and validators in `server/src/modules`.

Deploy the frontend and API according to their respective hosting requirements. Configure SPA history fallback for the client, HTTPS and trusted origins for the API, PostgreSQL connectivity, all required server environment values, and the video worker if video analysis is used. Run Prisma migrations as a controlled release step. Do not expose database or provider credentials in build-time frontend variables.

## Quality checks

From `server`:

```sh
npm run lint
npm test
npm run build
npx prisma validate
```

From `client`:

```sh
npm run lint
npm run build
```

The automated server unit suite uses Node's built-in test runner and includes algorithm, security, AI validation, credit concurrency, payment idempotency, durable-job, and Career DNA checks. The live database integration/E2E journey requires a dedicated test database. A successful local build alone does not validate deployed provider credentials, webhook delivery, worker operation, or production database behavior.

The API integration/E2E suite is separate: configure `NODE_ENV=test` and a dedicated `TEST_DATABASE_URL` whose database name contains `test` or `e2e`, apply migrations to that database, then run `npm run test:integration` from `server`. The test refuses to use the ordinary `DATABASE_URL`. The repository does not include browser automation for visual journey testing.
