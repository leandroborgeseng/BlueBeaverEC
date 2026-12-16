-- Planos de manutenção (cabeçalho) e feriados. Somente aditivo:
-- CREATE TYPE, CREATE TABLE, CREATE INDEX, ADD COLUMN nula ou com default, ADD CONSTRAINT em tabelas novas.
-- Nenhuma linha de PlanoInstancia, PlanoOcorrencia ou OrdemServico é reescrita.
-- Sem DROP, DELETE, TRUNCATE, RENAME ou ALTER TYPE.

-- CreateEnum
CREATE TYPE "AbrangenciaPlano" AS ENUM ('EQUIPAMENTOS', 'SETORES', 'RONDA');

-- CreateEnum
CREATE TYPE "UnidadePeriodicidade" AS ENUM ('DIA', 'SEMANA', 'MES', 'ANO');

-- CreateEnum
CREATE TYPE "ParametroProximaData" AS ENUM ('PADRAO', 'DATA_ABERTURA', 'CONCLUSAO_SERVICO_EXTERNO', 'EXECUCAO_CALIBRACAO', 'DATA_FECHAMENTO', 'DATA_MAO_DE_OBRA', 'SOLUCAO_OCORRENCIA', 'ABERTURA_ULTIMO_DIA_MES');

-- CreateEnum
CREATE TYPE "RegraDataEspecial" AS ENUM ('ABRIR', 'ADIAR', 'ANTECIPAR');

-- CreateEnum
CREATE TYPE "FiltroInspecaoRonda" AS ENUM ('TODOS', 'SETOR_DA_OS', 'SELECIONADOS');

-- CreateEnum
CREATE TYPE "StatusPlanoManutencao" AS ENUM ('ATIVO', 'PAUSADO', 'INATIVO');

-- CreateEnum
CREATE TYPE "StatusOcorrenciaPM" AS ENUM ('PREVISTA', 'OS_ABERTA', 'REALIZADA', 'CANCELADA', 'NAO_REALIZADA', 'BLOQUEADA', 'AGUARDANDO_LAUDO');

-- CreateEnum
CREATE TYPE "TipoLogPlanoManutencao" AS ENUM ('INCLUSAO', 'ALTERACAO', 'EXCLUSAO', 'GERACAO_OS', 'ANTECIPACAO', 'PAUSA', 'REATIVACAO', 'DESATIVACAO', 'ATIVACAO', 'VINCULO', 'DESVINCULO', 'CANCELAMENTO', 'REABERTURA');

-- CreateEnum
CREATE TYPE "TabelaLogPlano" AS ENUM ('PLANO', 'ITEM');

