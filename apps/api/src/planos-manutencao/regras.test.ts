import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addMeses,
  ajustarDataEspecial,
  avaliarChecklist,
  basesDosLancamentos,
  camposObrigatoriosPlano,
  celulaPrevisto,
  dataBaseDoParametro,
  decisaoGeracao,
  dentroDaJanelaAviso,
  diffCampos,
  feriadoCasa,
  podeProgramarPlano,
  previaDatas,
  projetarProxima,
  resolverRonda,
  rotuloCelula,
  ultimoDiaDoMes,
  type FeriadoRef,
  type RegrasEspeciais,
} from "./regras";

const abrir: RegrasEspeciais = { sabado: "ABRIR", domingo: "ABRIR", feriado: "ABRIR" };
const adiar: RegrasEspeciais = { sabado: "ADIAR", domingo: "ADIAR", feriado: "ADIAR" };
const antecipar: RegrasEspeciais = { sabado: "ANTECIPAR", domingo: "ANTECIPAR", feriado: "ANTECIPAR" };

const natal: FeriadoRef = { data: "2026-12-25", nome: "Natal", repeteAnualmente: true, ativo: true };

describe("soma de meses e último dia", () => {
  it("31/01 + 1 mês cai em 28/02 ou 29/02", () => {
    assert.equal(addMeses("2025-01-31", 1), "2025-02-28");
    assert.equal(addMeses("2024-01-31", 1), "2024-02-29");
  });

  it("último dia do mês da abertura + 6 meses", () => {
    assert.equal(ultimoDiaDoMes("2026-08-10"), "2026-08-31");
  });
});

describe("parâmetros da próxima data", () => {
  const bases = {
    dataPrevistaOriginal: "2026-03-01",
    dataAbertura: "2026-03-01",
    dataFechamento: "2026-03-20",
    dataServicoExterno: "2026-03-18",
    dataExecucaoCalibracao: "2026-03-15",
    dataMaoDeObra: "2026-03-19",
    dataSolucaoOcorrencia: "2026-03-17",
  };

  it("Padrão: prevista 01/03, fechada 20/03, 6 meses → 01/09", () => {
    const r = projetarProxima({
      parametro: "PADRAO",
      unidade: "MES",
      valor: 6,
      bases,
      hoje: "2026-03-20",
      regras: abrir,
      feriados: [],
      modo: "LAUDO",
    });
    assert.equal(r?.dataPrevistaOriginal, "2026-09-01");
    assert.equal(r?.dataProgramada, "2026-09-01");
  });

  it("Padrão no passado soma períodos até hoje ou depois", () => {
    const r = projetarProxima({
      parametro: "PADRAO",
      unidade: "MES",
      valor: 6,
      bases,
      hoje: "2026-10-01",
      regras: abrir,
      feriados: [],
      modo: "LAUDO",
    });
    assert.equal(r?.dataPrevistaOriginal, "2027-03-01");
  });

  it("cada parâmetro usa a base da tabela, com fallback no fechamento", () => {
    assert.equal(dataBaseDoParametro("DATA_ABERTURA", bases), "2026-03-01");
    assert.equal(dataBaseDoParametro("DATA_FECHAMENTO", bases), "2026-03-20");
    assert.equal(dataBaseDoParametro("CONCLUSAO_SERVICO_EXTERNO", bases), "2026-03-18");
    assert.equal(dataBaseDoParametro("EXECUCAO_CALIBRACAO", bases), "2026-03-15");
    assert.equal(dataBaseDoParametro("DATA_MAO_DE_OBRA", bases), "2026-03-19");
    assert.equal(dataBaseDoParametro("SOLUCAO_OCORRENCIA", bases), "2026-03-17");
    assert.equal(
      dataBaseDoParametro("CONCLUSAO_SERVICO_EXTERNO", { ...bases, dataServicoExterno: null }),
      "2026-03-20",
    );
    assert.equal(
      dataBaseDoParametro("EXECUCAO_CALIBRACAO", { ...bases, dataExecucaoCalibracao: null }),
      "2026-03-20",
    );
    assert.equal(dataBaseDoParametro("DATA_MAO_DE_OBRA", { ...bases, dataMaoDeObra: null }), "2026-03-20");
    assert.equal(
      dataBaseDoParametro("SOLUCAO_OCORRENCIA", { ...bases, dataSolucaoOcorrencia: null }),
      "2026-03-20",
    );

    const fechamento = projetarProxima({
      parametro: "DATA_FECHAMENTO",
      unidade: "MES",
      valor: 6,
      bases,
      hoje: "2026-03-20",
      regras: abrir,
      feriados: [],
      modo: "LAUDO",
    });
    assert.equal(fechamento?.dataPrevistaOriginal, "2026-09-20");
  });

  it("Data de Abertura para último dia do mês: 10/02 + 6 meses → 31/08", () => {
    const r = projetarProxima({
      parametro: "ABERTURA_ULTIMO_DIA_MES",
      unidade: "MES",
      valor: 6,
      bases: { ...bases, dataAbertura: "2026-02-10", dataPrevistaOriginal: "2026-02-10" },
      hoje: "2026-02-10",
      regras: abrir,
      feriados: [],
      modo: "LAUDO",
    });
    assert.equal(r?.dataPrevistaOriginal, "2026-08-31");
  });

  it("último dia do mês não se aplica a unidade dia", () => {
    const r = projetarProxima({
      parametro: "ABERTURA_ULTIMO_DIA_MES",
      unidade: "DIA",
      valor: 6,
      bases,
      hoje: "2026-03-01",
      regras: abrir,
      feriados: [],
      modo: "LAUDO",
    });
    assert.equal(r, null);
  });

  it("cancelamento com resultado ≤ hoje programa hoje", () => {
    const r = projetarProxima({
      parametro: "PADRAO",
      unidade: "DIA",
      valor: 1,
      bases: { ...bases, dataPrevistaOriginal: "2026-03-01" },
      hoje: "2026-03-20",
      regras: abrir,
      feriados: [],
      modo: "CANCELAMENTO",
    });
    assert.equal(r?.dataProgramada, "2026-03-20");
  });
});

