ALTER TABLE "drivers" ADD COLUMN "contract_print_profile" JSONB;
ALTER TABLE "users" ADD COLUMN "contract_print_profile" JSONB;
ALTER TABLE "contracts" ADD COLUMN "created_by_user_id" UUID, ADD COLUMN "created_by_name" TEXT, ADD COLUMN "print_details" JSONB;
CREATE TABLE "contract_document_templates" (
  "id" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "contract_document_templates_pkey" PRIMARY KEY ("id")
);
