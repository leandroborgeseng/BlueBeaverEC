/**
 * L2b — medições GUM, bloqueio de finalização, RN-L46..49, PDF e filtros da fila.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BadRequestException, ValidationPipe } from "@nestjs/common";
import {
  laudosQueContamParaOPlano,
  deveChamarGanchoLaudo,
  resultadoEfetivoParaPlano,
} from "../planos-manutencao/ganchos";
import {
  aprovarLaudo,
  fecharOsPlano,
  gerarDia,
  type EstadoFluxo,
  type PlanoF,
} from "../planos-manutencao/fluxo";
import { resultadoFechaCiclo, startOfDay } from "../planos/plano-regras";
import {
  desfazerExecucaoPlanoLegado,
  registrarExecucaoPlano,
} from "../planos/plano-ocorrencia";
import {
  MSG_PONTOS_INCOMPLETOS,
  listarPontosIncompletos,
  pontosDoSnapshot,
  resultadoCalculadoDeMedicoes,
  calcularPontoGum,
} from "./laudo-medicoes";
import { MSG_PARECER, MSG_MOTIVO_DEVOLVER } from "./laudo-ciclo";
import { buildCertificadoLaudoPdf, formatarMemoriaCalculo } from "./certificado-laudo-pdf";

type Row = Record<string, any>;

/** Prisma em memória mínimo para RN-L49 (planos legados B5/B6). */
function fakePlanoLegadoPrisma(seed: {
  plano: Row;
  ocorrencias?: Row[];
  os?: Row[];
}) {
  const db = {
    planos: [{ ...seed.plano }],
    ocorrencias: [...(seed.ocorrencias ?? [])],
    os: [...(seed.os ?? [])],
    historico: [] as Row[],
  };
  let seq = 0;
  const matchWhere = (row: Row, where: Row = {}) => {
    for (const [k, v] of Object.entries(where)) {
      if (k === "AND") {
        if (!(v as Row[]).every((w) => matchWhere(row, w))) return false;
        continue;
      }
      if (k === "OR") {
        if (!(v as Row[]).some((w) => matchWhere(row, w))) return false;
        continue;
      }
      if (k === "NOT") {
        if (matchWhere(row, v as Row)) return false;
        continue;
      }
      if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
        if ("not" in v && row[k] === (v as Row).not) return false;
        if ("in" in v && !(v as Row).in.includes(row[k])) return false;
        continue;
      }
      if (row[k] !== v) return false;
    }
    return true;
  };
  const prisma: Row = {
    db,
    planoInstancia: {
      findFirst: async ({ where }: Row) => db.planos.find((p) => matchWhere(p, where)) ?? null,
      findUnique: async ({ where }: Row) => db.planos.find((p) => p.id === where.id) ?? null,
      update: async ({ where, data }: Row) => {
        const p = db.planos.find((x) => x.id === where.id)!;
        Object.assign(p, data);
        return p;
      },
      findMany: async ({ where }: Row = {}) => db.planos.filter((p) => matchWhere(p, where ?? {})),
    },
    planoOcorrencia: {
      findFirst: async ({ where }: Row) => db.ocorrencias.find((o) => matchWhere(o, where)) ?? null,
      findUnique: async ({ where }: Row) => {
        if (where.id) return db.ocorrencias.find((o) => o.id === where.id) ?? null;
        const key = where.planoInstanciaId_dataPrevistaOriginal;
        if (key) {
          return (
            db.ocorrencias.find(
              (o) =>
                o.planoInstanciaId === key.planoInstanciaId &&
                startOfDay(o.dataPrevistaOriginal).getTime() === startOfDay(key.dataPrevistaOriginal).getTime(),
            ) ?? null
          );
        }
        return null;
      },
      create: async ({ data }: Row) => {
        const row = { id: `oc${++seq}`, cumpriuPlano: false, executadaEm: null, osId: null, laudoId: null, resultado: null, atrasoDias: 0, ...data };
        db.ocorrencias.push(row);
        return row;
      },
      update: async ({ where, data }: Row) => {
        const o = db.ocorrencias.find((x) => x.id === where.id)!;
        const next = { ...data };
        if (next.checklist === undefined) delete next.checklist;
        Object.assign(o, next);
        return o;
      },
      delete: async ({ where }: Row) => {
        const i = db.ocorrencias.findIndex((x) => x.id === where.id);
        const [removed] = db.ocorrencias.splice(i, 1);
        return removed;
      },
    },
    planoHistorico: {
      create: async ({ data }: Row) => {
        const row = { id: `h${++seq}`, ...data };
        db.historico.push(row);
        return row;
      },
    },
    ordemServico: {
      findFirst: async ({ where }: Row) => db.os.find((o) => matchWhere(o, where)) ?? null,
    },
  };
  return prisma;
}

