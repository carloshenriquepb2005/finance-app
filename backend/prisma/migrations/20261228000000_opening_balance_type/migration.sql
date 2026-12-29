-- The opening balance of an account becomes a line of its statement.
-- Alone in this migration: PostgreSQL cannot use a new enum value in the same
-- transaction that adds it.
ALTER TYPE "TransactionType" ADD VALUE 'OPENING_BALANCE';
