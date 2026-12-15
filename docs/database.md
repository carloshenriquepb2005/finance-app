# Database

PostgreSQL uses UUID primary keys, `timestamptz` audit timestamps, date-only financial dates, and `numeric(19,4)` money values. The canonical model is `backend/prisma/schema.prisma`; SQL migrations include Supabase RLS.

```mermaid
erDiagram
  PROFILE ||--o{ ACCOUNT : owns
  PROFILE ||--o{ CATEGORY : owns
  PROFILE ||--o{ TRANSACTION : owns
  ACCOUNT ||--o{ TRANSACTION : contains
  CATEGORY ||--o{ TRANSACTION : classifies
  PROFILE ||--o{ CREDIT_CARD : owns
  CREDIT_CARD ||--o{ CREDIT_CARD_INVOICE : generates
  CREDIT_CARD_INVOICE ||--o{ TRANSACTION : groups
  PROFILE ||--o{ BUDGET : defines
  PROFILE ||--o{ FINANCIAL_GOAL : pursues
  FINANCIAL_GOAL ||--o{ GOAL_CONTRIBUTION : receives
  PROFILE ||--o{ RECURRING_TRANSACTION : schedules
  PROFILE ||--o{ SUBSCRIPTION : has
```

Use the pooler URL for stateless runtime traffic when required by the host and the direct URL for migrations. Backups use Supabase PITR/daily backups according to plan; test restoration quarterly into an isolated project. Financial hard deletion is restricted to explicit user/account-erasure workflows with documented retention.