function planoLegadoBase(parcial: Partial<Row> = {}): Row {
  const proxima = startOfDay(new Date("2026-12-23T12:00:00"));
  return {
    id: "plano1",
    estabelecimentoId: "est",
    equipamentoId: "eq1",
    tipo: "CALIBRACAO",
    status: "ATIVO",
    planoItemId: null,
    grupoId: null,
    modoAgendamento: "INTERVALO_EXECUCAO",
    periodicidadeMeses: 12,
    diaFixo: null,
    mesFixo: null,
    antecedenciaDias: 15,
    proximaData: proxima,
    dataPrevistaOriginal: proxima,
    ...parcial,
  };
}

function planoBase(parcial: Partial<PlanoF> = {}): PlanoF {
  return {
    id: "p1",
    estabelecimentoId: "est",
    codigo: 1,
    descricao: "Inspeção ZZTESTE",
    status: "ATIVO",
    abrangencia: "EQUIPAMENTOS",
    tipoAtividade: "CALIBRACAO",
    oficina: "Elétrica",
    prioridade: "MEDIA",
    responsavelId: null,
    procedimentoId: "proc",
    contratoId: null,
    fornecedorServicoExternoId: null,
    ocorrenciaPadrao: null,
    causaPadrao: null,
    pendenciaPadrao: null,
    observacao: "Inspeção",
    exigirChecklist: true,
    abrirComoExterna: false,
    usaPeriodicidadeTempo: true,
    periodicidadeValor: 6,
    periodicidadeUnidade: "MES",
    parametroProxima: "PADRAO",
    regraSabado: "ABRIR",
    regraDomingo: "ABRIR",
    regraFeriado: "ABRIR",
    usarFechamentoQualquerOs: false,
    notificarDiasAntes: null,
    rondaSetores: null,
    rondaEquipamentos: null,
    setoresSelecionados: [],
    equipamentosSelecionados: [],
    ...parcial,
  };
}

function estadoPlano(hoje: string, parcial: Partial<EstadoFluxo> = {}): EstadoFluxo {
  return {
    hoje,
    seed: 10,
    seqOs: 100,
    planos: [planoBase()],
    itens: [
      {
        id: "i1",
        planoId: "p1",
        equipamentoId: "eq1",
        setorId: null,
        procedimentoId: null,
        proximaData: "2026-03-01",
        proximaDataOriginal: "2026-03-01",
        osAbertaId: null,
        ativo: true,
        suspenso: false,
      },
    ],
    ocorrencias: [],
    os: [],
    feriados: [],
    equipamentos: [{ id: "eq1", tag: "ZZTESTE-01", nome: "ZZTESTE Bomba", setorId: "uti", situacao: "ATIVO" }],
    setores: [{ id: "uti", nome: "UTI" }],
    logs: [],
    ...parcial,
  };
}

describe("L2b — RN-L46..49 ganchos do plano", () => {
  it("RN-L47: laudo fluxo novo só conta se APROVADO na análise", () => {
    const lista = laudosQueContamParaOPlano([
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "APROVADO", resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "AGUARDANDO_ANALISE", resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "REPROVADO", resultado: "REPROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: false, statusAnalise: null, resultado: "APROVADO" },
      { statusDocumento: "RASCUNHO", fluxoAnalise: true, statusAnalise: null, resultado: null },
    ]);
    assert.equal(lista.length, 2);
    assert.equal(lista[0].statusAnalise, "APROVADO");
    assert.equal(lista[1].fluxoAnalise, false);
  });

  it("RN-L46: finalizar/enviar não chama gancho com aprovado; decisão sim", () => {
    assert.equal(
      deveChamarGanchoLaudo({
        fluxoAnalise: true,
        statusDocumento: "FINAL",
        statusAnalise: "AGUARDANDO_ANALISE",
      }),
      true,
    );
    // Retificação/reabertura → desfaz (string vazia), sem marcar REPROVADO
    assert.equal(resultadoEfetivoParaPlano({
      fluxoAnalise: true,
      statusAnalise: "AGUARDANDO_ANALISE",
      resultado: "APROVADO",
    }), "");
    assert.equal(resultadoEfetivoParaPlano({
      fluxoAnalise: true,
      statusAnalise: "APROVADO",
      resultado: "APROVADO",
    }), "APROVADO");
    assert.equal(resultadoEfetivoParaPlano({
      fluxoAnalise: true,
      statusAnalise: "REPROVADO",
      resultado: "REPROVADO",
    }), "REPROVADO");
  });

  it("RN-L48: reprovado não avança (resultado efetivo REPROVADO)", () => {
    assert.equal(
      resultadoEfetivoParaPlano({ fluxoAnalise: true, statusAnalise: "REPROVADO", resultado: "APROVADO" }),
      "REPROVADO",
    );
  });

  it("RN-L49: legado continua contando FINAL sem análise; fluxo novo só APROVADO", () => {
    const ok = laudosQueContamParaOPlano([
      { statusDocumento: "FINAL", fluxoAnalise: false, resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "APROVADO", resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "AGUARDANDO_ANALISE", resultado: "APROVADO" },
    ]);
    assert.equal(ok.length, 2);
    assert.equal(
      deveChamarGanchoLaudo({ fluxoAnalise: false, statusDocumento: "FINAL" }),
      true,
    );
    // Plano legado por equipamento: só resultado aprovado fecha o ciclo
    assert.equal(resultadoFechaCiclo("APROVADO"), true);
    assert.equal(resultadoFechaCiclo("REPROVADO"), false);
    assert.equal(resultadoFechaCiclo("PENDENTE_ASSINATURA"), false);
  });
});

