/**
 * Ciclo dos planos novos sobre um estado em memória.
 * A persistência (Prisma) só aplica o estado devolvido por estas funções.
 */
import {
  atrasoDias,
  ajustarDataEspecial,
  basesDosLancamentos,
  cmpData,
  decisaoGeracao,
  equipamentoSuspenso,
  laudoAprovado,
  mensagemReaberturaBloqueada,
  projetarProxima,
  proximaSerieEnquantoAberta,
  resolverRonda,
  somarPeriodicidade,
  tipoOsDoPlano,
  type BasesEvento,
  type FeriadoRef,
  type MetaItemOs,
  type ParametroProxima,
  type RegraEspecial,
  type StatusOcorrencia,
  type Unidade,
} from "./regras";

export type PlanoF = {
  id: string;
  estabelecimentoId: string;
  codigo: number;
  descricao: string;
  status: "ATIVO" | "PAUSADO" | "INATIVO";
  abrangencia: "EQUIPAMENTOS" | "SETORES" | "RONDA";
  tipoAtividade: string;
  oficina: string;
  prioridade: string;
  responsavelId: string | null;
  procedimentoId: string | null;
  contratoId: string | null;
  fornecedorServicoExternoId: string | null;
  ocorrenciaPadrao: string | null;
  causaPadrao: string | null;
  pendenciaPadrao: string | null;
  observacao: string | null;
  exigirChecklist: boolean;
  abrirComoExterna: boolean;
  usaPeriodicidadeTempo: boolean;
  periodicidadeValor: number | null;
  periodicidadeUnidade: Unidade | null;
  parametroProxima: ParametroProxima;
  regraSabado: RegraEspecial;
  regraDomingo: RegraEspecial;
  regraFeriado: RegraEspecial;
  usarFechamentoQualquerOs: boolean;
  notificarDiasAntes: number | null;
  rondaSetores: "TODOS" | "SETOR_DA_OS" | "SELECIONADOS" | null;
  rondaEquipamentos: "TODOS" | "SETOR_DA_OS" | "SELECIONADOS" | null;
  setoresSelecionados: string[];
  equipamentosSelecionados: string[];
};

export type ItemF = {
  id: string;
  planoId: string;
  equipamentoId: string | null;
  setorId: string | null;
  procedimentoId: string | null;
  proximaData: string | null;
  proximaDataOriginal: string | null;
  osAbertaId: string | null;
  ativo: boolean;
  suspenso: boolean;
};

export type OcF = {
  id: string;
  planoId: string;
  itemId: string;
  dataPrevistaOriginal: string;
  dataProgramada: string;
  status: StatusOcorrencia;
  osId: string | null;
  antecipada: boolean;
  realizadaEm: string | null;
  resultado: string | null;
  atrasoDias: number;
  rondaSnapshot: unknown;
};

export type OsF = {
  id: string;
  numero: number;
  codigo: string;
  planoId: string;
  itemId: string;
  status: "ABERTA" | "NAO_ATRIBUIDA" | "CONCLUIDA" | "CANCELADA" | "EM_ANDAMENTO" | "AGUARDANDO";
  equipamentoId: string | null;
  setorId: string | null;
  tipo: string;
  abertura: string;
  fechamento: string | null;
  geradaPeloSistema: boolean;
  exigirChecklist: boolean;
  procedimentoId: string | null;
  logAbertura: string;
  observacao: string;
  antecipada: boolean;
  contratoId: string | null;
  fornecedorServicoExternoId: string | null;
  pendencia: string | null;
  oficina: string;
  prioridade: string;
  responsavelId: string | null;
};

export type EquipF = { id: string; tag: string; nome: string; setorId: string; situacao: string };
export type SetorF = { id: string; nome: string };

export type LogF = {
  planoId: string;
  itemId: string | null;
  usuarioId: string | null;
  tipo: string;
  tabela: "PLANO" | "ITEM";
  alteracoes: Array<{ campo: string; de: unknown; para: unknown }>;
};

export type EstadoFluxo = {
  hoje: string;
  seed: number;
  seqOs: number;
  planos: PlanoF[];
  itens: ItemF[];
  ocorrencias: OcF[];
  os: OsF[];
  feriados: FeriadoRef[];
  equipamentos: EquipF[];
  setores: SetorF[];
  logs: LogF[];
};

