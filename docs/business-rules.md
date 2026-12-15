# Business rules

- Positive amounts are stored with four decimal places; transaction type determines direction.
- Income increases account balance and expense decreases it only when status is `PAID`.
- A transfer creates one immutable transfer group with debit and credit entries atomically and is excluded from income/expense analytics.
- All private records are scoped to the authenticated user in both application queries and RLS.
- Credit-card purchases never store PAN, CVV, or credentials. Installments are allocated by statement closing date in the user's timezone.
- Recurrence generation uses a unique `(recurringTransactionId, scheduledFor)` key for idempotency.
- Free-plan limits are centralized in `PlanLimits`; premium status is sourced only from verified server-side subscription state.
- Deletion of financial records emits an audit event. Account deletion requires the literal confirmation `EXCLUIR`.
