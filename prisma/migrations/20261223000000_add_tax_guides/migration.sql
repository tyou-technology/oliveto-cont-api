-- CreateEnum
CREATE TYPE "GuideType" AS ENUM ('DAS_MEI', 'DAS_SIMPLES', 'DCTFWEB', 'DARF');

-- CreateEnum
CREATE TYPE "GuideStatus" AS ENUM ('PENDING', 'ISSUED', 'FAILED');

-- CreateEnum
CREATE TYPE "DarfPeriodType" AS ENUM ('ANNUAL', 'QUARTERLY', 'MONTHLY', 'FORTNIGHTLY', 'TEN_DAY', 'WEEKLY', 'DAILY');

-- CreateTable
CREATE TABLE "companies" (
    "id" TEXT NOT NULL,
    "cnpj" VARCHAR(14) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "enabled_guides" "GuideType"[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_members" (
    "company_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_members_pkey" PRIMARY KEY ("company_id","user_id")
);

-- CreateTable
CREATE TABLE "darfs" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "description" VARCHAR(120) NOT NULL,
    "revenue_code" VARCHAR(4) NOT NULL,
    "revenue_extension" VARCHAR(2) NOT NULL,
    "period_type" "DarfPeriodType" NOT NULL,
    "period" VARCHAR(10) NOT NULL,
    "due_date" DATE,
    "quota" INTEGER,
    "principal_amount" DECIMAL(14,2) NOT NULL,
    "reference_number" VARCHAR(20),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "darfs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_guides" (
    "id" TEXT NOT NULL,
    "company_id" TEXT NOT NULL,
    "requested_by_id" TEXT,
    "type" "GuideType" NOT NULL,
    "status" "GuideStatus" NOT NULL DEFAULT 'PENDING',
    "pending_lock" TEXT,
    "period" VARCHAR(7),
    "darf_id" TEXT,
    "payment_date" DATE,
    "document_number" VARCHAR(40),
    "due_date" DATE,
    "payable_until" DATE,
    "principal" DECIMAL(14,2),
    "fine" DECIMAL(14,2),
    "interest" DECIMAL(14,2),
    "total" DECIMAL(14,2),
    "pix_code" TEXT,
    "notices" TEXT[],
    "pdf" BYTEA,
    "failure_code" VARCHAR(40),
    "provider_codes" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issued_at" TIMESTAMP(3),

    CONSTRAINT "tax_guides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "companies_cnpj_key" ON "companies"("cnpj");

-- CreateIndex
CREATE INDEX "company_members_user_id_idx" ON "company_members"("user_id");

-- CreateIndex
CREATE INDEX "darfs_company_id_idx" ON "darfs"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "tax_guides_pending_lock_key" ON "tax_guides"("pending_lock");

-- CreateIndex
CREATE INDEX "tax_guides_company_id_created_at_idx" ON "tax_guides"("company_id", "created_at");

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_members" ADD CONSTRAINT "company_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "darfs" ADD CONSTRAINT "darfs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_guides" ADD CONSTRAINT "tax_guides_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_guides" ADD CONSTRAINT "tax_guides_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_guides" ADD CONSTRAINT "tax_guides_darf_id_fkey" FOREIGN KEY ("darf_id") REFERENCES "darfs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
