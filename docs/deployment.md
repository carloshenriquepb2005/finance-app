# Deployment

Build `backend/Dockerfile`, inject runtime secrets in Render, Railway, Cloud Run, or equivalent, run `npm run db:migrate:deploy -w backend` as a release command, and expose port 3000 with `/health` as the health check. Use one scheduler instance until distributed locking is introduced.

For rollback, deploy the prior image. Database migrations must be backward-compatible (expand/migrate/contract); never run destructive DDL without a backup, data migration, compatibility window, and tested rollback. Monitor 5xx rate, latency, database connections, and subscription verification failures.
