CREATE TABLE "category_rules" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "category_id" UUID NOT NULL REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "keyword" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "category_rules_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "category_rules_user_id_keyword_key" ON "category_rules"("user_id", "keyword");
CREATE INDEX "category_rules_category_id_idx" ON "category_rules"("category_id");

-- Only the API reads or writes this table: RLS enabled with no policies.
ALTER TABLE "category_rules" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "category_rules" FROM anon, authenticated;
