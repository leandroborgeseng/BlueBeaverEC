import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  anteciparItem,
  aprovarLaudo,
  cancelarOsPlano,
  fecharOsPlano,
  gerarDia,
  reabrirOsPlano,
  reativarDatas,
  type EstadoFluxo,
  type PlanoF,
} from "./fluxo";
import { laudosQueContamParaOPlano } from "./ganchos";

function plano(parcial: Partial<PlanoF> = {}): PlanoF {
  return {
    id: "p1",
    estabelecimentoId: "est",
    codigo: 1,
    descricao: "Preventiva ZZTESTE",
    status: "ATIVO",
    abrangencia: "EQUIPAMENTOS",
    tipoAtividade: "PREVENTIVA",
    oficina: "Elétrica",
    prioridade: "MEDIA",
    responsavelId: "colab",
    procedimentoId: "proc",
    contratoId: "ct",
    fornecedorServicoExternoId: "forn",
    ocorrenciaPadrao: "Inspeção",
    causaPadrao: "Rotina",
    pendenciaPadrao: null,
    observacao: "Obs do plano",
    exigirChecklist: true,
    abrirComoExterna: true,
    usaPeriodicidadeTempo: true,
    periodicidadeValor: 6,
    periodicidadeUnidade: "MES",
    parametroProxima: "PADRAO",
    regraSabado: "ABRIR",
    regraDomingo: "ABRIR",
    regraFeriado: "ABRIR",
    usarFechamentoQualquerOs: false,
    notificarDiasAntes: 5,
    rondaSetores: null,
    rondaEquipamentos: null,
    setoresSelecionados: [],
    equipamentosSelecionados: [],
    ...parcial,
  };
}

function osCorretiva() {
  return {
    id: "os-cor",
    numero: 9,
    codigo: "OS-00009",
    planoId: "outro",
    itemId: "outro-item",
    status: "CONCLUIDA" as const,
    equipamentoId: "eq1",
    setorId: "uti",
    tipo: "CORRETIVA",
    abertura: "2026-04-01",
    fechamento: "2026-04-10",
    geradaPeloSistema: false,
    exigirChecklist: false,
    procedimentoId: null,
    logAbertura: "",
    observacao: "",
    antecipada: false,
    contratoId: null,
    fornecedorServicoExternoId: null,
    pendencia: null,
    oficina: "Elétrica",
    prioridade: "MEDIA",
    responsavelId: null,
  };
}

