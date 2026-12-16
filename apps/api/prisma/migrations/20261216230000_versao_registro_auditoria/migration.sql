-- Aditiva e idempotente: versão do registro e valor anterior na auditoria.
ALTER TABLE "OrdemServico" ADD COLUMN IF NOT EXISTS "versaoRegistro" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "OrdemServico" ADD COLUMN IF NOT EXISTS "atualizadoPorId" TEXT;

ALTER TABLE "Equipamento" ADD COLUMN IF NOT EXISTS "versaoRegistro" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Equipamento" ADD COLUMN IF NOT EXISTS "atualizadoPorId" TEXT;

ALTER TABLE "PlanoManutencao" ADD COLUMN IF NOT EXISTS "versaoRegistro" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "PlanoManutencao" ADD COLUMN IF NOT EXISTS "atualizadoPorId" TEXT;

ALTER TABLE "LogOrdemServico" ADD COLUMN IF NOT EXISTS "campo" TEXT;
ALTER TABLE "LogOrdemServico" ADD COLUMN IF NOT EXISTS "valorAnterior" TEXT;
ALTER TABLE "LogOrdemServico" ADD COLUMN IF NOT EXISTS "valorNovo" TEXT;

CREATE TABLE IF NOT EXISTS "RegistroAuditoria" (
  "id" TEXT NOT NULL,
  "estabelecimentoId" TEXT NOT NULL,
  "entidade" TEXT NOT NULL,
  "registroId" TEXT NOT NULL,
  "campo" TEXT NOT NULL,
  "valorAnterior" TEXT,
  "valorNovo" TEXT,
  "usuarioId" TEXT,
  "usuarioNome" TEXT,
  "versao" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RegistroAuditoria_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LogOrdemServico_ordemServicoId_createdAt_idx" ON "LogOrdemServico"("ordemServicoId", "createdAt");
CREATE INDEX IF NOT EXISTS "RegistroAuditoria_estabelecimentoId_entidade_registroId_idx" ON "RegistroAuditoria"("estabelecimentoId", "entidade", "registroId");