describe("aviso preventiva em N dias", () => {
  it("entra na janela, inclusive no dia em que ela começa, e sai fora dela", () => {
    assert.equal(dentroDaJanelaAviso("2026-12-20", "2026-12-16", 15), true);
    assert.equal(dentroDaJanelaAviso("2026-12-20", "2026-12-05", 15), true);
    assert.equal(dentroDaJanelaAviso("2026-12-20", "2026-12-04", 15), false);
    assert.equal(dentroDaJanelaAviso("2026-12-20", "2026-12-21", 15), false);
    assert.equal(dentroDaJanelaAviso("2026-12-20", "2026-12-20", 15), true);
  });
});

describe("prévia das próximas datas", () => {
  it("a primeira é a próxima data gravada e a lista tem cinco datas", () => {
    const datas = previaDatas({
      inicio: "2026-03-01",
      quantidade: 5,
      unidade: "MES",
      valor: 6,
      parametro: "PADRAO",
      regras: abrir,
      feriados: [],
    });
    assert.deepEqual(
      datas.map((d) => d.dataProgramada),
      ["2026-03-01", "2026-09-01", "2027-03-01", "2027-09-01", "2028-03-01"],
    );
    assert.equal(datas[0].dataPrevistaOriginal, "2026-03-01");
    assert.equal(datas.length, 5);
  });

  it("a primeira data também respeita sábado, domingo e feriado", () => {
    const datas = previaDatas({
      inicio: "2026-03-01",
      quantidade: 2,
      unidade: "MES",
      valor: 6,
      parametro: "PADRAO",
      regras: adiar,
      feriados: [],
    });
    assert.equal(datas[0].dataPrevistaOriginal, "2026-03-01");
    assert.equal(datas[0].dataProgramada, "2026-03-02");
    assert.equal(datas[1].dataPrevistaOriginal, "2026-09-01");
    assert.equal(datas[1].dataProgramada, "2026-09-01");
  });
});