export type LancamentosOs = {
  itens?: Array<{ tipo?: string; meta?: MetaItemOs | null }>;
  atendimentos?: Array<{ status?: string; conferenciaEm?: string | null; retornadoEm?: string | null }>;
  laudos?: Array<{ dataExecucao?: string | null; resultado?: string | null }>;
};

const ABERTA = new Set(["ABERTA", "NAO_ATRIBUIDA", "EM_ANDAMENTO", "AGUARDANDO"]);

export function clonar<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function nid(e: EstadoFluxo, p: string): string {
  e.seed += 1;
  return `${p}-${e.seed}`;
}

function regrasDe(p: PlanoF) {
  return { sabado: p.regraSabado, domingo: p.regraDomingo, feriado: p.regraFeriado };
}

function planoDe(e: EstadoFluxo, id: string): PlanoF {
  const p = e.planos.find((x) => x.id === id);
  if (!p) throw new Error("Plano não encontrado");
  return p;
}

function log(
  e: EstadoFluxo,
  planoId: string,
  tipo: string,
  alteracoes: LogF["alteracoes"],
  itemId: string | null = null,
  usuarioId: string | null = null,
  tabela: "PLANO" | "ITEM" = "PLANO",
) {
  e.logs.push({ planoId, itemId, usuarioId, tipo, tabela, alteracoes });
}

function occDoItemNaData(e: EstadoFluxo, itemId: string, original: string): OcF | undefined {
  return e.ocorrencias.find((o) => o.itemId === itemId && o.dataPrevistaOriginal === original);
}

function aguardando(e: EstadoFluxo, itemId: string): boolean {
  return e.ocorrencias.some((o) => o.itemId === itemId && o.status === "AGUARDANDO_LAUDO");
}

function osAbertaDoItem(e: EstadoFluxo, item: ItemF): OsF | undefined {
  if (!item.osAbertaId) return undefined;
  const os = e.os.find((o) => o.id === item.osAbertaId);
  if (!os || !ABERTA.has(os.status)) return undefined;
  return os;
}

function sincronizarSuspensao(e: EstadoFluxo, item: ItemF) {
  if (!item.equipamentoId) return;
  const eq = e.equipamentos.find((x) => x.id === item.equipamentoId);
  const sus = equipamentoSuspenso(eq?.situacao);
  if (sus && !item.suspenso) item.suspenso = true;
  if (!sus && item.suspenso && eq && !equipamentoSuspenso(eq.situacao)) {
    /* suspenso manual (RN09) só liga; desliga quando o equipamento volta a ativo */
    item.suspenso = false;
  }
}

function textoObs(p: PlanoF): string {
  const partes = [p.observacao, p.ocorrenciaPadrao && `Ocorrência: ${p.ocorrenciaPadrao}`, p.causaPadrao && `Causa: ${p.causaPadrao}`]
    .filter(Boolean);
  if (p.abrirComoExterna) {
    partes.push("OS aberta como externa");
    if (p.fornecedorServicoExternoId) partes.push(`Fornecedor: ${p.fornecedorServicoExternoId}`);
    if (p.contratoId) partes.push(`Contrato: ${p.contratoId}`);
  }
  return partes.join("\n");
}

