# API

All domain routes use URI versioning (`/v1`) and bearer authentication unless noted. Swagger at `/api/docs` is the canonical interactive reference.

- `GET /health` — application/database readiness.
- `/v1/accounts` — list, create, read, update, and deactivate owned accounts.
- `/v1/categories` — shared/default plus owned custom categories.
- `/v1/transactions` — cursor pagination, search, filters, CRUD, and duplication.
- `/v1/transfers` — atomic create/delete of paired entries.
- `GET /v1/dashboard/summary` — balance, current month, categories, cash flow, bills, and budget alerts.
- `/v1/budgets` and `/v1/financial-goals` — planning and atomic goal contributions.
- `/v1/credit-cards` — cards, exact installment purchases, invoices, and atomic invoice payment.
- `/v1/recurring-transactions` — recurring rules and idempotent scheduled generation.
- `GET /v1/reports/monthly` and `/v1/exports/{csv,pdf}` — monthly analysis and Premium exports.
- `/v1/profile` — profile settings and strongly confirmed account deletion.
- `/v1/notifications` — preferences and encrypted device-token registration.
- `POST /v1/subscriptions/google-play/verify` — verify and acknowledge a Play purchase.
- `POST /v1/subscriptions/google-play/rtdn` — authenticated Pub/Sub push receiver.

Amounts are decimal strings. Dates use ISO 8601. Errors return `statusCode`, stable `code`, human `message`, `timestamp`, and `path`.
