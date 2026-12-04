# Prisma migration rollout

## Fresh databases

New databases use `npx prisma migrate deploy` to apply the full versioned migration chain in order:

1. `20261126000000_initial_baseline` (30 core application tables)
2. `20261126010000_core_platform_expansion` (`User.passwordHash` and 28 additional platform tables)
3. `20261127000000_payment_credit_hardening`
4. `20261128000000_ai_usage_cost_tracking`
5. `20261128010000_placement_pipeline_stages`
6. `20261128020000_dsa_attempt_context`
7. `20261203000000_durable_ai_jobs`

## Existing unbaselined database (30-table state)

For an existing database that has the 30-table initial schema without a `_prisma_migrations` table, first back up the database and verify that its schema matches `server/prisma/migrations/20261126000000_initial_baseline/migration.sql` (including `Subscription.stripeCustomerId` and `Subscription.stripeSubscriptionId`, which are preserved as optional fields in `schema.prisma` to prevent accidental data loss).

Do **not** blindly mark later migrations as applied. Mark only the 30-table initial baseline as applied, then deploy the remaining additive migrations:

```sh
npx prisma migrate resolve --applied 20261126000000_initial_baseline
npx prisma migrate deploy
```

Before applying `20261127000000_payment_credit_hardening` to an existing database, check for duplicate non-null Razorpay order IDs in `Payment.providerId` and resolve any duplicates manually before adding the unique index. Never use `migrate reset` on a shared or production database.

## Phase 2 additions

- `20261128010000_placement_pipeline_stages` adds placement pipeline enum values (`ASSESSMENT`, `TECHNICAL`, and `HR`) additively; existing placement values and records remain valid.
- `20261128020000_dsa_attempt_context` adds optional DSA submission `topic` and `timeSpentSeconds` fields and a non-null `mistakes` array with an empty default, preserving all existing submissions.

## Phase 3 durable AI jobs

- `20261203000000_durable_ai_jobs` adds an additive `AIJob` table and idempotency index for durable video-analysis work. Apply it with `npx prisma migrate deploy` after backing up production databases.
- The API accepts `POST /api/video-analysis/jobs` and returns a job ID. Pass an `Idempotency-Key` to safely retry submissions. Poll `GET /api/video-analysis/jobs/:jobId` for `PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`, or `BLOCKED` and the final result; `GET /api/video-analysis/jobs` lists the signed-in user's paginated job history.
- Deploy `npm run worker:video-analysis` as a long-running process alongside the API. The API only enqueues work; without the worker, jobs remain pending. The worker uses database leases so multiple instances can run safely and retries provider failures up to three times.
- The legacy synchronous video-analysis endpoint remains available for clients that still use it.
