-- Laudos L1 — metrologia (procedimentos, padrões e motor). Somente aditivo e idempotente.
-- CREATE TYPE, CREATE TABLE, CREATE INDEX, ADD COLUMN nula ou com default.
-- Sem DROP, DELETE, TRUNCATE, RENAME, ALTER TYPE ou UPDATE.
-- Componentes de incerteza ficam no JSON da árvore (D14); não há tabela extra.
-- Sem backfill: laudos existentes permanecem com fluxoAnalise = false (default).

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "StatusAnaliseLaudo" AS ENUM ('AGUARDANDO_ANALISE', 'APROVADO', 'REPROVADO');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "DistribuicaoIncerteza" AS ENUM ('NORMAL', 'RETANGULAR', 'TRIANGULAR', 'U');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PapelPadraoLaudo" AS ENUM ('MEDICAO', 'AMBIENTAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable Estabelecimento
ALTER TABLE "Estabelecimento" ADD COLUMN IF NOT EXISTS "laudoExigeAnalise" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable ProcedimentoLaudoVersao
ALTER TABLE "ProcedimentoLaudoVersao" ADD COLUMN IF NOT EXISTS "validadePadraoValor" INTEGER;
ALTER TABLE "ProcedimentoLaudoVersao" ADD COLUMN IF NOT EXISTS "validadePadraoUnidade" TEXT;

-- AlterTable CertificadoPadrao
ALTER TABLE "CertificadoPadrao" ADD COLUMN IF NOT EXISTS "rastreabilidade" TEXT;
ALTER TABLE "CertificadoPadrao" ADD COLUMN IF NOT EXISTS "emissorFornecedorId" TEXT;

-- AlterTable Laudo
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "statusAnalise" "StatusAnaliseLaudo";
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "fluxoAnalise" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "enviadoAnaliseEm" TIMESTAMP(3);
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "enviadoAnalisePorId" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "analisadoEm" TIMESTAMP(3);
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "analisadoPorId" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "analisadoPorNome" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "parecerAnalise" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "revisaoNumero" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "calculoVersao" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "condicoesAmbientais" JSONB;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "osId" TEXT;

-- CreateTable LaudoPadrao
CREATE TABLE IF NOT EXISTS "LaudoPadrao" (
    "id" TEXT NOT NULL,
    "laudoId" TEXT NOT NULL,
    "instrumentoId" TEXT NOT NULL,
    "certificadoPadraoId" TEXT,
    "papel" "PapelPadraoLaudo" NOT NULL DEFAULT 'MEDICAO',
    "tipoPadrao" TEXT,
    "snapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LaudoPadrao_pkey" PRIMARY KEY ("id")
);

-- CreateTable LaudoMedicao
CREATE TABLE IF NOT EXISTS "LaudoMedicao" (
    "id" TEXT NOT NULL,
    "laudoId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "pontoId" TEXT NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "laudoPadraoId" TEXT,
    "certificadoPontoId" TEXT,
    "leituras" JSONB NOT NULL DEFAULT '[]',
    "vn" DOUBLE PRECISION,
    "media" DOUBLE PRECISION,
    "desvioPadrao" DOUBLE PRECISION,
    "mediaCorrigida" DOUBLE PRECISION,
    "uA" DOUBLE PRECISION,
    "uPadrao" DOUBLE PRECISION,
    "uResolucao" DOUBLE PRECISION,
    "uOutras" DOUBLE PRECISION,
    "uc" DOUBLE PRECISION,
    "veff" DOUBLE PRECISION,
    "fatorK" DOUBLE PRECISION,
    "uk" DOUBLE PRECISION,
    "erro" DOUBLE PRECISION,
    "erroRelativoPct" DOUBLE PRECISION,
    "limiteMin" DOUBLE PRECISION,
    "limiteMax" DOUBLE PRECISION,
    "conformidade" TEXT,
    "memoria" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LaudoMedicao_pkey" PRIMARY KEY ("id")
);

-- CreateTable LaudoAnaliseEvento
CREATE TABLE IF NOT EXISTS "LaudoAnaliseEvento" (
    "id" TEXT NOT NULL,
    "laudoId" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "de" TEXT,
    "para" TEXT,
    "parecer" TEXT,
    "autorId" TEXT NOT NULL,
    "autorNome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LaudoAnaliseEvento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LaudoPadrao_laudoId_instrumentoId_key" ON "LaudoPadrao"("laudoId", "instrumentoId");
CREATE INDEX IF NOT EXISTS "LaudoPadrao_instrumentoId_idx" ON "LaudoPadrao"("instrumentoId");
CREATE INDEX IF NOT EXISTS "LaudoPadrao_certificadoPadraoId_idx" ON "LaudoPadrao"("certificadoPadraoId");
CREATE UNIQUE INDEX IF NOT EXISTS "LaudoMedicao_laudoId_itemId_pontoId_key" ON "LaudoMedicao"("laudoId", "itemId", "pontoId");
CREATE INDEX IF NOT EXISTS "LaudoMedicao_laudoPadraoId_idx" ON "LaudoMedicao"("laudoPadraoId");
CREATE INDEX IF NOT EXISTS "LaudoAnaliseEvento_laudoId_createdAt_idx" ON "LaudoAnaliseEvento"("laudoId", "createdAt");
CREATE INDEX IF NOT EXISTS "Laudo_osId_idx" ON "Laudo"("osId");
CREATE INDEX IF NOT EXISTS "Laudo_estabelecimentoId_statusAnalise_idx" ON "Laudo"("estabelecimentoId", "statusAnalise");
CREATE INDEX IF NOT EXISTS "CertificadoPadrao_emissorFornecedorId_idx" ON "CertificadoPadrao"("emissorFornecedorId");

-- AddForeignKey (idempotente)
DO $$ BEGIN
  ALTER TABLE "CertificadoPadrao" ADD CONSTRAINT "CertificadoPadrao_emissorFornecedorId_fkey" FOREIGN KEY ("emissorFornecedorId") REFERENCES "Fornecedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "Laudo" ADD CONSTRAINT "Laudo_osId_fkey" FOREIGN KEY ("osId") REFERENCES "OrdemServico"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoPadrao" ADD CONSTRAINT "LaudoPadrao_laudoId_fkey" FOREIGN KEY ("laudoId") REFERENCES "Laudo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoPadrao" ADD CONSTRAINT "LaudoPadrao_instrumentoId_fkey" FOREIGN KEY ("instrumentoId") REFERENCES "InstrumentoPadrao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoPadrao" ADD CONSTRAINT "LaudoPadrao_certificadoPadraoId_fkey" FOREIGN KEY ("certificadoPadraoId") REFERENCES "CertificadoPadrao"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoMedicao" ADD CONSTRAINT "LaudoMedicao_laudoId_fkey" FOREIGN KEY ("laudoId") REFERENCES "Laudo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoMedicao" ADD CONSTRAINT "LaudoMedicao_laudoPadraoId_fkey" FOREIGN KEY ("laudoPadraoId") REFERENCES "LaudoPadrao"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "LaudoAnaliseEvento" ADD CONSTRAINT "LaudoAnaliseEvento_laudoId_fkey" FOREIGN KEY ("laudoId") REFERENCES "Laudo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
