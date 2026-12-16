/**
 * Regras puras dos planos de manutenção (datas civis YYYY-MM-DD, fuso indiferente).
 * A decisão de 16/12/2026 prevalece: a próxima data só é calculada com laudo aprovado.
 * Cancelamento (RN27) continua programando a próxima.
 */
import { dataCivilDeData, dataCivilDeInstante } from "@aion/shared";

export const PERFIS_PROGRAMAM = ["ADMIN", "GESTOR", "ENGENHEIRO"] as const;

export type Unidade = "DIA" | "SEMANA" | "MES" | "ANO";
export type ParametroProxima =
  | "PADRAO"
  | "DATA_ABERTURA"
  | "CONCLUSAO_SERVICO_EXTERNO"
  | "EXECUCAO_CALIBRACAO"
  | "DATA_FECHAMENTO"
  | "DATA_MAO_DE_OBRA"
  | "SOLUCAO_OCORRENCIA"
  | "ABERTURA_ULTIMO_DIA_MES";
export type RegraEspecial = "ABRIR" | "ADIAR" | "ANTECIPAR";
export type StatusOcorrencia =
  | "PREVISTA"
  | "OS_ABERTA"
  | "REALIZADA"
  | "CANCELADA"
  | "NAO_REALIZADA"
  | "BLOQUEADA"
  | "AGUARDANDO_LAUDO";

export type RegrasEspeciais = { sabado: RegraEspecial; domingo: RegraEspecial; feriado: RegraEspecial };

export type FeriadoRef = { data: string; nome: string; repeteAnualmente: boolean; ativo: boolean };

const RESULTADOS_OK = new Set(["APROVADO", "APROVADO_COM_RESSALVAS"]);

export function laudoAprovado(resultado?: string | null): boolean {
  return RESULTADOS_OK.has(String(resultado ?? ""));
}

export function podeProgramarPlano(perfil?: string | null): boolean {
  return PERFIS_PROGRAMAM.includes((perfil ?? "") as (typeof PERFIS_PROGRAMAM)[number]);
}

export function isoHoje(agora: Date = new Date()): string {
  return dataCivilDeInstante(agora) ?? agora.toISOString().slice(0, 10);
}

export function isoDeGravado(v: Date | string | null | undefined): string | null {
  return dataCivilDeData(v);
}

export function partes(iso: string): { y: number; m: number; d: number } {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { y, m, d };
}

