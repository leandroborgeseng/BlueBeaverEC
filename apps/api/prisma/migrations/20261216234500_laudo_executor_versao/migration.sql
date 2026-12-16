-- L2: executor do laudo (segregação D9) e versão do rascunho. Só aditiva e idempotente.
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "tecnicoUsuarioId" TEXT;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "versaoRegistro" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Laudo" ADD COLUMN IF NOT EXISTS "atualizadoPorId" TEXT;
