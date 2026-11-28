# Prisma migration rollout

New databases use `npx prisma migrate deploy` to apply the versioned initial schema and all later migrations.

For a database that already has the schema represented by the initial baseline, first back up the database and compare it with `server/prisma/migrations/20261126000000_initial_baseline/migration.sql`. Do not run the baseline SQL against existing tables. Mark the baseline as applied, then apply additive migrations:

```sh
npx prisma migrate resolve --applied 20261126000000_initial_baseline
npx prisma migrate deploy
```

Before applying the payment hardening migration to an existing database, check for duplicate non-null Razorpay order IDs in `Payment.providerId`. Resolve any duplicates manually before adding the unique index. Never use `migrate reset` on a shared or production database.
