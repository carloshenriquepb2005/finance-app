# Business rules

- Positive amounts are stored with four decimal places; transaction type determines direction.
- Income increases account balance and expense decreases it only when status is `PAID`.
- A transfer creates one immutable transfer group with debit and credit entries atomically and is excluded from income/expense analytics.
- All private records are scoped to the authenticated user in both application queries and RLS.
- Credit-card purchases never store PAN, CVV, or credentials. Installments are allocated by statement closing date in the user's timezone.
- Recurrence generation uses a unique `(recurringTransactionId, scheduledFor)` key for idempotency.
- Free-plan limits are centralized in `PlanLimits`; premium status is sourced only from verified server-side subscription state.
- Deletion of financial records emits an audit event. Account deletion requires the literal confirmation `EXCLUIR`.
- Money and date inputs are validated server-side: amounts must be positive (zero is rejected) and dates must be real calendar days (`2026-02-31` is rejected, never rolled to March).
- A credit-card purchase that falls on an already paid invoice goes to the next open invoice. Editing or deleting a purchase reverses its installments from the invoice totals in the same transaction, and is blocked when any installment is on a paid invoice. Paying an invoice stores the invoice id and a transfer group, so the payment can be reversed.
- Batch saving (`POST /v1/transactions/batch`) is atomic: every reference (account, card, category) is validated for the authenticated user first, and a single failing item rolls back the whole batch.
- "Guardado" is a transfer to an account of type `SAVINGS` or `INVESTMENT`. It is counted as saved, not as an expense.
- Statement imports never store the uploaded file. Each line has a fingerprint (the bank `FITID` when present, otherwise a hash of account, date, direction, amount, normalized description and order within the day); a line already handled is not created again when the same statement is re-sent. Confirming a line creates its record, marks it and optionally learns a category rule in one transaction. PDF text is masked before it is sent to the AI provider.
- Family members and share recipients see each other's records read-only through `readAccess()`; only the owner can edit or delete.