function estado(hoje: string, parcial: Partial<EstadoFluxo> = {}): EstadoFluxo {
  return {
    hoje,
    seed: 10,
    seqOs: 100,
    planos: [plano()],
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

describe("job diário", () => {
  it("abre no dia com os dados do plano e não duplica", () => {
    const primeira = gerarDia(estado("2026-03-01"));
    assert.equal(primeira.criadas.length, 1);
    const os = primeira.estado.os[0];
    assert.equal(os.geradaPeloSistema, true);
    assert.match(os.logAbertura, /Gerada pelo sistema — Plano 1/);
    assert.equal(os.oficina, "Elétrica");
    assert.equal(os.tipo, "PREVENTIVA");
    assert.equal(os.setorId, "uti");
    assert.equal(os.procedimentoId, "proc");
    assert.equal(os.exigirChecklist, true);
    assert.match(os.observacao, /Inspeção/);
    assert.match(os.observacao, /externa/);
    assert.equal(os.codigo, "OS-00101");
    const segunda = gerarDia(primeira.estado);
    assert.deepEqual(segunda.criadas, []);
    assert.equal(segunda.estado.os.length, 1);
  });

  it("plano pausado ou inativo não gera; reativar não abre retroativas", () => {
    const pausado = gerarDia(estado("2026-03-01", { planos: [plano({ status: "PAUSADO" })] }));
    assert.equal(pausado.criadas.length, 0);
    const inativo = gerarDia(estado("2026-06-01", { planos: [plano({ status: "INATIVO" })] }));
    assert.equal(inativo.criadas.length, 0);
    const reativado = reativarDatas(
      estado("2026-10-01", { planos: [plano({ status: "ATIVO" })] }),
      "p1",
    );
    assert.equal(reativado.itens[0].proximaData, "2027-03-01");
    const job = gerarDia(reativado);
    assert.equal(job.criadas.length, 0);
  });

  it("OS aberta bloqueia a próxima; ela abre no fechamento com atraso da data original", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-09-01";
    const bloqueio = gerarDia(e);
    assert.equal(bloqueio.criadas.length, 0);
    const bloqueada = bloqueio.estado.ocorrencias.find((o) => o.status === "BLOQUEADA");
    assert.ok(bloqueada);
    assert.equal(bloqueada?.dataPrevistaOriginal, "2026-09-01");
    e = bloqueio.estado;
    e.hoje = "2026-09-20";
    const fechada = fecharOsPlano(e, e.os[0].id, { lancamentos: { laudos: [] } });
    const nova = fechada.os.find((o) => o.id !== e.os[0].id);
    assert.ok(nova);
    const ocNova = fechada.ocorrencias.find((o) => o.osId === nova?.id);
    assert.equal(ocNova?.dataPrevistaOriginal, "2026-09-01");
    assert.ok((ocNova?.atrasoDias ?? 0) >= 19);
    const anterior = fechada.ocorrencias.find((o) => o.osId === e.os[0].id);
    assert.equal(anterior?.status, "AGUARDANDO_LAUDO");
    assert.equal(fechada.itens[0].proximaDataOriginal, "2026-09-01");
  });
});

describe("laudo, cancelamento, reabertura e antecipação", () => {
  it("fechada sem laudo não avança; laudo aprovado programa 01/09", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-03-20";
    e = fecharOsPlano(e, e.os[0].id, {});
    assert.equal(e.ocorrencias[0].status, "AGUARDANDO_LAUDO");
    assert.equal(e.itens[0].proximaData, "2026-03-01");
    assert.equal(gerarDia(e).criadas.length, 0);
    e = aprovarLaudo(e, e.os[0].id, "APROVADO", "2026-03-22");
    assert.equal(e.ocorrencias[0].status, "REALIZADA");
    assert.equal(e.itens[0].proximaData, "2026-09-01");
  });

  it("reprovado não realiza nem avança", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e = fecharOsPlano(e, e.os[0].id, {});
    e = aprovarLaudo(e, e.os[0].id, "REPROVADO", "2026-03-22");
    assert.equal(e.ocorrencias[0].status, "AGUARDANDO_LAUDO");
    assert.equal(e.itens[0].proximaData, "2026-03-01");
  });

  it("cancelar programa a próxima e a ocorrência não fica realizada", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-03-20";
    e = cancelarOsPlano(e, e.os[0].id);
    assert.equal(e.ocorrencias.find((o) => o.osId)?.status, "CANCELADA");
    assert.equal(e.ocorrencias.some((o) => o.status === "REALIZADA"), false);
    assert.equal(e.itens[0].proximaData, "2026-09-01");
    assert.ok(e.logs.some((l) => l.tipo === "CANCELAMENTO"));
  });

  it("reabrir recusa outra OS aberta e equipamento inativo; quando pode, desfaz a realização", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    const osId = e.os[0].id;
    // RN-L47: só REALIZADA com OS CONCLUIDA + laudo aprovado
    e.os.find((o) => o.id === osId)!.status = "CONCLUIDA";
    e.itens[0].osAbertaId = null;
    e = aprovarLaudo({ ...e, hoje: "2026-03-10" }, osId, "APROVADO", "2026-03-10");
    assert.equal(e.ocorrencias.find((o) => o.osId === osId)?.status, "REALIZADA");
    const ok = reabrirOsPlano(e, osId);
    assert.equal(ok.erro, undefined);
    assert.equal(ok.estado.ocorrencias.find((o) => o.osId === osId)?.status, "OS_ABERTA");
    assert.equal(ok.estado.itens[0].proximaData, "2026-03-01");

    const outra = gerarDia(estado("2026-03-01")).estado;
    outra.os.push({
      ...outra.os[0],
      id: "os-extra",
      numero: 200,
      codigo: "OS-00200",
      status: "ABERTA",
    });
    outra.itens[0].osAbertaId = "os-extra";
    const recusa = reabrirOsPlano(outra, outra.os[0].id);
    assert.match(recusa.erro ?? "", /OS-00200/);

    const inativo = gerarDia(estado("2026-03-01")).estado;
    inativo.equipamentos[0].situacao = "INATIVO";
    inativo.os[0].status = "CONCLUIDA";
    inativo.itens[0].osAbertaId = null;
    const recusaEq = reabrirOsPlano(inativo, inativo.os[0].id);
    assert.match(recusaEq.erro ?? "", /inativo/i);
  });

  it("laudo aprovado em OS cancelada não realiza nem avança a data", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-03-20";
    e = cancelarOsPlano(e, e.os[0].id);
    const proxima = e.itens[0].proximaData;
    e = aprovarLaudo(e, e.os[0].id, "APROVADO", "2026-03-22");
    assert.equal(e.ocorrencias.find((o) => o.osId === e.os[0].id)?.status, "CANCELADA");
    assert.equal(e.ocorrencias.some((o) => o.status === "REALIZADA"), false);
    assert.equal(e.itens[0].proximaData, proxima);
  });

  it("retificar de aprovado para reprovado desfaz a realização e a próxima data", () => {
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-03-20";
    e = fecharOsPlano(e, e.os[0].id, {});
    e = aprovarLaudo(e, e.os[0].id, "APROVADO", "2026-03-22");
    assert.equal(e.ocorrencias[0].status, "REALIZADA");
    assert.equal(e.itens[0].proximaData, "2026-09-01");
    e = aprovarLaudo(e, e.os[0].id, "REPROVADO", "2026-03-22");
    assert.equal(e.ocorrencias[0].status, "AGUARDANDO_LAUDO");
    assert.equal(e.ocorrencias[0].realizadaEm, null);
    assert.equal(e.itens[0].proximaData, "2026-03-01");
    assert.equal(e.itens[0].proximaDataOriginal, "2026-03-01");
  });

  it("o fechamento só considera laudo final, não rascunho", () => {
    const laudos = laudosQueContamParaOPlano([
      { statusDocumento: "RASCUNHO", resultado: "APROVADO", dataExecucao: "2026-03-20" },
      { statusDocumento: "FINAL", resultado: "REPROVADO", dataExecucao: "2026-03-20" },
    ]);
    assert.deepEqual(laudos.map((l) => l.statusDocumento), ["FINAL"]);
    let e = gerarDia(estado("2026-03-01")).estado;
    e.hoje = "2026-03-20";
    e = fecharOsPlano(e, e.os[0].id, { lancamentos: { laudos } });
    assert.equal(e.ocorrencias[0].status, "AGUARDANDO_LAUDO");
    assert.equal(e.itens[0].proximaData, "2026-03-01");
  });

  it("antecipar abre agora e recusa item com OS aberta", () => {
    const livre = anteciparItem(estado("2026-02-01"), "i1");
    assert.equal(livre.erro, undefined);
    assert.equal(livre.estado.os[0].antecipada, true);
    assert.equal(livre.estado.ocorrencias[0].antecipada, true);
    assert.ok(livre.estado.logs.some((l) => l.tipo === "ANTECIPACAO"));
    const ocupado = anteciparItem(livre.estado, "i1");
    assert.match(ocupado.erro ?? "", /OS aberta/);
  });
});

