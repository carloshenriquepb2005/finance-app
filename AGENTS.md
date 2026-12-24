# Finora contributor guide

## Product invariants

- Store money as PostgreSQL `numeric(19,4)` and use Prisma `Decimal`; never use floating-point arithmetic for persisted money.
- Derive ownership from the validated Supabase bearer token. Never accept `userId` as authority from clients.
- Every write of private data must be scoped by the owner's `userId`. Every read of private data must be scoped either by `userId` or by `readAccess()` in `backend/src/common/access/access.ts`, the single place that grants share recipients read access (view `family` = only resources shared inside the family; nobody, not even a family admin, reads personal records). Query filters such as `ownerId` may only narrow that scope.
- `resourceOwner()` in the same file is the single place that lets a member post on an account or card shared with them: the record is stored under the resource owner's `userId` and the poster in `createdById`.
- Multi-record financial operations must run in one database transaction.
- Never expose the Supabase service role, database URL, Google credentials, tokens, or financial descriptions in logs.
- Schema changes require versioned migrations. Do not use `prisma db push` for normal development or production.

## Workflow

Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` before handoff. Keep API routes under `/v1`; document new environment variables and update OpenAPI annotations. UI copy belongs in `mobile/src/i18n` and visual values belong in theme tokens.