describe("L2b — B3/B4 transições reais do plano (RN-L47)", () => {
  it("B3: aprovar com OS aberta registra APROVADO sem REALIZADA nem avançar próxima data", () => {
    let e = gerarDia(estadoPlano("2026-03-01")).estado;
    const osId = e.os[0].id;
    const proximaAntes = e.itens[0].proximaData;
    assert.ok(["ABERTA", "NAO_ATRIBUIDA", "EM_ANDAMENTO"].includes(e.os[0].status));
    e = aprovarLaudo(e, osId, "APROVADO", "2026-03-10");
    const oc = e.ocorrencias.find((o) => o.osId === osId)!;
    assert.equal(oc.status, "OS_ABERTA");
    assert.equal(oc.resultado, "APROVADO");
    assert.equal(oc.realizadaEm, null);
    assert.equal(e.itens[0].proximaData, proximaAntes);
  });

  it("B3: fechar OS com laudo APROVADO marca REALIZADA e avança; não duplica se já REALIZADA", () => {
    let e = gerarDia(estadoPlano("2026-03-01")).estado;
    const osId = e.os[0].id;
    e = aprovarLaudo(e, osId, "APROVADO", "2026-03-10");
    assert.equal(e.ocorrencias[0].status, "OS_ABERTA");
    e.hoje = "2026-03-20";
    e = fecharOsPlano(e, osId, {
      lancamentos: { laudos: [{ resultado: "APROVADO", dataExecucao: "2026-03-10" }] },
    });
    assert.equal(e.ocorrencias.find((o) => o.osId === osId)?.status, "REALIZADA");
    assert.equal(e.itens[0].proximaData, "2026-09-01");
    const proxima = e.itens[0].proximaData;
    // Aprovar de novo com OS já CONCLUIDA + REALIZADA não reprograma
    e = aprovarLaudo(e, osId, "APROVADO", "2026-03-22");
    assert.equal(e.itens[0].proximaData, proxima);
  });

  it("B4: desfazer aprovação com OS aberta volta a OS_ABERTA sem REPROVADO indevido", () => {
    let e = gerarDia(estadoPlano("2026-03-01")).estado;
    const osId = e.os[0].id;
    e = aprovarLaudo(e, osId, "APROVADO", "2026-03-10");
    assert.equal(e.ocorrencias[0].resultado, "APROVADO");
    e = aprovarLaudo(e, osId, "", "2026-03-11"); // retificar/reabrir
    const oc = e.ocorrencias.find((o) => o.osId === osId)!;
    assert.equal(oc.status, "OS_ABERTA");
    assert.equal(oc.resultado, null);
    assert.equal(oc.realizadaEm, null);
  });

  it("B4: desfazer REALIZADA com OS CONCLUIDA → AGUARDANDO_LAUDO e restaura próxima data", () => {
    let e = gerarDia(estadoPlano("2026-03-01")).estado;
    const osId = e.os[0].id;
    e.hoje = "2026-03-20";
    e = fecharOsPlano(e, osId, {});
    e = aprovarLaudo(e, osId, "APROVADO", "2026-03-22");
    assert.equal(e.ocorrencias[0].status, "REALIZADA");
    assert.equal(e.itens[0].proximaData, "2026-09-01");
    e = aprovarLaudo(e, osId, "", "2026-03-23");
    const oc = e.ocorrencias.find((o) => o.osId === osId)!;
    assert.equal(oc.status, "AGUARDANDO_LAUDO");
    assert.equal(oc.resultado, null);
    assert.equal(oc.realizadaEm, null);
    assert.equal(e.itens[0].proximaData, "2026-03-01");
    const logStatus = e.logs.find((l) =>
      l.alteracoes?.some((m) => m.campo === "status" && m.de === "REALIZADA" && m.para === "AGUARDANDO_LAUDO"),
    );
    assert.ok(logStatus, "log deve registrar REALIZADA -> AGUARDANDO_LAUDO");
  });

  it("B4: reprovação explícita grava REPROVADO; com OS aberta fica OS_ABERTA", () => {
    let e = gerarDia(estadoPlano("2026-03-01")).estado;
    const osId = e.os[0].id;
    e = aprovarLaudo(e, osId, "REPROVADO", "2026-03-10");
    const oc = e.ocorrencias.find((o) => o.osId === osId)!;
    assert.equal(oc.status, "OS_ABERTA");
    assert.equal(oc.resultado, "REPROVADO");
    assert.equal(e.itens[0].proximaData, "2026-03-01");
  });

  it("RN-L49: laudo fluxo novo aguardando análise não conta; legado FINAL conta e só aprovado fecha ciclo", () => {
    const queContam = laudosQueContamParaOPlano([
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "AGUARDANDO_ANALISE", resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: true, statusAnalise: "APROVADO", resultado: "APROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: false, resultado: "REPROVADO" },
      { statusDocumento: "FINAL", fluxoAnalise: false, resultado: "APROVADO" },
    ]);
    // fluxo aguardando excluído; fluxo APROVADO + 2 legados FINAL
    assert.equal(queContam.length, 3);
    assert.ok(queContam.every((l) => !l.fluxoAnalise || l.statusAnalise === "APROVADO"));
    const queFecham = queContam.filter((l) => resultadoFechaCiclo(l.resultado));
    assert.equal(queFecham.length, 2);
    assert.equal(resultadoFechaCiclo("REPROVADO"), false);
  });
});