describe("datas especiais", () => {
  it("sábado e domingo: abrir, adiar e antecipar", () => {
    assert.equal(ajustarDataEspecial("2026-03-07", abrir, []).dataProgramada, "2026-03-07");
    assert.equal(ajustarDataEspecial("2026-03-07", adiar, []).dataProgramada, "2026-03-09");
    assert.equal(ajustarDataEspecial("2026-03-08", antecipar, []).dataProgramada, "2026-03-06");
    assert.equal(ajustarDataEspecial("2026-03-07", adiar, []).dataPrevistaOriginal, "2026-03-07");
  });

  it("feriado prevalece sobre o fim de semana e o anual vale em outro ano", () => {
    const sextaNatal = ajustarDataEspecial("2026-12-25", { sabado: "ABRIR", domingo: "ABRIR", feriado: "ADIAR" }, [natal]);
    assert.equal(sextaNatal.dataProgramada, "2026-12-26");
    assert.equal(sextaNatal.dataPrevistaOriginal, "2026-12-25");
    const outroAno = feriadoCasa("2030-12-25", [natal]);
    assert.equal(outroAno?.nome, "Natal");
    assert.equal(feriadoCasa("2030-12-26", [natal]), null);
  });

  it("feriado encadeado com domingo adia até um dia útil", () => {
    const feriados: FeriadoRef[] = [{ data: "2026-11-15", nome: "ZZTESTE", repeteAnualmente: false, ativo: true }];
    const r = ajustarDataEspecial("2026-11-14", adiar, feriados);
    assert.equal(r.dataProgramada, "2026-11-16");
    assert.equal(r.dataPrevistaOriginal, "2026-11-14");
  });
});

describe("previsto × realizado", () => {
  it("conta R no mês previsto e marca abaixo do índice", () => {
    const cel = celulaPrevisto(
      [
        { planoId: "p", dataPrevistaOriginal: "2026-03-01", status: "REALIZADA", realizadaEm: "2026-03-01" },
        { planoId: "p", dataPrevistaOriginal: "2026-03-10", status: "REALIZADA", realizadaEm: "2026-04-02" },
        { planoId: "p", dataPrevistaOriginal: "2026-03-20", status: "AGUARDANDO_LAUDO", realizadaEm: null },
        { planoId: "p", dataPrevistaOriginal: "2026-04-01", status: "REALIZADA", realizadaEm: "2026-04-01" },
      ],
      2026,
      3,
      80,
    );
    assert.equal(cel.P, 3);
    assert.equal(cel.R, 2);
    assert.equal(Math.round(cel.percentual ?? 0), 67);
    assert.equal(Math.round(cel.percentualNoPrazo ?? 0), 33);
    assert.equal(cel.abaixo, true);
    assert.equal(rotuloCelula(cel).pct, "67%");
    const vazio = celulaPrevisto([], 2026, 5, 100);
    assert.equal(rotuloCelula(vazio).pct, "—");
    assert.equal(vazio.abaixo, null);
  });
});

