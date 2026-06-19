-- CreateEnum
CREATE TYPE "Modalidade" AS ENUM ('COOPERADO', 'FILANTROPIA', 'NAO_COOPERADO', 'NORMAL', 'EMPREGADO_AGENTE_PUBLICO', 'RPPS', 'REVISAR');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'PROCESSING', 'CONCLUIDA', 'FAILED');

-- AlterEnum
ALTER TYPE "LeadOrigin" ADD VALUE 'CALCULADORA_INSS';

-- AlterTable
ALTER TABLE "leads" ADD COLUMN     "competencias_com_credito" INTEGER,
ADD COLUMN     "consentimento_lgpd" TIMESTAMP(3),
ADD COLUMN     "maior_excesso_mensal" DECIMAL(14,2),
ADD COLUMN     "modalidades" JSONB,
ADD COLUMN     "periodo_analisado" JSONB,
ADD COLUMN     "resumo_por_ano" JSONB,
ADD COLUMN     "total_prescrito" DECIMAL(14,2),
ADD COLUMN     "valor_atualizado" DECIMAL(14,2),
ADD COLUMN     "valor_principal" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "teto" (
    "id" TEXT NOT NULL,
    "vigencia_de" DATE NOT NULL,
    "competencia_chave" INTEGER NOT NULL,
    "teto" DECIMAL(12,2) NOT NULL,
    "reajuste" DECIMAL(6,4),
    "legislacao" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "aliquotas" (
    "id" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "modalidade" "Modalidade" NOT NULL,
    "percentual" DECIMAL(5,4) NOT NULL,
    "usa_faixas" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aliquotas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faixas_agente_publico" (
    "id" TEXT NOT NULL,
    "ano" INTEGER NOT NULL,
    "salario_de" DECIMAL(12,2) NOT NULL,
    "salario_ate" DECIMAL(12,2) NOT NULL,
    "aliquota" DECIMAL(5,4) NOT NULL,
    "taxa_deduzir" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faixas_agente_publico_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "selic" (
    "id" TEXT NOT NULL,
    "competencia_chave" INTEGER NOT NULL,
    "taxa_mensal" DECIMAL(8,4) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "selic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calculation_jobs" (
    "id" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "lead_id" TEXT,
    "resultado" JSONB,
    "erro" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "calculation_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "teto_competencia_chave_key" ON "teto"("competencia_chave");

-- CreateIndex
CREATE INDEX "teto_competencia_chave_idx" ON "teto"("competencia_chave");

-- CreateIndex
CREATE UNIQUE INDEX "aliquotas_ano_modalidade_key" ON "aliquotas"("ano", "modalidade");

-- CreateIndex
CREATE INDEX "faixas_agente_publico_ano_salario_de_idx" ON "faixas_agente_publico"("ano", "salario_de");

-- CreateIndex
CREATE UNIQUE INDEX "selic_competencia_chave_key" ON "selic"("competencia_chave");

-- CreateIndex
CREATE INDEX "calculation_jobs_status_idx" ON "calculation_jobs"("status");

-- AddForeignKey
ALTER TABLE "calculation_jobs" ADD CONSTRAINT "calculation_jobs_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;