export function formatarIso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function diasNoMes(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addDias(iso: string, n: number): string {
  const { y, m, d } = partes(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Soma meses/anos preservando o dia; se o dia não existe, usa o último do mês. */
export function addMeses(iso: string, meses: number): string {
  const { y, m, d } = partes(iso);
  const total = y * 12 + (m - 1) + meses;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const nd = Math.min(d, diasNoMes(ny, nm));
  return formatarIso(ny, nm, nd);
}

export function ultimoDiaDoMes(iso: string): string {
  const { y, m } = partes(iso);
  return formatarIso(y, m, diasNoMes(y, m));
}

export function somarPeriodicidade(iso: string, valor: number, unidade: Unidade): string {
  if (valor < 1) throw new Error("Periodicidade inválida");
  if (unidade === "DIA") return addDias(iso, valor);
  if (unidade === "SEMANA") return addDias(iso, valor * 7);
  if (unidade === "MES") return addMeses(iso, valor);
  return addMeses(iso, valor * 12);
}

export function cmpData(a: string, b: string): number {
  const x = a.slice(0, 10);
  const y = b.slice(0, 10);
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
}

export function diaSemana(iso: string): number {
  const { y, m, d } = partes(iso);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function feriadoCasa(data: string, feriados: FeriadoRef[]): FeriadoRef | null {
  const dia = data.slice(0, 10);
  const md = dia.slice(5);
  for (const f of feriados) {
    if (!f.ativo) continue;
    const fd = f.data.slice(0, 10);
    if (fd === dia) return f;
    if (f.repeteAnualmente && fd.slice(5) === md) return f;
  }
  return null;
}

/**
 * Sábado, domingo e feriado. Feriado prevalece.
 * Repete no máximo 10 vezes; se ainda cair em data especial, mantém a data calculada original.
 */
export function ajustarDataEspecial(
  data: string,
  regras: RegrasEspeciais,
  feriados: FeriadoRef[],
): { dataPrevistaOriginal: string; dataProgramada: string } {
  const original = data.slice(0, 10);
  let atual = original;
  for (let i = 0; i < 10; i++) {
    const feriado = feriadoCasa(atual, feriados);
    const dow = diaSemana(atual);
    const tipo = feriado ? "FERIADO" : dow === 6 ? "SABADO" : dow === 0 ? "DOMINGO" : null;
    if (!tipo) return { dataPrevistaOriginal: original, dataProgramada: atual };
    const regra = tipo === "FERIADO" ? regras.feriado : tipo === "SABADO" ? regras.sabado : regras.domingo;
    if (regra === "ABRIR") return { dataPrevistaOriginal: original, dataProgramada: atual };
    atual = addDias(atual, regra === "ADIAR" ? 1 : -1);
  }
  return { dataPrevistaOriginal: original, dataProgramada: original };
}

export type BasesEvento = {
  dataPrevistaOriginal: string;
  dataAbertura?: string | null;
  dataFechamento?: string | null;
  dataServicoExterno?: string | null;
  dataExecucaoCalibracao?: string | null;
  dataMaoDeObra?: string | null;
  dataSolucaoOcorrencia?: string | null;
};

export function dataBaseDoParametro(parametro: ParametroProxima, bases: BasesEvento): string | null {
  const fechamento = bases.dataFechamento ?? null;
  switch (parametro) {
    case "PADRAO":
      return bases.dataPrevistaOriginal;
    case "DATA_ABERTURA":
    case "ABERTURA_ULTIMO_DIA_MES":
      return bases.dataAbertura ?? null;
    case "CONCLUSAO_SERVICO_EXTERNO":
      return bases.dataServicoExterno ?? fechamento;
    case "EXECUCAO_CALIBRACAO":
      return bases.dataExecucaoCalibracao ?? fechamento;
    case "DATA_FECHAMENTO":
      return fechamento;
    case "DATA_MAO_DE_OBRA":
      return bases.dataMaoDeObra ?? fechamento;
    case "SOLUCAO_OCORRENCIA":
      return bases.dataSolucaoOcorrencia ?? fechamento;
    default:
      return null;
  }
}

export type ModoProjecao = "LAUDO" | "CANCELAMENTO" | "REATIVACAO" | "QUALQUER_OS";

/**
 * Próxima data civil antes e depois das datas especiais.
 * Padrão (D5): âncora = data prevista original + periodicidade; se cair no passado, soma períodos até hoje ou depois.
 * Cancelamento (RN27): se o resultado for ≤ hoje, a próxima é hoje.
 * Reativação (RN02): Padrão vai para a próxima da série que não está no passado; os demais parâmetros, para hoje.
 */
export function projetarProxima(opts: {
  parametro: ParametroProxima;
  unidade: Unidade;
  valor: number;
  bases: BasesEvento;
  hoje: string;
  regras: RegrasEspeciais;
  feriados: FeriadoRef[];
  modo: ModoProjecao;
}): { dataPrevistaOriginal: string; dataProgramada: string } | null {
  if (opts.parametro === "ABERTURA_ULTIMO_DIA_MES" && opts.unidade !== "MES" && opts.unidade !== "ANO") {
    return null;
  }
  const base = dataBaseDoParametro(opts.parametro, opts.bases);
  if (!base) return null;

  const passo = (origem: string) => {
    let original = somarPeriodicidade(origem, opts.valor, opts.unidade);
    if (opts.parametro === "ABERTURA_ULTIMO_DIA_MES") original = ultimoDiaDoMes(original);
    return ajustarDataEspecial(original, opts.regras, opts.feriados);
  };

  if (opts.parametro === "PADRAO" && opts.modo !== "CANCELAMENTO") {
    let cursor = base;
    let proj = passo(cursor);
    let guard = 0;
    while (cmpData(proj.dataProgramada, opts.hoje) < 0 && guard < 480) {
      cursor = proj.dataPrevistaOriginal;
      proj = passo(cursor);
      guard++;
    }
    return proj;
  }

  let proj = passo(base);
  if (opts.modo === "CANCELAMENTO" && cmpData(proj.dataProgramada, opts.hoje) <= 0) {
    proj = ajustarDataEspecial(opts.hoje, opts.regras, opts.feriados);
  }
  if ((opts.modo === "REATIVACAO" || opts.modo === "QUALQUER_OS") && opts.parametro !== "PADRAO") {
    if (cmpData(proj.dataProgramada, opts.hoje) < 0) {
      proj = ajustarDataEspecial(opts.hoje, opts.regras, opts.feriados);
    }
  }
  return proj;
}

export function previaDatas(opts: {
  inicio: string;
  quantidade: number;
  unidade: Unidade;
  valor: number;
  parametro: ParametroProxima;
  regras: RegrasEspeciais;
  feriados: FeriadoRef[];
}): Array<{ dataPrevistaOriginal: string; dataProgramada: string }> {
  const out: Array<{ dataPrevistaOriginal: string; dataProgramada: string }> = [];
  if (opts.quantidade <= 0) return out;
  // A 1ª data é a próxima já gravada, só ajustada por sábado, domingo ou feriado.
  const primeira = ajustarDataEspecial(opts.inicio.slice(0, 10), opts.regras, opts.feriados);
  out.push(primeira);
  let cursor = primeira.dataPrevistaOriginal;
  for (let i = 1; i < opts.quantidade; i++) {
    let original = somarPeriodicidade(cursor, opts.valor, opts.unidade);
    if (opts.parametro === "ABERTURA_ULTIMO_DIA_MES" && (opts.unidade === "MES" || opts.unidade === "ANO")) {
      original = ultimoDiaDoMes(original);
    }
    const aj = ajustarDataEspecial(original, opts.regras, opts.feriados);
    out.push(aj);
    cursor = aj.dataPrevistaOriginal;
  }
  return out;
}

export function atrasoDias(original: string, referencia: string): number {
  const a = partes(original);
  const b = partes(referencia);
  const ms = Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d);
  return Math.max(0, Math.round(ms / 86400000));
}

export type ItemChecklist = { id?: string; label?: string; ok?: boolean | null };

/** RN29. Itens com ok !== true contam como faltantes. Laudo com respostas dispensa o checklist. */
export function avaliarChecklist(opts: {
  exigir: boolean;
  procedimentoId?: string | null;
  itens?: ItemChecklist[] | null;
  laudoRespostas?: unknown;
}): { ok: true } | { ok: false; mensagem: string; faltam: number } {
  if (!opts.exigir) return { ok: true };
  const respostas = Array.isArray(opts.laudoRespostas) ? opts.laudoRespostas : [];
  if (respostas.length > 0) return { ok: true };
  const itens = Array.isArray(opts.itens) ? opts.itens : [];
  if (itens.length === 0) {
    return { ok: false, faltam: 0, mensagem: "O plano exige checklist, mas a OS não tem checklist" };
  }
  const faltam = itens.filter((i) => i.ok !== true).length;
  if (faltam > 0) {
    return { ok: false, faltam, mensagem: `Faltam ${faltam} itens do checklist` };
  }
  return { ok: true };
}

export type OcorrenciaQuadro = {
  planoId: string;
  dataPrevistaOriginal: string;
  status: StatusOcorrencia | string;
  realizadaEm?: string | null;
};

export type CelulaPrevisto = {
  P: number;
  R: number;
  percentual: number | null;
  percentualNoPrazo: number | null;
  abaixo: boolean | null;
};

/** RN31 + decisão 16/12: realizada só com laudo aprovado (status REALIZADA), no mês previsto. */
export function celulaPrevisto(
  ocorrencias: OcorrenciaQuadro[],
  ano: number,
  mes: number,
  indiceDesejado = 100,
): CelulaPrevisto {
  const prefix = `${ano}-${String(mes).padStart(2, "0")}`;
  const doMes = ocorrencias.filter((o) => o.dataPrevistaOriginal.slice(0, 7) === prefix);
  const P = doMes.length;
  const realizadas = doMes.filter((o) => o.status === "REALIZADA");
  const R = realizadas.length;
  if (P === 0) {
    return { P: 0, R: 0, percentual: null, percentualNoPrazo: null, abaixo: null };
  }
  const noPrazo = realizadas.filter((o) => {
    const em = o.realizadaEm?.slice(0, 10);
    return Boolean(em && cmpData(em, o.dataPrevistaOriginal) <= 0);
  }).length;
  const percentual = (R / P) * 100;
  const percentualNoPrazo = (noPrazo / P) * 100;
  return {
    P,
    R,
    percentual,
    percentualNoPrazo,
    abaixo: percentual < indiceDesejado,
  };
}

export function rotuloCelula(cel: CelulaPrevisto): { p: string; r: string; pct: string } {
  if (cel.P === 0) return { p: "0", r: "0", pct: "—" };
  return {
    p: String(cel.P),
    r: String(cel.R),
    pct: `${Math.round(cel.percentual ?? 0)}%`,
  };
}

export function rotuloSituacaoItem(opts: {
  suspenso: boolean;
  bloqueada: boolean;
  aguardandoLaudo: boolean;
  osAberta: boolean;
  dataProgramada: string | null;
  hoje: string;
  notificarDiasAntes: number | null;
}): string {
  if (opts.suspenso) return "Suspenso";
  if (opts.bloqueada) return "Bloqueada";
  if (opts.aguardandoLaudo) return "Fechada – aguardando laudo";
  if (opts.osAberta && opts.dataProgramada && cmpData(opts.dataProgramada, opts.hoje) < 0) return "Atrasada";
  if (!opts.osAberta && opts.dataProgramada && cmpData(opts.dataProgramada, opts.hoje) < 0) return "Atrasada";
  if (opts.dataProgramada && opts.notificarDiasAntes != null && opts.notificarDiasAntes >= 0) {
    const inicio = addDias(opts.dataProgramada, -opts.notificarDiasAntes);
    if (cmpData(opts.hoje, inicio) >= 0 && cmpData(opts.hoje, opts.dataProgramada) <= 0) return "A vencer";
  }
  return "No prazo";
}

export function dentroDaJanelaAviso(proxima: string, hoje: string, dias: number | null): boolean {
  if (dias == null || dias < 0) return false;
  const inicio = addDias(proxima, -dias);
  return cmpData(hoje, inicio) >= 0 && cmpData(hoje, proxima) >= 0 && cmpData(hoje, proxima) <= 0;
}

export function resumirPeriodicidade(valor?: number | null, unidade?: Unidade | null): string {
  if (!valor || !unidade) return "—";
  const u = unidade === "DIA" ? "D" : unidade === "SEMANA" ? "S" : unidade === "MES" ? "M" : "A";
  return `${valor}${u}`;
}

export function tipoOsDoPlano(tipoAtividade: string): "PREVENTIVA" | "CALIBRACAO" | "TSE" | "QUALIFICACAO" {
  if (tipoAtividade === "CALIBRACAO" || tipoAtividade === "TSE" || tipoAtividade === "QUALIFICACAO") {
    return tipoAtividade;
  }
  return "PREVENTIVA";
}

export function equipamentoSuspenso(situacao?: string | null): boolean {
  return situacao === "INATIVO" || situacao === "ARQUIVADO";
}

export type MetaItemOs = {
  kind?: string;
  dataSolucao?: string;
  termino?: string;
  inicio?: string;
};

/** Datas-base da tabela 5.4 a partir dos lançamentos já gravados na OS. */
export function basesDosLancamentos(input: {
  abertura: string;
  fechamento?: string | null;
  itens?: Array<{ tipo?: string; meta?: MetaItemOs | null }>;
  atendimentos?: Array<{ status?: string; conferenciaEm?: string | null; retornadoEm?: string | null }>;
  laudos?: Array<{ dataExecucao?: string | null; resultado?: string | null }>;
  dataPrevistaOriginal: string;
}): BasesEvento {
  const itens = input.itens ?? [];
  const mao = itens
    .filter((i) => i.tipo === "MAO_DE_OBRA")
    .map((i) => (i.meta?.termino || i.meta?.inicio || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const sols = itens
    .filter((i) => i.meta?.kind === "OCORRENCIA" && i.meta.dataSolucao)
    .map((i) => String(i.meta?.dataSolucao).slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const externos = (input.atendimentos ?? [])
    .filter((a) => a.status === "LIBERADO")
    .map((a) => (a.conferenciaEm || a.retornadoEm || "").slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const laudoOk = (input.laudos ?? []).filter((l) => laudoAprovado(l.resultado) && l.dataExecucao);
  const dataExec = laudoOk.map((l) => String(l.dataExecucao).slice(0, 10)).sort().at(-1) ?? null;
  return {
    dataPrevistaOriginal: input.dataPrevistaOriginal,
    dataAbertura: input.abertura.slice(0, 10),
    dataFechamento: input.fechamento?.slice(0, 10) ?? null,
    dataMaoDeObra: mao.at(-1) ?? null,
    dataSolucaoOcorrencia: sols.at(-1) ?? null,
    dataServicoExterno: externos.at(-1) ?? null,
    dataExecucaoCalibracao: dataExec,
  };
}

export function mensagemReaberturaBloqueada(numero: number | string): string {
  return `Não é possível reabrir: já existe a OS ${numero} aberta deste plano para este item`;
}

export function camposObrigatoriosPlano(input: {
  descricao?: string | null;
  abrangencia?: string | null;
  oficina?: string | null;
  tipoAtividade?: string | null;
  responsavelId?: string | null;
  usaPeriodicidadeTempo?: boolean | null;
  periodicidadeValor?: number | null;
  periodicidadeUnidade?: string | null;
  parametroProxima?: string | null;
  rondaSetores?: string | null;
  rondaEquipamentos?: string | null;
}): Record<string, string> {
  const campos: Record<string, string> = {};
  if (!input.descricao?.trim()) campos.descricao = "Informe a descrição";
  if (!input.abrangencia) campos.abrangencia = "Informe a abrangência";
  if (!input.oficina?.trim()) campos.oficina = "Informe a oficina";
  if (!input.tipoAtividade) campos.tipoAtividade = "Informe o tipo de atividade";
  if (!input.responsavelId) campos.responsavelId = "Informe o responsável";
  const usaTempo = input.usaPeriodicidadeTempo !== false;
  if (usaTempo) {
    if (!input.periodicidadeValor || input.periodicidadeValor < 1) {
      campos.periodicidadeValor = "Informe a periodicidade";
    }
    if (!input.periodicidadeUnidade) campos.periodicidadeUnidade = "Informe a unidade";
  }
  if (
    input.parametroProxima === "ABERTURA_ULTIMO_DIA_MES" &&
    input.periodicidadeUnidade &&
    input.periodicidadeUnidade !== "MES" &&
    input.periodicidadeUnidade !== "ANO"
  ) {
    campos.parametroProxima = "Data de Abertura (para Último Dia do Mês) só vale com unidade Mês ou Ano";
  }
  if (input.abrangencia === "RONDA") {
    if (!input.rondaSetores) campos.rondaSetores = "Informe os setores a inspecionar";
    if (!input.rondaEquipamentos) campos.rondaEquipamentos = "Informe os equipamentos a inspecionar";
  }
  return campos;
}

export function diffCampos(
  antes: Record<string, unknown>,
  depois: Record<string, unknown>,
  campos: string[],
): Array<{ campo: string; de: unknown; para: unknown }> {
  const alt: Array<{ campo: string; de: unknown; para: unknown }> = [];
  for (const campo of campos) {
    const a = antes[campo] ?? null;
    const b = depois[campo] ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b)) alt.push({ campo, de: a, para: b });
  }
  return alt;
}

export type AlvoRonda = { id: string; nome: string };
export type EquipRonda = { id: string; tag: string; nome: string; setorId: string; situacao?: string | null };

/** D2: a ronda resolve setores e equipamentos pelo setor atual, na geração. */
export function resolverRonda(opts: {
  setorOsId: string;
  setores: AlvoRonda[];
  equipamentos: EquipRonda[];
  filtroSetores: "TODOS" | "SETOR_DA_OS" | "SELECIONADOS";
  filtroEquipamentos: "TODOS" | "SETOR_DA_OS" | "SELECIONADOS";
  setoresSelecionados: string[];
  equipamentosSelecionados: string[];
}): { setores: AlvoRonda[]; equipamentos: EquipRonda[] } {
  let setores = opts.setores;
  if (opts.filtroSetores === "SETOR_DA_OS") setores = setores.filter((s) => s.id === opts.setorOsId);
  if (opts.filtroSetores === "SELECIONADOS") {
    const ids = new Set(opts.setoresSelecionados);
    setores = setores.filter((s) => ids.has(s.id));
  }
  const setorIds = new Set(setores.map((s) => s.id));
  const ativos = opts.equipamentos.filter((e) => !equipamentoSuspenso(e.situacao));
  let equipamentos = ativos.filter((e) => setorIds.has(e.setorId));
  if (opts.filtroEquipamentos === "SETOR_DA_OS") {
    equipamentos = ativos.filter((e) => e.setorId === opts.setorOsId);
  } else if (opts.filtroEquipamentos === "SELECIONADOS") {
    const ids = new Set(opts.equipamentosSelecionados);
    equipamentos = ativos.filter((e) => ids.has(e.id) && setorIds.has(e.setorId));
  }
  return { setores, equipamentos };
}

export function decisaoGeracao(opts: {
  planoAtivo: boolean;
  itemAtivo: boolean;
  suspenso: boolean;
  dataProgramada: string | null;
  hoje: string;
  osAberta: boolean;
  aguardandoLaudo: boolean;
  jaTemOsNestaData: boolean;
}): "PULAR" | "ABRIR" | "BLOQUEAR" {
  if (!opts.planoAtivo || !opts.itemAtivo || opts.suspenso) return "PULAR";
  if (opts.aguardandoLaudo) return "PULAR";
  if (!opts.dataProgramada || cmpData(opts.dataProgramada, opts.hoje) > 0) return "PULAR";
  if (opts.jaTemOsNestaData) return "PULAR";
  if (opts.osAberta) return "BLOQUEAR";
  return "ABRIR";
}

/** Próxima data da série (Padrão) enquanto a OS atual segue aberta — vira ocorrência BLOQUEADA se já venceu. */
export function proximaSerieEnquantoAberta(opts: {
  dataPrevistaOriginal: string;
  valor: number;
  unidade: Unidade;
  regras: RegrasEspeciais;
  feriados: FeriadoRef[];
  hoje: string;
}): { dataPrevistaOriginal: string; dataProgramada: string } | null {
  const original = somarPeriodicidade(opts.dataPrevistaOriginal, opts.valor, opts.unidade);
  const aj = ajustarDataEspecial(original, opts.regras, opts.feriados);
  if (cmpData(aj.dataProgramada, opts.hoje) > 0) return null;
  return aj;
}