function abrirOs(
  e: EstadoFluxo,
  item: ItemF,
  original: string,
  programada: string,
  antecipada: boolean,
  usuarioId: string | null,
): OsF {
  const p = planoDe(e, item.planoId);
  const eq = item.equipamentoId ? e.equipamentos.find((x) => x.id === item.equipamentoId) : undefined;
  const setorId = item.setorId ?? eq?.setorId ?? null;
  e.seqOs += 1;
  const numero = e.seqOs;
  const os: OsF = {
    id: nid(e, "os"),
    numero,
    codigo: `OS-${String(numero).padStart(5, "0")}`,
    planoId: p.id,
    itemId: item.id,
    status: p.responsavelId ? "ABERTA" : "NAO_ATRIBUIDA",
    equipamentoId: p.abrangencia === "EQUIPAMENTOS" ? item.equipamentoId : null,
    setorId,
    tipo: tipoOsDoPlano(p.tipoAtividade),
    abertura: e.hoje,
    fechamento: null,
    geradaPeloSistema: true,
    exigirChecklist: p.exigirChecklist,
    procedimentoId: item.procedimentoId ?? p.procedimentoId,
    logAbertura: `Gerada pelo sistema — Plano ${p.codigo} ${p.descricao}`,
    observacao: textoObs(p),
    antecipada,
    contratoId: p.contratoId,
    fornecedorServicoExternoId: p.abrirComoExterna ? p.fornecedorServicoExternoId : null,
    pendencia: p.pendenciaPadrao,
    oficina: p.oficina,
    prioridade: p.prioridade,
    responsavelId: p.responsavelId,
  };
  e.os.push(os);
  let oc = occDoItemNaData(e, item.id, original);
  const atraso = atrasoDias(original, e.hoje);
  let snap: unknown = null;
  if (p.abrangencia === "RONDA" && setorId) {
    snap = resolverRonda({
      setorOsId: setorId,
      setores: e.setores,
      equipamentos: e.equipamentos,
      filtroSetores: p.rondaSetores ?? "TODOS",
      filtroEquipamentos: p.rondaEquipamentos ?? "TODOS",
      setoresSelecionados: p.setoresSelecionados,
      equipamentosSelecionados: p.equipamentosSelecionados,
    });
  }
  if (!oc) {
    oc = {
      id: nid(e, "oc"),
      planoId: p.id,
      itemId: item.id,
      dataPrevistaOriginal: original,
      dataProgramada: programada,
      status: "OS_ABERTA",
      osId: os.id,
      antecipada,
      realizadaEm: null,
      resultado: null,
      atrasoDias: atraso,
      rondaSnapshot: snap,
    };
    e.ocorrencias.push(oc);
  } else {
    oc.status = "OS_ABERTA";
    oc.osId = os.id;
    oc.antecipada = antecipada;
    oc.atrasoDias = atraso;
    oc.dataProgramada = programada;
    oc.rondaSnapshot = snap ?? oc.rondaSnapshot;
  }
  item.osAbertaId = os.id;
  item.proximaData = programada;
  item.proximaDataOriginal = original;
  log(
    e,
    p.id,
    antecipada ? "ANTECIPACAO" : "GERACAO_OS",
    [{ campo: "os", de: null, para: os.codigo }],
    item.id,
    usuarioId,
    "ITEM",
  );
  return os;
}

export function gerarDia(estado: EstadoFluxo, usuarioId: string | null = null): { estado: EstadoFluxo; criadas: string[] } {
  const e = clonar(estado);
  const criadas: string[] = [];
  for (const item of e.itens) {
    if (!item.ativo) continue;
    const p = e.planos.find((x) => x.id === item.planoId);
    if (!p) continue;
    sincronizarSuspensao(e, item);
    const osAberta = osAbertaDoItem(e, item);
    if (osAberta && p.parametroProxima === "PADRAO" && p.usaPeriodicidadeTempo && p.periodicidadeValor && p.periodicidadeUnidade) {
      const ocAberta = e.ocorrencias.find((o) => o.osId === osAberta.id);
      if (ocAberta) {
        const prox = proximaSerieEnquantoAberta({
          dataPrevistaOriginal: ocAberta.dataPrevistaOriginal,
          valor: p.periodicidadeValor,
          unidade: p.periodicidadeUnidade,
          regras: regrasDe(p),
          feriados: e.feriados,
          hoje: e.hoje,
        });
        if (prox && !occDoItemNaData(e, item.id, prox.dataPrevistaOriginal)) {
          e.ocorrencias.push({
            id: nid(e, "oc"),
            planoId: p.id,
            itemId: item.id,
            dataPrevistaOriginal: prox.dataPrevistaOriginal,
            dataProgramada: prox.dataProgramada,
            status: "BLOQUEADA",
            osId: null,
            antecipada: false,
            realizadaEm: null,
            resultado: null,
            atrasoDias: atrasoDias(prox.dataPrevistaOriginal, e.hoje),
            rondaSnapshot: null,
          });
        }
      }
    }
    const original = item.proximaDataOriginal ?? item.proximaData;
    const programada = item.proximaData;
    const oc = original ? occDoItemNaData(e, item.id, original) : undefined;
    const decisao = decisaoGeracao({
      planoAtivo: p.status === "ATIVO",
      itemAtivo: item.ativo,
      suspenso: item.suspenso,
      dataProgramada: programada,
      hoje: e.hoje,
      osAberta: Boolean(osAberta),
      aguardandoLaudo: aguardando(e, item.id),
      jaTemOsNestaData: Boolean(oc?.osId),
    });
    if (decisao !== "ABRIR" || !original || !programada) continue;
    const os = abrirOs(e, item, original, programada, false, usuarioId);
    criadas.push(os.id);
  }
  return { estado: e, criadas };
}