-- CreateTable
CREATE TABLE "PlanoManutencao" (
    "id" TEXT NOT NULL,
    "estabelecimentoId" TEXT NOT NULL,
    "codigo" INTEGER NOT NULL,
    "descricao" TEXT NOT NULL,
    "status" "StatusPlanoManutencao" NOT NULL DEFAULT 'ATIVO',
    "abrirComoExterna" BOOLEAN NOT NULL DEFAULT false,
    "abrangencia" "AbrangenciaPlano" NOT NULL,
    "rondaSetores" "FiltroInspecaoRonda",
    "rondaEquipamentos" "FiltroInspecaoRonda",
    "tipoAtividade" "TipoAtividadePlano" NOT NULL DEFAULT 'PREVENTIVA',
    "oficina" TEXT NOT NULL,
    "prioridade" "PrioridadeOS" NOT NULL DEFAULT 'MEDIA',
    "responsavelId" TEXT,
    "ocorrenciaPadrao" TEXT,
    "causaPadrao" TEXT,
    "pendenciaPadrao" TEXT,
    "procedimentoId" TEXT,
    "fornecedorServicoExternoId" TEXT,
    "contratoId" TEXT,
    "observacao" TEXT,
    "exigirChecklist" BOOLEAN NOT NULL DEFAULT false,
    "monitoramentoCorporativo" BOOLEAN NOT NULL DEFAULT false,
    "usaPeriodicidadeTempo" BOOLEAN NOT NULL DEFAULT true,
    "periodicidadeAcordadaFornecedor" BOOLEAN NOT NULL DEFAULT false,
    "periodicidadeValor" INTEGER,
    "periodicidadeUnidade" "UnidadePeriodicidade",
    "notificarDiasAntes" INTEGER,
    "periodicidadeIdealValor" INTEGER,
    "periodicidadeIdealUnidade" "UnidadePeriodicidade",
    "notificarIdealDiasAntes" INTEGER,
    "regraSabado" "RegraDataEspecial" NOT NULL DEFAULT 'ABRIR',
    "regraDomingo" "RegraDataEspecial" NOT NULL DEFAULT 'ABRIR',
    "regraFeriado" "RegraDataEspecial" NOT NULL DEFAULT 'ABRIR',
    "usarFechamentoQualquerOs" BOOLEAN NOT NULL DEFAULT false,
    "parametroProxima" "ParametroProximaData" NOT NULL DEFAULT 'PADRAO',
    "usaContador" BOOLEAN NOT NULL DEFAULT false,
    "emailsExternos" TEXT,
    "vinculoGrupoId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    CONSTRAINT "PlanoManutencao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoItem" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "equipamentoId" TEXT,
    "setorId" TEXT,
    "procedimentoId" TEXT,
    "proximaData" TIMESTAMP(3),
    "proximaDataOriginal" TIMESTAMP(3),
    "osAbertaId" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "suspenso" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlanoManutencaoItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoRondaAlvo" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "setorId" TEXT,
    "equipamentoId" TEXT,
    CONSTRAINT "PlanoManutencaoRondaAlvo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoOcorrencia" (
    "id" TEXT NOT NULL,
    "estabelecimentoId" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "dataPrevistaOriginal" TIMESTAMP(3) NOT NULL,
    "dataProgramada" TIMESTAMP(3) NOT NULL,
    "dataAberturaOs" TIMESTAMP(3),
    "osId" TEXT,
    "antecipada" BOOLEAN NOT NULL DEFAULT false,
    "status" "StatusOcorrenciaPM" NOT NULL DEFAULT 'PREVISTA',
    "realizadaEm" TIMESTAMP(3),
    "resultado" "ResultadoLaudo",
    "atrasoDias" INTEGER NOT NULL DEFAULT 0,
    "motivo" TEXT,
    "rondaSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlanoManutencaoOcorrencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoRh" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "servico" TEXT NOT NULL,
    "minutos" INTEGER NOT NULL,
    CONSTRAINT "PlanoManutencaoRh_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoMaterial" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "estoqueItemId" TEXT NOT NULL,
    "quantidade" DECIMAL(12,2) NOT NULL,
    CONSTRAINT "PlanoManutencaoMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoObservador" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "colaboradorId" TEXT,
    "usuarioId" TEXT,
    CONSTRAINT "PlanoManutencaoObservador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoLog" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "itemId" TEXT,
    "usuarioId" TEXT,
    "tipo" "TipoLogPlanoManutencao" NOT NULL,
    "tabela" "TabelaLogPlano" NOT NULL,
    "alteracoes" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PlanoManutencaoLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feriado" (
    "id" TEXT NOT NULL,
    "estabelecimentoId" TEXT NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "nome" TEXT NOT NULL,
    "repeteAnualmente" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Feriado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanoManutencaoContador" (
    "id" TEXT NOT NULL,
    "planoId" TEXT NOT NULL,
    "unidade" TEXT NOT NULL,
    "periodicidade" DECIMAL(14,3) NOT NULL,
    "avisarAntes" DECIMAL(14,3),
    CONSTRAINT "PlanoManutencaoContador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EquipamentoContadorLeitura" (
    "id" TEXT NOT NULL,
    "equipamentoId" TEXT NOT NULL,
    "unidade" TEXT NOT NULL,
    "valor" DECIMAL(18,3) NOT NULL,
    "data" TIMESTAMP(3) NOT NULL,
    "reinicio" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EquipamentoContadorLeitura_pkey" PRIMARY KEY ("id")
);

-- AlterTable (colunas novas, nulas ou com default; linhas existentes permanecem)
ALTER TABLE "OrdemServico" ADD COLUMN "planoManutencaoId" TEXT,
ADD COLUMN "planoItemId" TEXT,
ADD COLUMN "geradaPeloSistema" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "procedimentoId" TEXT,
ADD COLUMN "exigirChecklist" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PlanoInstancia" ADD COLUMN "planoItemId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencao_estabelecimentoId_codigo_key" ON "PlanoManutencao"("estabelecimentoId", "codigo");

-- CreateIndex
CREATE INDEX "PlanoManutencao_estabelecimentoId_status_idx" ON "PlanoManutencao"("estabelecimentoId", "status");

-- CreateIndex
CREATE INDEX "PlanoManutencao_oficina_idx" ON "PlanoManutencao"("oficina");

-- CreateIndex
CREATE INDEX "PlanoManutencao_vinculoGrupoId_idx" ON "PlanoManutencao"("vinculoGrupoId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencaoItem_osAbertaId_key" ON "PlanoManutencaoItem"("osAbertaId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoItem_planoId_idx" ON "PlanoManutencaoItem"("planoId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoItem_equipamentoId_idx" ON "PlanoManutencaoItem"("equipamentoId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoItem_setorId_idx" ON "PlanoManutencaoItem"("setorId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoItem_proximaData_idx" ON "PlanoManutencaoItem"("proximaData");

-- CreateIndex (parcial; um item ativo por plano e equipamento)
CREATE UNIQUE INDEX "PlanoManutencaoItem_plano_equipamento_ativo_key" ON "PlanoManutencaoItem"("planoId", "equipamentoId") WHERE "ativo" = true AND "equipamentoId" IS NOT NULL;

-- CreateIndex (parcial; um item ativo por plano e setor)
CREATE UNIQUE INDEX "PlanoManutencaoItem_plano_setor_ativo_key" ON "PlanoManutencaoItem"("planoId", "setorId") WHERE "ativo" = true AND "setorId" IS NOT NULL;

-- CreateIndex
CREATE INDEX "PlanoManutencaoRondaAlvo_planoId_idx" ON "PlanoManutencaoRondaAlvo"("planoId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoRondaAlvo_setorId_idx" ON "PlanoManutencaoRondaAlvo"("setorId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoRondaAlvo_equipamentoId_idx" ON "PlanoManutencaoRondaAlvo"("equipamentoId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencaoOcorrencia_itemId_dataPrevistaOriginal_key" ON "PlanoManutencaoOcorrencia"("itemId", "dataPrevistaOriginal");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencaoOcorrencia_osId_key" ON "PlanoManutencaoOcorrencia"("osId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoOcorrencia_estabelecimentoId_dataPrevistaOriginal_idx" ON "PlanoManutencaoOcorrencia"("estabelecimentoId", "dataPrevistaOriginal");

-- CreateIndex
CREATE INDEX "PlanoManutencaoOcorrencia_planoId_status_idx" ON "PlanoManutencaoOcorrencia"("planoId", "status");

-- CreateIndex
CREATE INDEX "PlanoManutencaoOcorrencia_dataProgramada_idx" ON "PlanoManutencaoOcorrencia"("dataProgramada");

-- CreateIndex
CREATE INDEX "PlanoManutencaoRh_planoId_idx" ON "PlanoManutencaoRh"("planoId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencaoMaterial_planoId_estoqueItemId_key" ON "PlanoManutencaoMaterial"("planoId", "estoqueItemId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoObservador_planoId_idx" ON "PlanoManutencaoObservador"("planoId");

-- CreateIndex
CREATE INDEX "PlanoManutencaoLog_planoId_createdAt_idx" ON "PlanoManutencaoLog"("planoId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Feriado_estabelecimentoId_data_nome_key" ON "Feriado"("estabelecimentoId", "data", "nome");

-- CreateIndex
CREATE INDEX "Feriado_estabelecimentoId_ativo_idx" ON "Feriado"("estabelecimentoId", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoManutencaoContador_planoId_key" ON "PlanoManutencaoContador"("planoId");

-- CreateIndex
CREATE INDEX "EquipamentoContadorLeitura_equipamentoId_unidade_data_idx" ON "EquipamentoContadorLeitura"("equipamentoId", "unidade", "data");

-- CreateIndex
CREATE INDEX "OrdemServico_planoManutencaoId_idx" ON "OrdemServico"("planoManutencaoId");

-- CreateIndex
CREATE INDEX "OrdemServico_planoItemId_idx" ON "OrdemServico"("planoItemId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanoInstancia_planoItemId_key" ON "PlanoInstancia"("planoItemId");

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_estabelecimentoId_fkey" FOREIGN KEY ("estabelecimentoId") REFERENCES "Estabelecimento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_responsavelId_fkey" FOREIGN KEY ("responsavelId") REFERENCES "Colaborador"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "ProcedimentoLaudo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_fornecedorServicoExternoId_fkey" FOREIGN KEY ("fornecedorServicoExternoId") REFERENCES "Fornecedor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "Contrato"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencao" ADD CONSTRAINT "PlanoManutencao_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_equipamentoId_fkey" FOREIGN KEY ("equipamentoId") REFERENCES "Equipamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_setorId_fkey" FOREIGN KEY ("setorId") REFERENCES "Setor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "ProcedimentoLaudo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoRondaAlvo" ADD CONSTRAINT "PlanoManutencaoRondaAlvo_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoRondaAlvo" ADD CONSTRAINT "PlanoManutencaoRondaAlvo_setorId_fkey" FOREIGN KEY ("setorId") REFERENCES "Setor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoRondaAlvo" ADD CONSTRAINT "PlanoManutencaoRondaAlvo_equipamentoId_fkey" FOREIGN KEY ("equipamentoId") REFERENCES "Equipamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoOcorrencia" ADD CONSTRAINT "PlanoManutencaoOcorrencia_estabelecimentoId_fkey" FOREIGN KEY ("estabelecimentoId") REFERENCES "Estabelecimento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoOcorrencia" ADD CONSTRAINT "PlanoManutencaoOcorrencia_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoOcorrencia" ADD CONSTRAINT "PlanoManutencaoOcorrencia_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "PlanoManutencaoItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoOcorrencia" ADD CONSTRAINT "PlanoManutencaoOcorrencia_osId_fkey" FOREIGN KEY ("osId") REFERENCES "OrdemServico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoRh" ADD CONSTRAINT "PlanoManutencaoRh_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoMaterial" ADD CONSTRAINT "PlanoManutencaoMaterial_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoMaterial" ADD CONSTRAINT "PlanoManutencaoMaterial_estoqueItemId_fkey" FOREIGN KEY ("estoqueItemId") REFERENCES "EstoqueItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoObservador" ADD CONSTRAINT "PlanoManutencaoObservador_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoObservador" ADD CONSTRAINT "PlanoManutencaoObservador_colaboradorId_fkey" FOREIGN KEY ("colaboradorId") REFERENCES "Colaborador"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoObservador" ADD CONSTRAINT "PlanoManutencaoObservador_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoLog" ADD CONSTRAINT "PlanoManutencaoLog_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoLog" ADD CONSTRAINT "PlanoManutencaoLog_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "PlanoManutencaoItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoLog" ADD CONSTRAINT "PlanoManutencaoLog_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feriado" ADD CONSTRAINT "Feriado_estabelecimentoId_fkey" FOREIGN KEY ("estabelecimentoId") REFERENCES "Estabelecimento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoManutencaoContador" ADD CONSTRAINT "PlanoManutencaoContador_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "PlanoManutencao"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EquipamentoContadorLeitura" ADD CONSTRAINT "EquipamentoContadorLeitura_equipamentoId_fkey" FOREIGN KEY ("equipamentoId") REFERENCES "Equipamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdemServico" ADD CONSTRAINT "OrdemServico_planoManutencaoId_fkey" FOREIGN KEY ("planoManutencaoId") REFERENCES "PlanoManutencao"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdemServico" ADD CONSTRAINT "OrdemServico_planoItemId_fkey" FOREIGN KEY ("planoItemId") REFERENCES "PlanoManutencaoItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrdemServico" ADD CONSTRAINT "OrdemServico_procedimentoId_fkey" FOREIGN KEY ("procedimentoId") REFERENCES "ProcedimentoLaudo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey (ciclo com OrdemServico.planoItemId: a coluna já existe)
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_osAbertaId_fkey" FOREIGN KEY ("osAbertaId") REFERENCES "OrdemServico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanoInstancia" ADD CONSTRAINT "PlanoInstancia_planoItemId_fkey" FOREIGN KEY ("planoItemId") REFERENCES "PlanoManutencaoItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECKs só em tabelas novas (vazias nesta migração)
ALTER TABLE "PlanoManutencaoItem" ADD CONSTRAINT "PlanoManutencaoItem_alvo_check" CHECK ((("equipamentoId" IS NOT NULL)::int + ("setorId" IS NOT NULL)::int) = 1);

ALTER TABLE "PlanoManutencaoRondaAlvo" ADD CONSTRAINT "PlanoManutencaoRondaAlvo_alvo_check" CHECK ((("equipamentoId" IS NOT NULL)::int + ("setorId" IS NOT NULL)::int) = 1);

ALTER TABLE "PlanoManutencaoObservador" ADD CONSTRAINT "PlanoManutencaoObservador_quem_check" CHECK ("colaboradorId" IS NOT NULL OR "usuarioId" IS NOT NULL);
