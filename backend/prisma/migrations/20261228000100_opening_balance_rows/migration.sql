-- Every account has exactly one opening balance line.
CREATE UNIQUE INDEX "transactions_opening_balance_key"
  ON "transactions"("account_id")
  WHERE "type" = 'OPENING_BALANCE';

-- Existing accounts: dated on the day the account was created, or on its first
-- entry when that is older. Balances do not change: current_balance already
-- includes initial_balance.
INSERT INTO "transactions" (
  "id", "user_id", "account_id", "type", "amount", "description",
  "transaction_date", "paid_at", "status", "transfer_direction",
  "created_at", "updated_at"
)
SELECT
  gen_random_uuid(),
  a."user_id",
  a."id",
  'OPENING_BALANCE',
  ABS(a."initial_balance"),
  'Saldo inicial',
  LEAST(
    (a."created_at" AT TIME ZONE 'America/Sao_Paulo')::date,
    (SELECT MIN(t."transaction_date") FROM "transactions" t WHERE t."account_id" = a."id")
  ),
  a."created_at",
  'PAID',
  (CASE WHEN a."initial_balance" < 0 THEN 'DEBIT' ELSE 'CREDIT' END)::"TransferDirection",
  a."created_at",
  now()
FROM "accounts" a;