function programarProxima(
  e: EstadoFluxo,
  item: ItemF,
  oc: OcF,
  modo: "LAUDO" | "CANCELAMENTO" | "REATIVACAO" | "QUALQUER_OS",
  basesExtra: Partial<BasesEvento>,
  lancamentos?: LancamentosOs,
) {
  const p = planoDe(e, item.planoId);
  if (!p.usaPeriodicidadeTempo || !p.periodicidadeValor || !p.periodicidadeUnidade) return;
  const os = oc.osId ? e.os.find((o) => o.id === oc.osId) : undefined;
  const bases = basesDosLancamentos({
    abertura: os?.abertura ?? e.hoje,
    fechamento: os?.fechamento ?? basesExtra.dataFechamento ?? null,
    itens: lancamentos?.itens,
    atendimentos: lancamentos?.atendimentos,
    laudos: lancamentos?.laudos,
    dataPrevistaOriginal: oc.dataPrevistaOriginal,
  });
  const proj = projetarProxima({
    parametro: p.parametroProxima,
    unidade: p.periodicidadeUnidade,
    valor: p.periodicidadeValor,
    bases: { ...bases, ...basesExtra, dataPrevistaOriginal: oc.dataPrevistaOriginal },
    hoje: e.hoje,
    regras: regrasDe(p),
    feriados: e.feriados,
    modo,
  });
  if (!proj) return;
  const existente = occDoItemNaData(e, item.id, proj.dataPrevistaOriginal);
  if (!existente) {
    item.proximaData = proj.dataProgramada;
    item.proximaDataOriginal = proj.dataPrevistaOriginal;
    return;
  }
  item.proximaData = existente.dataProgramada;
  item.proximaDataOriginal = existente.dataPrevistaOriginal;
}

function liberarBloqueadas(e: EstadoFluxo, item: ItemF, usuarioId: string | null) {
  const devidas = e.ocorrencias
    .filter((o) => o.itemId === item.id && o.status === "BLOQUEADA" && !o.osId && cmpData(o.dataProgramada, e.hoje) <= 0)
    .sort((a, b) => cmpData(a.dataProgramada, b.dataProgramada));
  const primeira = devidas[0];
  if (!primeira) return;
  if (osAbertaDoItem(e, item)) return;
  abrirOs(e, item, primeira.dataPrevistaOriginal, primeira.dataProgramada, false, usuarioId);
}

export function fecharOsPlano(
  estado: EstadoFluxo,
  osId: string,
  opts: { usuarioId?: string | null; lancamentos?: LancamentosOs; dataFechamento?: string } = {},
): EstadoFluxo {
  const e = clonar(estado);
  if (opts.dataFechamento) e.hoje = opts.dataFechamento;
  const os = e.os.find((o) => o.id === osId);
  if (!os) return e;
  os.status = "CONCLUIDA";
  os.fechamento = e.hoje;
  const item = e.itens.find((i) => i.id === os.itemId);
  const oc = e.ocorrencias.find((o) => o.osId === os.id);
  if (item && item.osAbertaId === os.id) item.osAbertaId = null;
  const aprovado = (opts.lancamentos?.laudos ?? []).some((l) => laudoAprovado(l.resultado));
  if (oc && item) {
    if (aprovado) {
      oc.status = "REALIZADA";
      oc.realizadaEm = e.hoje;
      oc.resultado = opts.lancamentos?.laudos?.find((l) => laudoAprovado(l.resultado))?.resultado ?? "APROVADO";
      oc.atrasoDias = atrasoDias(oc.dataPrevistaOriginal, e.hoje);
      programarProxima(e, item, oc, "LAUDO", { dataFechamento: e.hoje }, opts.lancamentos);
    } else if (oc.status !== "REALIZADA") {
      oc.status = "AGUARDANDO_LAUDO";
      oc.atrasoDias = atrasoDias(oc.dataPrevistaOriginal, e.hoje);
    }
    liberarBloqueadas(e, item, opts.usuarioId ?? null);
  }
  aplicarQualquerOs(e, os, opts.lancamentos, opts.usuarioId ?? null);
  const gerado = gerarDia(e, opts.usuarioId ?? null);
  return gerado.estado;
}

