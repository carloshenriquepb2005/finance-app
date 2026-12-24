CREATE TYPE "StatementFormat" AS ENUM ('OFX', 'CSV', 'PDF');
CREATE TYPE "StatementImportStatus" AS ENUM ('IN_PROGRESS', 'DONE', 'DISCARDED');
CREATE TYPE "StatementLineStatus" AS ENUM ('PENDING', 'IMPORTED', 'MATCHED', 'SKIPPED');
CREATE TYPE "StatementDirection" AS ENUM ('IN', 'OUT');

CREATE TABLE "statement_imports" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "account_id" UUID NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "format" "StatementFormat" NOT NULL,
  "file_name" VARCHAR(200) NOT NULL,
  "status" "StatementImportStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "statement_balance" DECIMAL(19,4),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "statement_imports_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "statement_imports_user_id_status_idx" ON "statement_imports"("user_id", "status");

CREATE TABLE "statement_import_lines" (
  "id" UUID NOT NULL,
  "import_id" UUID NOT NULL REFERENCES "statement_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL,
  "account_id" UUID NOT NULL,
  "position" INTEGER NOT NULL,
  "date" DATE NOT NULL,
  "amount" DECIMAL(19,4) NOT NULL CHECK ("amount" > 0),
  "direction" "StatementDirection" NOT NULL,
  "description" VARCHAR(160) NOT NULL,
  "fingerprint" VARCHAR(64) NOT NULL,
  "status" "StatementLineStatus" NOT NULL DEFAULT 'PENDING',
  "suggested_kind" VARCHAR(20),
  "suggested_category_id" UUID,
  "match_transaction_id" UUID,
  "transaction_id" UUID,
  "transfer_group_id" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "statement_import_lines_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "statement_import_lines_user_id_account_id_fingerprint_key"
  ON "statement_import_lines"("user_id", "account_id", "fingerprint");
CREATE INDEX "statement_import_lines_import_id_status_position_idx"
  ON "statement_import_lines"("import_id", "status", "position");

-- Only the API reads or writes these tables: RLS enabled with no policies.
ALTER TABLE "statement_imports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "statement_import_lines" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "statement_imports", "statement_import_lines" FROM anon, authenticated;