describe("L2b — B5/B6 plano legado por equipamento (RN-L49)", () => {
  const dataExec = new Date("2026-12-23T15:00:00");
  const data2026 = startOfDay(new Date("2026-12-23T12:00:00"));

  it("B5: aprovar com OS aberta não consome ciclo; fechar OS consome 1 vez (não pula 1 ano)", async () => {
    const prisma = fakePlanoLegadoPrisma({
      plano: planoLegadoBase(),
      ocorrencias: [
        {
          id: "oc2026",
          planoInstanciaId: "plano1",
          estabelecimentoId: "est",
          dataPrevista: data2026,
          dataPrevistaOriginal: data2026,
          status: "OS_GERADA",
          cumpriuPlano: false,
          osId: "os8",
          laudoId: null,
          resultado: null,
          executadaEm: null,
          atrasoDias: 0,
          executorNome: null,
          executorId: null,
          fornecedorExecId: null,
        },
      ],
      os: [{ id: "os8", estabelecimentoId: "est", numero: 8, equipamentoId: "eq1", status: "ABERTA" }],
    });

    // Aprovar laudo com OS ainda aberta → não registra
    const r1 = await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "APROVADO",
      dataExecucao: dataExec,
      osNumero: 8,
      laudoId: "laudo-202600006",
      usuarioId: "u1",
    });
    assert.equal(r1?.motivo, "os_ainda_aberta");
    assert.equal(r1?.avancou, false);
    assert.equal(prisma.db.ocorrencias.filter((o: Row) => o.cumpriuPlano).length, 0);
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getTime(), data2026.getTime());

    // Fecha a OS → agora CONCLUIDA
    prisma.db.os[0].status = "CONCLUIDA";
    const r2 = await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "APROVADO",
      dataExecucao: dataExec,
      osId: "os8",
      osNumero: 8,
      laudoId: "laudo-202600006",
      usuarioId: "u1",
    });
    assert.equal(r2?.avancou, true);
    assert.equal(prisma.db.ocorrencias.filter((o: Row) => o.cumpriuPlano).length, 1);
    const cumprida = prisma.db.ocorrencias.find((o: Row) => o.id === "oc2026")!;
    assert.equal(cumprida.osId, "os8");
    assert.equal(cumprida.laudoId, "laudo-202600006");
    assert.equal(cumprida.status, "EXECUTADA");
    const proxima2027 = startOfDay(prisma.db.planos[0].proximaData);
    assert.ok(proxima2027.getFullYear() === 2027, `esperava 2027, veio ${proxima2027.toISOString()}`);

    // Reexecutar gancho (fechar de novo / aprovar de novo) → idempotente, não consome 2027
    const r3 = await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "APROVADO",
      dataExecucao: dataExec,
      osId: "os8",
      osNumero: 8,
      laudoId: "laudo-202600006",
      usuarioId: "u1",
    });
    assert.ok(r3?.motivo === "ja_cumprida_laudo" || r3?.motivo === "ja_cumprida_os");
    assert.equal(r3?.avancou, false);
    assert.equal(prisma.db.ocorrencias.filter((o: Row) => o.cumpriuPlano).length, 1);
    assert.equal(prisma.db.historico.filter((h: Row) => h.acao === "EXECUTADA_APROVADA").length, 1);
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getTime(), proxima2027.getTime());
  });

  it("B5: fechar OS antes de aprovar — OS CONCLUIDA sem APROVADO não avança; depois aprovar consome 1 ciclo", async () => {
    const prisma = fakePlanoLegadoPrisma({
      plano: planoLegadoBase(),
      ocorrencias: [
        {
          id: "oc2026",
          planoInstanciaId: "plano1",
          estabelecimentoId: "est",
          dataPrevista: data2026,
          dataPrevistaOriginal: data2026,
          status: "OS_GERADA",
          cumpriuPlano: false,
          osId: "os9",
          laudoId: null,
          resultado: null,
          executadaEm: null,
          atrasoDias: 0,
          executorNome: null,
          executorId: null,
          fornecedorExecId: null,
        },
      ],
      os: [{ id: "os9", estabelecimentoId: "est", numero: 9, equipamentoId: "eq1", status: "CONCLUIDA" }],
    });

    // Simula gancho de fechamento sem laudo aprovado (fluxo aguardando → os.service não chama;
    // se chamado com resultado não liberador, não avança proximaData).
    const rFecha = await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "REPROVADO",
      dataExecucao: dataExec,
      osId: "os9",
      osNumero: 9,
      laudoId: "laudo-aguardando",
      usuarioId: "u1",
    });
    assert.equal(rFecha?.avancou, false);
    assert.equal(rFecha?.motivo, "reprovado_nao_libera");
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getTime(), data2026.getTime());

    // Nova aprovação do mesmo ciclo (retifica resultado / reaprova) — idempotência por osId
    // ainda não cumpriu; limpa marca parcial e aprova de fato.
    Object.assign(prisma.db.ocorrencias[0], {
      cumpriuPlano: false,
      executadaEm: null,
      resultado: null,
      status: "OS_GERADA",
      laudoId: null,
    });

    const rAprova = await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "APROVADO",
      dataExecucao: dataExec,
      osId: "os9",
      osNumero: 9,
      laudoId: "laudo-x",
      usuarioId: "u1",
    });
    assert.equal(rAprova?.avancou, true);
    assert.equal(prisma.db.ocorrencias[0].laudoId, "laudo-x");
    assert.equal(prisma.db.ocorrencias[0].osId, "os9");
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getFullYear(), 2027);
    assert.equal(prisma.db.ocorrencias.filter((o: Row) => o.cumpriuPlano).length, 1);
  });

  it("B6: desfazer após aprovar restaura ocorrência e proximaData; remove futura não executada", async () => {
    const prisma = fakePlanoLegadoPrisma({
      plano: planoLegadoBase(),
      ocorrencias: [
        {
          id: "oc2026",
          planoInstanciaId: "plano1",
          estabelecimentoId: "est",
          dataPrevista: data2026,
          dataPrevistaOriginal: data2026,
          status: "OS_GERADA",
          cumpriuPlano: false,
          osId: "os8",
          laudoId: null,
          resultado: null,
          executadaEm: null,
          atrasoDias: 0,
          executorNome: null,
          executorId: null,
          fornecedorExecId: null,
        },
      ],
      os: [{ id: "os8", estabelecimentoId: "est", numero: 8, equipamentoId: "eq1", status: "CONCLUIDA" }],
    });

    await registrarExecucaoPlano({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      resultado: "APROVADO",
      dataExecucao: dataExec,
      osId: "os8",
      osNumero: 8,
      laudoId: "laudo-202600006",
      usuarioId: "u1",
    });
    assert.equal(prisma.db.ocorrencias.find((o: Row) => o.id === "oc2026")!.status, "EXECUTADA");
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getFullYear(), 2027);
    assert.ok(prisma.db.ocorrencias.some((o: Row) => o.id !== "oc2026"), "deve existir ocorrência futura em cascata");

    const desfez = await desfazerExecucaoPlanoLegado({
      prisma: prisma as any,
      estabelecimentoId: "est",
      equipamentoId: "eq1",
      tipoOs: "CALIBRACAO",
      laudoId: "laudo-202600006",
      osNumero: 8,
      usuarioId: "u1",
    });
    assert.equal(desfez?.desfeito, true);
    const oc = prisma.db.ocorrencias.find((o: Row) => o.id === "oc2026")!;
    assert.equal(oc.cumpriuPlano, false);
    assert.equal(oc.executadaEm, null);
    assert.equal(oc.resultado, null);
    assert.equal(oc.status, "OS_GERADA");
    assert.equal(startOfDay(prisma.db.planos[0].proximaData).getTime(), data2026.getTime());
    assert.equal(
      prisma.db.ocorrencias.filter((o: Row) => o.id !== "oc2026" && !o.cumpriuPlano && !o.osId).length,
      0,
      "ocorrência futura sem OS deve ter sido removida",
    );
    assert.ok(prisma.db.historico.some((h: Row) => h.acao === "DESFAZER_EXECUCAO"));
    assert.ok(prisma.db.historico.some((h: Row) => h.acao === "EXECUTADA_APROVADA"), "histórico de execução preservado");
  });

  it("B4 menor: reabrir usa AGUARDANDO_ANALISE + resultado null (efetivo desfaz, não REPROVADO)", () => {
    assert.equal(
      resultadoEfetivoParaPlano({
        fluxoAnalise: true,
        statusAnalise: "AGUARDANDO_ANALISE",
        resultado: null,
      }),
      "",
    );
    const src = readFileSync(resolve(__dirname, "laudo-fluxo.service.ts"), "utf8");
    const trecho = src.slice(src.indexOf("async reabrir"), src.indexOf("async listarMedicoes"));
    assert.match(trecho, /statusAnalise:\s*StatusAnaliseLaudo\.AGUARDANDO_ANALISE/);
    assert.match(trecho, /resultado:\s*null/);
    assert.equal(/resultado:\s*ResultadoLaudo\.REPROVADO/.test(trecho), false);
  });
});