function aplicarQualquerOs(e: EstadoFluxo, os: OsF, lancamentos: LancamentosOs | undefined, usuarioId: string | null) {
  for (const p of e.planos) {
    if (!p.usarFechamentoQualquerOs || p.status !== "ATIVO") continue;
    for (const item of e.itens.filter((i) => i.planoId === p.id && i.ativo && !i.suspenso)) {
      if (item.id === os.itemId) continue;
      if (osAbertaDoItem(e, item) || aguardando(e, item.id)) continue;
      const mesmo =
        (p.abrangencia === "EQUIPAMENTOS" && item.equipamentoId && item.equipamentoId === os.equipamentoId) ||
        (p.abrangencia === "SETORES" && item.setorId && item.setorId === os.setorId);
      if (!mesmo) continue;
      const original = item.proximaDataOriginal ?? item.proximaData;
      if (!original || !p.periodicidadeValor || !p.periodicidadeUnidade) continue;
      const ocVirtual: OcF = {
        id: "virtual",
        planoId: p.id,
        itemId: item.id,
        dataPrevistaOriginal: original,
        dataProgramada: item.proximaData ?? original,
        status: "PREVISTA",
        osId: os.id,
        antecipada: false,
        realizadaEm: null,
        resultado: null,
        atrasoDias: 0,
        rondaSnapshot: null,
      };
      programarProxima(e, item, ocVirtual, "QUALQUER_OS", { dataFechamento: e.hoje }, lancamentos);
      log(e, p.id, "ALTERACAO", [{ campo: "proximaData", de: original, para: item.proximaData }], item.id, usuarioId, "ITEM");
    }
  }
}

export function aprovarLaudo(
  estado: EstadoFluxo,
  osId: string,
  resultado: string,
  dataExecucao: string,
  usuarioId: string | null = null,
): EstadoFluxo {
  const e = clonar(estado);
  const os = e.os.find((o) => o.id === osId);
  const oc = e.ocorrencias.find((o) => o.osId === osId);
  const item = os ? e.itens.find((i) => i.id === os.itemId) : undefined;
  if (!os || !oc || !item) return e;
  if (!laudoAprovado(resultado)) {
    oc.resultado = resultado;
    if (os.status === "CONCLUIDA" && oc.status !== "REALIZADA") oc.status = "AGUARDANDO_LAUDO";
    return e;
  }
  if (oc.status === "REALIZADA") return e;
  oc.status = "REALIZADA";
  oc.resultado = resultado;
  oc.realizadaEm = dataExecucao.slice(0, 10);
  oc.atrasoDias = atrasoDias(oc.dataPrevistaOriginal, oc.realizadaEm);
  programarProxima(
    e,
    item,
    oc,
    "LAUDO",
    {},
    { laudos: [{ resultado, dataExecucao }] },
  );
  log(e, item.planoId, "ALTERACAO", [{ campo: "proximaData", de: oc.dataPrevistaOriginal, para: item.proximaData }], item.id, usuarioId, "ITEM");
  return gerarDia(e, usuarioId).estado;
}

export function cancelarOsPlano(estado: EstadoFluxo, osId: string, usuarioId: string | null = null): EstadoFluxo {
  const e = clonar(estado);
  const os = e.os.find((o) => o.id === osId);
  if (!os) return e;
  os.status = "CANCELADA";
  os.fechamento = e.hoje;
  const item = e.itens.find((i) => i.id === os.itemId);
  const oc = e.ocorrencias.find((o) => o.osId === os.id);
  if (item && item.osAbertaId === os.id) item.osAbertaId = null;
  if (oc && item) {
    oc.status = "CANCELADA";
    oc.atrasoDias = atrasoDias(oc.dataPrevistaOriginal, e.hoje);
    programarProxima(e, item, oc, "CANCELAMENTO", { dataFechamento: e.hoje });
    log(
      e,
      item.planoId,
      "CANCELAMENTO",
      [{ campo: "status", de: "OS_ABERTA", para: "CANCELADA" }, { campo: "proximaData", de: oc.dataPrevistaOriginal, para: item.proximaData }],
      item.id,
      usuarioId,
      "ITEM",
    );
    liberarBloqueadas(e, item, usuarioId);
  }
  return gerarDia(e, usuarioId).estado;
}