describe("fechamento de qualquer OS e ronda", () => {
  it("corretiva fechada não reprograma, com ou sem a flag no registro", () => {
    for (const flag of [false, true]) {
      const base = estado("2026-04-01", {
        planos: [plano({ usarFechamentoQualquerOs: flag, parametroProxima: "DATA_FECHAMENTO" })],
      });
      base.os.push(osCorretiva());
      const e = fecharOsPlano(base, "os-cor", { dataFechamento: "2026-04-10" });
      assert.equal(e.ocorrencias.some((o) => o.status === "REALIZADA"), false);
      assert.equal(e.itens[0].proximaData, "2026-03-01");
      assert.equal(e.itens[0].proximaDataOriginal, "2026-03-01");
    }
  });

  it("corretiva fechada com preventiva aguardando laudo não reprograma a próxima data", () => {
    const base = estado("2026-04-01", {
      planos: [plano({ usarFechamentoQualquerOs: true, parametroProxima: "DATA_FECHAMENTO" })],
      ocorrencias: [
        {
          id: "oc-aguarda",
          planoId: "p1",
          itemId: "i1",
          dataPrevistaOriginal: "2026-03-01",
          dataProgramada: "2026-03-01",
          status: "AGUARDANDO_LAUDO",
          osId: "os-prev",
          antecipada: false,
          realizadaEm: null,
          resultado: null,
          atrasoDias: 0,
          rondaSnapshot: null,
        },
      ],
    });
    base.os.push({
      id: "os-cor",
      numero: 9,
      codigo: "OS-00009",
      planoId: "outro",
      itemId: "outro-item",
      status: "CONCLUIDA",
      equipamentoId: "eq1",
      setorId: "uti",
      tipo: "CORRETIVA",
      abertura: "2026-04-01",
      fechamento: "2026-04-10",
      geradaPeloSistema: false,
      exigirChecklist: false,
      procedimentoId: null,
      logAbertura: "",
      observacao: "",
      antecipada: false,
      contratoId: null,
      fornecedorServicoExternoId: null,
      pendencia: null,
      oficina: "Elétrica",
      prioridade: "MEDIA",
      responsavelId: null,
    });
    const e = fecharOsPlano(base, "os-cor", { dataFechamento: "2026-04-10" });
    assert.equal(e.itens[0].proximaData, "2026-03-01");
    assert.equal(e.itens[0].proximaDataOriginal, "2026-03-01");
    assert.equal(e.ocorrencias.find((o) => o.id === "oc-aguarda")?.status, "AGUARDANDO_LAUDO");
    assert.equal(e.ocorrencias.some((o) => o.status === "REALIZADA"), false);
  });

  it("ronda grava o setor atual do equipamento na geração", () => {
    const e0 = estado("2026-03-01", {
      planos: [
        plano({
          abrangencia: "RONDA",
          rondaSetores: "SETOR_DA_OS",
          rondaEquipamentos: "TODOS",
        }),
      ],
      itens: [
        {
          id: "i1",
          planoId: "p1",
          equipamentoId: null,
          setorId: "uti",
          procedimentoId: null,
          proximaData: "2026-03-01",
          proximaDataOriginal: "2026-03-01",
          osAbertaId: null,
          ativo: true,
          suspenso: false,
        },
      ],
      equipamentos: [
        { id: "eq1", tag: "ZZTESTE-01", nome: "ZZTESTE Bomba", setorId: "uti", situacao: "ATIVO" },
        { id: "eq2", tag: "ZZTESTE-02", nome: "ZZTESTE Foco", setorId: "cc", situacao: "ATIVO" },
      ],
      setores: [
        { id: "uti", nome: "UTI" },
        { id: "cc", nome: "CC" },
      ],
    });
    const e = gerarDia(e0).estado;
    const snap = e.ocorrencias[0].rondaSnapshot as { equipamentos: Array<{ id: string }> };
    assert.equal(e.os[0].equipamentoId, null);
    assert.equal(e.os[0].setorId, "uti");
    assert.deepEqual(snap.equipamentos.map((x) => x.id), ["eq1"]);
  });
});