describe("checklist, bloqueio, permissão e log", () => {
  it("checklist incompleto informa a falta; laudo com respostas libera", () => {
    const incompleto = avaliarChecklist({
      exigir: true,
      procedimentoId: "proc",
      itens: [
        { id: "1", ok: true },
        { id: "2", ok: false },
      ],
    });
    assert.equal(incompleto.ok, false);
    if (!incompleto.ok) assert.match(incompleto.mensagem, /Faltam 1/);
    const sem = avaliarChecklist({ exigir: true, procedimentoId: null, itens: [] });
    assert.equal(sem.ok, false);
    if (!sem.ok) assert.match(sem.mensagem, /não tem checklist/);
    assert.equal(avaliarChecklist({ exigir: true, itens: [{ ok: false }], laudoRespostas: [{ id: "a" }] }).ok, true);
    assert.equal(avaliarChecklist({ exigir: true, itens: [{ ok: true }] }).ok, true);
  });

  it("OS aberta bloqueia outra geração", () => {
    assert.equal(
      decisaoGeracao({
        planoAtivo: true,
        itemAtivo: true,
        suspenso: false,
        dataProgramada: "2026-03-01",
        hoje: "2026-03-20",
        osAberta: true,
        aguardandoLaudo: false,
        jaTemOsNestaData: false,
      }),
      "BLOQUEAR",
    );
    assert.equal(
      decisaoGeracao({
        planoAtivo: false,
        itemAtivo: true,
        suspenso: false,
        dataProgramada: "2026-03-01",
        hoje: "2026-03-20",
        osAberta: false,
        aguardandoLaudo: false,
        jaTemOsNestaData: false,
      }),
      "PULAR",
    );
  });

  it("técnico não programa; gestor, engenheiro e admin programam", () => {
    assert.equal(podeProgramarPlano("TECNICO"), false);
    assert.equal(podeProgramarPlano("TECNICO_RESTRITO"), false);
    assert.equal(podeProgramarPlano("AUDITORIA"), false);
    assert.equal(podeProgramarPlano("SOLICITANTE"), false);
    assert.equal(podeProgramarPlano("GESTOR"), true);
    assert.equal(podeProgramarPlano("ENGENHEIRO"), true);
    assert.equal(podeProgramarPlano("ADMIN"), true);
  });

  it("log guarda de → para", () => {
    const alt = diffCampos({ descricao: "A", oficina: "Elétrica" }, { descricao: "B", oficina: "Elétrica" }, ["descricao", "oficina"]);
    assert.deepEqual(alt, [{ campo: "descricao", de: "A", para: "B" }]);
  });

  it("obrigatórios voltam junto ao campo", () => {
    const c = camposObrigatoriosPlano({ descricao: "  " });
    assert.ok(c.descricao && c.abrangencia && c.oficina && c.tipoAtividade && c.responsavelId && c.periodicidadeValor);
  });
});

describe("bases lidas dos lançamentos e ronda", () => {
  it("mão de obra, solução e serviço externo saem do último lançamento", () => {
    const b = basesDosLancamentos({
      abertura: "2026-03-01",
      fechamento: "2026-03-20",
      dataPrevistaOriginal: "2026-03-01",
      itens: [
        { tipo: "MAO_DE_OBRA", meta: { termino: "2026-03-18" } },
        { tipo: "MAO_DE_OBRA", meta: { termino: "2026-03-19" } },
        { tipo: "OUTROS_DIRETOS", meta: { kind: "OCORRENCIA", dataSolucao: "2026-03-17" } },
      ],
      atendimentos: [{ status: "LIBERADO", conferenciaEm: "2026-03-18", retornadoEm: "2026-03-10" }],
      laudos: [{ resultado: "APROVADO", dataExecucao: "2026-03-15" }],
    });
    assert.equal(b.dataMaoDeObra, "2026-03-19");
    assert.equal(b.dataSolucaoOcorrencia, "2026-03-17");
    assert.equal(b.dataServicoExterno, "2026-03-18");
    assert.equal(b.dataExecucaoCalibracao, "2026-03-15");
  });

  it("transferência: equipamento sai no setor atual; ronda fotografa o setor da geração", () => {
    const r = resolverRonda({
      setorOsId: "uti",
      setores: [
        { id: "uti", nome: "UTI" },
        { id: "cc", nome: "CC" },
      ],
      equipamentos: [
        { id: "e1", tag: "ZZTESTE-01", nome: "ZZTESTE Bomba", setorId: "uti", situacao: "ATIVO" },
        { id: "e2", tag: "ZZTESTE-02", nome: "ZZTESTE Foco", setorId: "cc", situacao: "ATIVO" },
      ],
      filtroSetores: "SETOR_DA_OS",
      filtroEquipamentos: "TODOS",
      setoresSelecionados: [],
      equipamentosSelecionados: [],
    });
    assert.deepEqual(r.setores.map((s) => s.id), ["uti"]);
    assert.deepEqual(r.equipamentos.map((e) => e.id), ["e1"]);
  });
});
