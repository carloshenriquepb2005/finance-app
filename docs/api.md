# API

All domain routes use URI versioning (`/v1`) and bearer authentication unless noted. Swagger at `/api/docs` is the canonical interactive reference.

- `GET /health` — application/database readiness.
- `/v1/accounts` — list, create, read, update, and deactivate owned accounts.
- `/v1/categories` — shared/default plus owned custom categories.
- `/v1/transactions` — cursor pagination, search, filters, CRUD, and duplication. A transaction on an account shared with the caller belongs to the account owner and records the caller as author (`createdById`).
- `GET /v1/transactions/awaiting-confirmation?today=YYYY-MM-DD` — the caller's own "Vou pagar" entries (`PENDING`, `dueDate` on or before `today`) waiting for "paid" (`PATCH status=PAID`) or "cancel" (`PATCH status=CANCELLED`).
- `/v1/transfers` — atomic create/delete of paired entries.
- `GET /v1/dashboard/summary` — balance, current month, categories, cash flow, bills, and budget alerts.
- `/v1/budgets` and `/v1/financial-goals` — planning and atomic goal contributions.
- `/v1/credit-cards` — cards, exact installment purchases, invoices, and atomic invoice payment. `PATCH`/`DELETE /v1/credit-cards/purchases/:installmentId` edit or remove a purchase (blocked with 409 when any installment sits on a paid invoice); `DELETE /v1/credit-cards/invoices/:id/payment` reverses a payment.
- `POST /v1/transactions/batch` — up to 100 items (`EXPENSE`, `INCOME`, `CARD_PURCHASE`, `SAVING`) saved in **one database transaction**: all or nothing. A rejected item returns `Linha N: ...`.
- `GET /v1/monthly-sheet?month=YYYY-MM&scope=mine|family` — `family` shows only accounts and cards shared inside the family (never personal ones, not even to the admin). The whole month grouped by incomes, accounts, cards (with invoice totals) and savings, plus totals (`income`, `expense`, `saved`, `remaining`) as decimal strings.
- `/v1/statement-imports` — bank statement import (multipart `file` up to 5 MB, OFX, CSV or PDF, and `accountId`). `GET` lists imports in progress; `GET /:id` returns the lines; `POST /:id/lines/:lineId/confirm|skip|undo` handle one line at a time (each confirmation is saved at once); `DELETE /:id` discards what is still pending. `POST /:id/confirm-batch` approves up to 200 reviewed lines (`{ items: [{ lineId, action, ... }] }`) in **one database transaction**; a rejected item returns `Linha N: ...`. On upload, lines without a category from the rules get an AI suggestion when `GROQ_API_KEY` is set.
- `/v1/recurring-transactions` — recurring rules and idempotent scheduled generation.
- `GET /v1/reports/monthly` and `/v1/exports/{csv,pdf}` — monthly analysis and Premium exports.
- `/v1/profile` — profile settings and strongly confirmed account deletion.
- `/v1/notifications` — preferences and encrypted device-token registration.
- `POST /v1/subscriptions/google-play/verify` — verify and acknowledge a Play purchase.
- `POST /v1/subscriptions/google-play/rtdn` — authenticated Pub/Sub push receiver.

Amounts are decimal strings. Dates use ISO 8601. Errors return `statusCode`, stable `code`, human `message`, `timestamp`, and `path`.