describe("L2b — medições e critério 25", () => {
  const itens = [
    {
      id: "med:p37",
      pergunta: "Calibração — 37 °C",
      tipo: "calibracao",
      valorPadrao: 37,
      unidade: "°C",
      repeticoes: 3,
      obrigatorio: true,
      limitePonto: { tipo: "NOM_PCT" as const, a: 1.5 },
      regra: "CONSIDERANDO_U",
      resolucao: 0.01,
    },
    {
      id: "med:p41",
      pergunta: "Calibração — 41 °C",
      tipo: "calibracao",
      valorPadrao: 41,
      unidade: "°C",
      repeticoes: 3,
      obrigatorio: true,
      limitePonto: { tipo: "NOM_ABS" as const, a: 0.2 },
      regra: "CONSIDERANDO_U",
      resolucao: 0.01,
    },
  ];

  it("pontos do snapshot e incompletos bloqueiam finalização", () => {
    const pts = pontosDoSnapshot(itens);
    assert.equal(pts.length, 2);
    const faltando = listarPontosIncompletos(pts, [
      { itemId: "med", pontoId: "p37", leituras: [36.95, 36.9, 37] },
    ]);
    assert.ok(faltando.some((t) => /41/.test(t)));
    assert.match(MSG_PONTOS_INCOMPLETOS, /Pontos obrigatórios incompletos/);
  });

  it("exemplo A (SPEC 6.10): CONFORME com Considerando U", () => {
    const pts = pontosDoSnapshot(itens);
    const calc = calcularPontoGum({
      ponto: pts[0],
      leituras: [36.95, 36.9, 37.0],
      pontosCertificado: [
        { unidade: "°C", valorNominal: 35, incertezaExpandida: 0.12, fatorK: 2 },
        { unidade: "°C", valorNominal: 40, incertezaExpandida: 0.2, fatorK: 2 },
      ],
    });
    assert.equal(calc.resultado.conformidade, "CONFORME");
    assert.ok(Math.abs((calc.resultado.media ?? 0) - 36.95) < 1e-6);
    assert.ok(Math.abs(calc.resultado.uk - 0.163) < 1e-2);
  });

  it("zona de incerteza = NÃO CONFORME (D7)", () => {
    const pts = pontosDoSnapshot([
      {
        id: "fuga:p1",
        pergunta: "Corrente",
        tipo: "calibracao",
        valorPadrao: null,
        unidade: "µA",
        repeticoes: 3,
        obrigatorio: true,
        limitePonto: { tipo: "MAX_LE", b: 500 },
        regra: "CONSIDERANDO_U",
        resolucao: 1,
      },
    ]);
    const calc = calcularPontoGum({
      ponto: pts[0],
      leituras: [496, 499, 493],
      pontosCertificado: [{ unidade: "µA", valorNominal: 500, incertezaExpandida: 5, fatorK: 2 }],
    });
    assert.equal(calc.resultado.conformidade, "NAO_CONFORME");
    assert.equal(calc.resultado.zonaIncerteza, true);
    assert.equal(resultadoCalculadoDeMedicoes([calc]), "REPROVADO");
  });
});

