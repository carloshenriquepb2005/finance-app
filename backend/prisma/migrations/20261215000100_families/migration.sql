CREATE TYPE "FamilyRole" AS ENUM ('ADMIN', 'MEMBER');

CREATE TABLE "families" (
  "id" UUID NOT NULL,
  "name" VARCHAR(80) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "families_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "family_members" (
  "id" UUID NOT NULL,
  "family_id" UUID NOT NULL REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "role" "FamilyRole" NOT NULL DEFAULT 'MEMBER',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "family_members_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "family_members_user_id_key" ON "family_members"("user_id");
CREATE INDEX "family_members_family_id_idx" ON "family_members"("family_id");

CREATE TABLE "family_invites" (
  "id" UUID NOT NULL,
  "family_id" UUID NOT NULL REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "token_hash" VARCHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "family_invites_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "family_invites_token_hash_key" ON "family_invites"("token_hash");
CREATE INDEX "family_invites_family_id_idx" ON "family_invites"("family_id");

CREATE TABLE "resource_shares" (
  "id" UUID NOT NULL,
  "member_id" UUID NOT NULL REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "account_id" UUID REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "credit_card_id" UUID REFERENCES "credit_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "resource_shares_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "resource_shares_one_target" CHECK (num_nonnulls("account_id", "credit_card_id") = 1)
);
CREATE UNIQUE INDEX "resource_shares_member_id_account_id_key" ON "resource_shares"("member_id", "account_id");
CREATE UNIQUE INDEX "resource_shares_member_id_credit_card_id_key" ON "resource_shares"("member_id", "credit_card_id");
CREATE INDEX "resource_shares_account_id_idx" ON "resource_shares"("account_id");
CREATE INDEX "resource_shares_credit_card_id_idx" ON "resource_shares"("credit_card_id");

-- Only the API reads or writes these tables: RLS enabled with no policies.
ALTER TABLE "families" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "family_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "family_invites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "resource_shares" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "families", "family_members", "family_invites", "resource_shares" FROM anon, authenticated;
