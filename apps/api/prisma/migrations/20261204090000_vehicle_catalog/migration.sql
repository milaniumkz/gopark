CREATE TABLE "vehicle_catalog" (
  "id" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "vehicle_catalog_pkey" PRIMARY KEY ("id")
);