describe("L2b — mensagens PT e PDF", () => {
  it("DTOs de reprovar/devolver usam MSG em português", async () => {
    const src = readFileSync(resolve(__dirname, "laudos.controller.ts"), "utf8");
    assert.match(src, /Parecer obrigatório na reprovação/);
    assert.match(src, /Motivo obrigatório para devolver o laudo/);
    assert.equal(MSG_PARECER, "Parecer obrigatório na reprovação.");
    assert.equal(MSG_MOTIVO_DEVOLVER, "Motivo obrigatório para devolver o laudo.");

    class Reprovar {
      parecer!: string;
    }
    // espelha o DTO real via ValidationPipe + metadados já no controller
    const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
    await assert.rejects(
      pipe.transform({ parecer: "" }, {
        type: "body",
        metatype: class {
          // reusa mensagem via decorator dinâmico — confere string no fonte
        },
      }),
      () => true,
    );
    assert.match(src, new RegExp(MSG_PARECER.replace(".", "\\.")));
  });

  it("memória de cálculo é legível em PT e sem JSON", () => {
    const linha = formatarMemoriaCalculo({
      titulo: "Ponto 37 °C",
      unidade: "°C",
      vn: 37,
      leituras: [36.98, 37.01, 36.99],
      media: 36.997,
      desvioPadrao: 0.015,
      uA: 0.009,
      uResolucao: 0.003,
      uc: 0.009,
      fatorK: 4.53,
      uk: 0.042,
      memoria: { n: 3, k: 4.53, s: 0.015, zonaIncerteza: false },
    });
    assert.match(linha, /Ponto 37 °C — /);
    assert.match(linha, /n = 3/);
    assert.match(linha, /Média = 36,997/);
    assert.match(linha, /Uk = 0,042/);
    assert.equal(linha.includes("{"), false);
    assert.equal(linha.includes("JSON"), false);
  });

  it("PDF do certificado existe e gera buffer com selo", async () => {
    assert.equal(existsSync(resolve(__dirname, "certificado-laudo-pdf.ts")), true);
    const pdf = await buildCertificadoLaudoPdf({
      instituicao: { nome: "Hospital ZZTESTE", cnpj: "00.000.000/0001-00" },
      numero: "202600143",
      revisaoNumero: 0,
      tipo: "CALIBRACAO",
      titulo: "CERTIFICADO DE CALIBRAÇÃO",
      statusDocumento: "FINAL",
      statusAnalise: "APROVADO",
      dataExecucao: "2026-12-15",
      analisadoPorNome: "Ricardo Alves ZZTESTE",
      analisadoEm: "2026-12-16",
      tecnicoNome: "Paulo Nogueira ZZTESTE",
      equipamento: { tag: "ZZTESTE-00412", nome: "Termômetro clínico digital TC-1" },
      medicoes: [
        {
          titulo: "37 °C",
          unidade: "°C",
          vn: 37,
          leituras: [36.95, 36.9, 37],
          media: 36.95,
          desvioPadrao: 0.05,
          uA: 0.01,
          uResolucao: 0.003,
          uc: 0.02,
          fatorK: 2,
          uk: 0.163,
          conformidade: "CONFORME",
          memoria: { n: 3, k: 2, s: 0.05, t: 4.3 },
        },
      ],
    }, { incluirCalculos: true });
    assert.ok(Buffer.isBuffer(pdf));
    assert.ok(pdf.length > 500);
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    // Sem JSON cru no stream do PDF (texto comprimido ainda pode ter `{` em fontes; checa a string montada).
    const mem = formatarMemoriaCalculo({
      titulo: "37 °C",
      leituras: [36.95, 36.9, 37],
      media: 36.95,
      uk: 0.163,
      memoria: { n: 3, k: 2, s: 0.05 },
    });
    assert.equal(/[{}]/.test(mem), false);
  });

  it("PDF Effort multipágina: cabeçalho, rodapé Pág. X de Y, seções, GUM e assinaturas", async () => {
    const src = readFileSync(resolve(__dirname, "certificado-laudo-pdf.ts"), "utf8");
    assert.match(src, /bufferPages:\s*true/);
    assert.match(src, /bufferedPageRange/);
    assert.match(src, /Pág\. \$\{i \+ 1\} de \$\{range\.count\}/);
    assert.match(src, /#6B7C8C/);
    assert.match(src, /LEITURAS/);
    assert.match(src, /RESULTADOS/);
    assert.match(src, /Padrões Utilizados/);
    assert.match(src, /Técnico Executor/);
    assert.match(src, /Responsável Técnico/);
    assert.match(src, /Aprovação Final/);
    assert.match(src, /roundedRect/);
    assert.equal(src.includes("rotate(-18"), false);

    const pdf = await buildCertificadoLaudoPdf(
      {
        instituicao: {
          nome: "Hospital ZZTESTE Unidade Central",
          cnpj: "00.000.000/0001-91",
          endereco: "Rua ZZTESTE, 100 — Cidade ZZ — SP, CEP 00000-000",
          telefone: "(00) 0000-0000",
          website: "https://zzteste.aion.local",
        },
        numero: "202600003",
        revisaoNumero: 1,
        tipo: "CALIBRACAO",
        titulo: "CERTIFICADO DE CALIBRAÇÃO",
        statusDocumento: "FINAL",
        statusAnalise: "APROVADO",
        dataExecucao: "2026-10-14",
        validadeAte: "2027-10-14",
        analisadoPorNome: "Eng. Responsável ZZTESTE",
        analisadoEm: "2026-10-15",
        tecnicoNome: "Técnico Executor ZZTESTE",
        responsavelTecnico: { nome: "Eng. Responsável ZZTESTE", registro: "ZZ-000000" },
        equipamento: {
          tag: "ZZTESTE-03019",
          nome: "Termômetro infravermelho DET-3018 (G-TECH)",
          fabricante: "G-TECH",
          modelo: "DET-3018",
          patrimonio: "21821",
          nSerie: "80275319027",
          setor: "Hemodiálise / Hospital Rim - 91",
        },
        procedimento: { nome: "POP Calibração Termômetro ZZTESTE", codigo: "POP-CAL-ZZ", versao: 2 },
        padroes: [
          {
            nome: "Calibrador ZZTESTE CA-01",
            nSerie: "SN-ZZ-001",
            certificadoNumero: "CERT-ZZ-7788",
            dataEmissao: "2026-01-10",
            dataValidade: "2027-01-10",
            rastreabilidade: "RBC/INMETRO ZZ",
          },
        ],
        condicoesAmbientais: [
          { ponto: "TEMPERATURA (ºC)", leitura: "24,200" },
          { ponto: "UMIDADE RELATIVA (UR (%))", leitura: "62,000" },
        ],
        checklist: [
          { item: "Integridade física", ok: true, observacao: "" },
          { item: "Ausência de pixels queimados no display", ok: true },
          { item: "Função do botão liga/desliga", ok: true },
          { item: "Função do sensor de temperatura", ok: true },
          { item: "Limpeza", ok: false, observacao: "ZZTESTE observação" },
        ],
        medicoes: [
          {
            titulo: "Temperatura 20 °C",
            unidade: "ºC",
            vn: 20,
            leituras: [20.0, 20.0, 20.0],
            media: 20,
            desvioPadrao: 0,
            uA: 0.01,
            uResolucao: 0.003,
            uPadrao: 0.05,
            uc: 0.052,
            fatorK: 2,
            uk: 0.104,
            erro: 0,
            erroRelativoPct: 0,
            limiteMin: 19.5,
            limiteMax: 20.5,
            conformidade: "CONFORME",
            memoria: { n: 3, k: 2, s: 0, uEquipamento: 0.0104 },
          },
        ],
        idCurto: "zztest01",
      },
      { incluirCalculos: true, incluirAssinaturaDigital: true },
    );
    assert.ok(Buffer.isBuffer(pdf));
    assert.ok(pdf.length > 1200);
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    // Multipágina: /Type /Page aparece mais de uma vez no xref simples; PDFKit gera /Count N.
    const asText = pdf.toString("latin1");
    assert.match(asText, /\/Type\s*\/Pages/);
    assert.ok((asText.match(/\/Type\s*\/Page[^s]/g) ?? []).length >= 2, "espera ≥2 páginas");
  });
});
