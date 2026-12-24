-- Family members may post on an account or card shared with them. The row
-- stays owned by the resource owner (user_id); created_by_id records who posted.
ALTER TABLE "transactions" ADD COLUMN "created_by_id" UUID;
ALTER TABLE "credit_card_installments" ADD COLUMN "created_by_id" UUID;

ALTER TABLE "transactions"
  ADD CONSTRAINT "transactions_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "credit_card_installments"
  ADD CONSTRAINT "credit_card_installments_created_by_id_fkey"
  FOREIGN KEY ("created_by_id") REFERENCES "profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "transactions_created_by_id_idx" ON "transactions"("created_by_id");
CREATE INDEX "credit_card_installments_created_by_id_idx" ON "credit_card_installments"("created_by_id");
