ALTER TABLE "cars" ADD COLUMN "contract_print_profile" JSONB;
CREATE TABLE "company_print_profiles" (
  "company_name" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "company_print_profiles_pkey" PRIMARY KEY ("company_name")
);