export function reabrirOsPlano(estado: EstadoFluxo, osId: string, usuarioId: string | null = null): { estado: EstadoFluxo; erro?: string } {
  const e = clonar(estado);
  const os = e.os.find((o) => o.id === osId);
  if (!os) return { estado: e, erro: "OS não encontrada" };
  const item = e.itens.find((i) => i.id === os.itemId);
  if (!item) return { estado: e };
  const outra = e.os.find((o) => o.itemId === item.id && o.id !== os.id && ABERTA.has(o.status));
  if (outra) return { estado, erro: mensagemReaberturaBloqueada(outra.codigo) };
  if (item.equipamentoId) {
    const eq = e.equipamentos.find((x) => x.id === item.equipamentoId);
    if (equipamentoSuspenso(eq?.situacao)) {
      return { estado, erro: "Não é possível reabrir: equipamento inativo ou arquivado" };
    }
  }
  const seguinteAberta = e.ocorrencias.find(
    (o) => o.itemId === item.id && o.osId && o.osId !== os.id && e.os.some((x) => x.id === o.osId && ABERTA.has(x.status)),
  );
  if (seguinteAberta) {
    const osSeg = e.os.find((o) => o.id === seguinteAberta.osId);
    return { estado, erro: mensagemReaberturaBloqueada(osSeg?.codigo ?? seguinteAberta.osId ?? "") };
  }
  os.status = os.status === "NAO_ATRIBUIDA" ? "NAO_ATRIBUIDA" : "ABERTA";
  if (!ABERTA.has(os.status)) os.status = "ABERTA";
  os.fechamento = null;
  const oc = e.ocorrencias.find((o) => o.osId === os.id);
  if (oc) {
    oc.status = "OS_ABERTA";
    oc.realizadaEm = null;
    oc.resultado = null;
  }
  item.osAbertaId = os.id;
  if (oc) {
    item.proximaData = oc.dataProgramada;
    item.proximaDataOriginal = oc.dataPrevistaOriginal;
  }
  e.ocorrencias = e.ocorrencias.filter((o) => {
    if (o.itemId !== item.id || o.id === oc?.id) return true;
    if (o.status === "PREVISTA" && !o.osId && oc && cmpData(o.dataPrevistaOriginal, oc.dataPrevistaOriginal) > 0) return false;
    return true;
  });
  log(e, item.planoId, "REABERTURA", [{ campo: "status", de: "REALIZADA", para: "OS_ABERTA" }], item.id, usuarioId, "ITEM");
  return { estado: e };
}

export function anteciparItem(estado: EstadoFluxo, itemId: string, usuarioId: string | null = null): { estado: EstadoFluxo; erro?: string; osId?: string } {
  const e = clonar(estado);
  const item = e.itens.find((i) => i.id === itemId);
  if (!item || !item.ativo) return { estado, erro: "Item não encontrado" };
  const p = planoDe(e, item.planoId);
  if (p.status !== "ATIVO") return { estado, erro: "Plano não está ativo" };
  sincronizarSuspensao(e, item);
  if (item.suspenso) return { estado, erro: "Item suspenso" };
  if (osAbertaDoItem(e, item) || aguardando(e, item.id)) {
    return { estado, erro: "O item já tem OS aberta deste plano" };
  }
  const original = item.proximaDataOriginal ?? item.proximaData;
  const programada = item.proximaData;
  if (!original || !programada) return { estado, erro: "Item sem próxima data" };
  const os = abrirOs(e, item, original, programada, true, usuarioId);
  return { estado: e, osId: os.id };
}

export function reativarDatas(estado: EstadoFluxo, planoId: string): EstadoFluxo {
  const e = clonar(estado);
  const p = planoDe(e, planoId);
  if (!p.usaPeriodicidadeTempo || !p.periodicidadeValor || !p.periodicidadeUnidade) return e;
  for (const item of e.itens.filter((i) => i.planoId === planoId && i.ativo)) {
    if (!item.proximaData || cmpData(item.proximaData, e.hoje) >= 0) continue;
    if (p.parametroProxima === "PADRAO") {
      const original = item.proximaDataOriginal ?? item.proximaData;
      let cursor = original;
      let guard = 0;
      let proj = ajustarDataEspecial(cursor, regrasDe(p), e.feriados);
      while (cmpData(proj.dataProgramada, e.hoje) < 0 && guard < 480) {
        cursor = somarPeriodicidade(cursor, p.periodicidadeValor, p.periodicidadeUnidade);
        proj = ajustarDataEspecial(cursor, regrasDe(p), e.feriados);
        guard++;
      }
      item.proximaDataOriginal = proj.dataPrevistaOriginal;
      item.proximaData = proj.dataProgramada;
    } else {
      const proj = ajustarDataEspecial(e.hoje, regrasDe(p), e.feriados);
      item.proximaDataOriginal = proj.dataPrevistaOriginal;
      item.proximaData = proj.dataProgramada;
    }
  }
  return e;
}
