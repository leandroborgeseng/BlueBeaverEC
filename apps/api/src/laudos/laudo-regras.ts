/**
 * Checklist versionado, medições sem tolerância inventada, relatório ≠ certificado.
 */
import { dataCivilDeData, dataCivilDeInstante, diasCivisEntre } from "@aion/shared";

export const TIPOS_CAMPO_CHECKLIST = [
  "texto",
  "numero",
  "unidade",
  "selecao",
  "aprovado_reprovado",
  "na",
  "check",
  "medicao",
  "calibracao",
] as const;

export type TipoCampoChecklist = (typeof TIPOS_CAMPO_CHECKLIST)[number];
export type ResultadoAvaliacao = "APROVADO" | "REPROVADO" | "NAO_AVALIADO";
export type ResultadoLaudoCalc =
  | "APROVADO"
  | "REPROVADO"
  | "APROVADO_COM_RESSALVAS"
  | "PENDENTE_ASSINATURA"
  | "NAO_AVALIADO";
export type StatusCertificadoNaData = "VALIDO" | "A_VENCER" | "VENCIDO" | "SEM_CERTIFICADO";
export type StatusDocumentoLaudo = "RASCUNHO" | "FINAL";

export type ToleranciaCriterio = {
  valor?: number | null;
  modo?: "absoluto" | "percentual" | string | null;
  unidade?: string | null;
  texto?: string | null;
  referencia?: string | null;
  versao?: string | null;
};

export type ItemChecklistModelo = {
  id?: string;
  pergunta?: string;
  secao?: string;
  tipo?: string;
  obrigatorio?: boolean;
  permiteNA?: boolean;
  opcoes?: string[];
  unidade?: string;
  grandeza?: string;
  valorPadrao?: number;
  limite?: number | null;
  repeticoes?: number;
  tolerancia?: ToleranciaCriterio | null;
};

export type RespostaChecklist = {
  id?: string;
  pergunta?: string;
  secao?: string;
  tipo?: string;
  obrigatorio?: boolean;
  status?: string;
  valor?: string | number | boolean | null;
  valorTexto?: string;
  valorMedido?: number | null;
  valorConfigurado?: number | null;
  valorReferencia?: number | null;
  grandeza?: string;
  unidade?: string;
  leituras?: Array<number | null | undefined>;
  media?: number | null;
  mediaCorrigida?: number | null;
  erroAbs?: number | null;
  erroPct?: number | null;
  limite?: number | null;
  toleranciaTexto?: string;
  criterioReferencia?: string | null;
  criterioVersao?: string | null;
  observacao?: string;
  correcaoPadrao?: number | null;
  incertezaExpandida?: number | null;
  fatorK?: number | null;
  probabilidadeAbrangencia?: number | null;
  pontoCertificadoRef?: string;
  origemMedicao?: "MANUAL" | "ANALISADOR";
  avaliacao?: ResultadoAvaliacao;
};

export type PontoPadraoCert = {
  id?: string;
  valorNominal?: number | null;
  valorConvencional?: number | null;
  indicacao?: number | null;
  correcao?: number | null;
  incertezaExpandida?: number | null;
  fatorK?: number | null;
  probabilidadeAbrangencia?: number | null;
  unidade?: string | null;
  grandeza?: string | null;
};

export type CertificadoPadraoRef = {
  id?: string;
  numero?: string | null;
  dataEmissao?: string | Date | null;
  dataValidade?: string | Date | null;
  laboratorioEmissor?: string | null;
  vigente?: boolean;
  /** número da revisão (0 = original); desempate entre certificados de mesma data */
  revisao?: number | null;
  fatorAbrangencia?: number | null;
  probabilidadeAbrangencia?: number | null;
  pontos?: PontoPadraoCert[];
};

function numOuNull(v: number | string | null | undefined): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Herança ponto → certificado para k e probabilidade de abrangência:
 * o valor do ponto sobrescreve o do certificado; sem nenhum dos dois fica null
 * (nunca assume k=2 nem 95%). Aplicado na leitura/cálculo; o banco guarda o ponto como veio.
 */
export function pontoComHeranca<T extends PontoPadraoCert>(
  ponto: T,
  cert: { fatorAbrangencia?: number | null; probabilidadeAbrangencia?: number | null } | null | undefined,
): T & { fatorK: number | null; probabilidadeAbrangencia: number | null } {
  return {
    ...ponto,
    fatorK: numOuNull(ponto.fatorK) ?? numOuNull(cert?.fatorAbrangencia),
    probabilidadeAbrangencia: numOuNull(ponto.probabilidadeAbrangencia) ?? numOuNull(cert?.probabilidadeAbrangencia),
  };
}

/**
 * Correção do ponto do certificado: a informada; senão convencional − indicação; senão null
 * (nunca presume 0 — sem correção, a finalização do laudo é bloqueada).
 */
export function correcaoDoPonto(p: PontoPadraoCert | null | undefined): number | null {
  if (!p) return null;
  const c = numOuNull(p.correcao);
  if (c != null) return c;
  const conv = numOuNull(p.valorConvencional);
  const ind = numOuNull(p.indicacao);
  return conv != null && ind != null ? Number((conv - ind).toFixed(6)) : null;
}

/**
 * Bloqueios metrológicos do certificado do padrão usado no laudo (borda B16 e U > 0):
 * k ausente (após herança) ou U ≤ 0 impedem finalizar — nunca calcula com k presumido nem u_cal = 0.
 */
export function bloqueiosMetrologicosPadrao(pontos: PontoPadraoCert[] | null | undefined): string[] {
  const erros: string[] = [];
  (pontos ?? []).forEach((p, i) => {
    const k = numOuNull(p.fatorK);
    if (k == null || !(k > 0)) erros.push(`Ponto ${i + 1}: k não informado no certificado do padrão`);
    const u = numOuNull(p.incertezaExpandida);
    if (u == null || !(u > 0)) erros.push(`Ponto ${i + 1}: U deve ser maior que zero`);
    if (correcaoDoPonto(p) == null) erros.push(`Ponto ${i + 1}: correção não informada no certificado do padrão`);
  });
  return erros;
}

/** Texto da probabilidade de abrangência para laudo/PDF: "95,45%" ou "não informada". */
export function textoProbabilidadeAbrangencia(p: number | string | null | undefined): string {
  const n = numOuNull(p);
  if (n == null) return "não informada";
  return `${n.toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
}

const LABEL_TIPO: Record<string, string> = {
  RECEBIMENTO: "Recebimento",
  PREVENTIVA: "Preventiva",
  CALIBRACAO: "Calibração",
  TSE: "Teste de segurança elétrica",
  QUALIFICACAO: "Qualificação",
};

export function labelTipoIntervencao(tipo: string): string {
  return LABEL_TIPO[tipo] ?? tipo;
}

export function tituloDocumentoTecnico(tipo: string) {
  return {
    titulo: "Relatório de serviço",
    subtipo: labelTipoIntervencao(tipo),
    filenamePrefix: "relatorio-servico",
  };
}

export function mediaLeituras(leituras: Array<number | null | undefined> | undefined): number | null {
  const nums = (leituras ?? [])
    .map((v) => (v == null || Number.isNaN(Number(v)) ? undefined : Number(v)))
    .filter((v): v is number => v != null);
  if (!nums.length) return null;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4));
}

export function pontoPadraoMaisProximo(referencia: number, pontos: PontoPadraoCert[] | undefined): PontoPadraoCert | null {
  if (!pontos?.length) return null;
  let best: PontoPadraoCert | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const p of pontos) {
    const ref = p.valorNominal ?? p.valorConvencional;
    if (ref == null || Number.isNaN(Number(ref))) continue;
    const d = Math.abs(Number(ref) - referencia);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

export function criterioNumericoDe(item: {
  tolerancia?: ToleranciaCriterio | null;
  limite?: number | null;
}) {
  const tol = item.tolerancia;
  const valor = tol?.valor ?? item.limite;
  const tem = valor != null && !Number.isNaN(Number(valor));
  return {
    temCriterio: tem,
    valor: tem ? Number(valor) : undefined,
    modo: tol?.modo ?? undefined,
    referencia: tol?.referencia ?? null,
    versao: tol?.versao ?? null,
    texto: tol?.texto ?? null,
  };
}

export function avaliarMedicao(args: {
  valorMedido: number | null | undefined;
  valorReferencia?: number | null;
  correcao?: number | null;
  item: { tolerancia?: ToleranciaCriterio | null; limite?: number | null };
}): {
  mediaCorrigida: number | null;
  erroAbs: number | null;
  erroPct: number | null;
  status: ResultadoAvaliacao;
  motivo: string;
} {
  if (args.valorMedido == null || Number.isNaN(Number(args.valorMedido))) {
    return { mediaCorrigida: null, erroAbs: null, erroPct: null, status: "NAO_AVALIADO", motivo: "Sem valor medido" };
  }
  const correcao = args.correcao != null && !Number.isNaN(Number(args.correcao)) ? Number(args.correcao) : 0;
  const mediaCorrigida = Number((Number(args.valorMedido) + correcao).toFixed(4));
  const ref = args.valorReferencia;
  const erroAbs =
    ref != null && !Number.isNaN(Number(ref)) ? Number((mediaCorrigida - Number(ref)).toFixed(4)) : null;
  const erroPct =
    erroAbs != null && ref != null && Number(ref) !== 0
      ? Number(((erroAbs / Number(ref)) * 100).toFixed(2))
      : erroAbs != null && ref === 0
        ? 0
        : null;
  const criterio = criterioNumericoDe(args.item);
  if (!criterio.temCriterio || criterio.valor == null) {
    return {
      mediaCorrigida,
      erroAbs,
      erroPct,
      status: "NAO_AVALIADO",
      motivo: "Sem critério de aceitação publicado (referência e versão). Não se declara conformidade.",
    };
  }
  if (criterio.modo === "absoluto") {
    if (erroAbs == null) {
      return { mediaCorrigida, erroAbs, erroPct, status: "NAO_AVALIADO", motivo: "Critério absoluto exige valor de referência" };
    }
    const ok = Math.abs(erroAbs) <= criterio.valor;
    return {
      mediaCorrigida,
      erroAbs,
      erroPct,
      status: ok ? "APROVADO" : "REPROVADO",
      motivo: ok ? "Erro absoluto dentro do critério" : "Erro absoluto acima do critério",
    };
  }
  if (erroPct == null) {
    return { mediaCorrigida, erroAbs, erroPct, status: "NAO_AVALIADO", motivo: "Critério percentual exige valor de referência" };
  }
  const ok = Math.abs(erroPct) <= criterio.valor;
  return {
    mediaCorrigida,
    erroAbs,
    erroPct,
    status: ok ? "APROVADO" : "REPROVADO",
    motivo: ok ? "Erro percentual dentro do critério" : "Erro percentual acima do critério",
  };
}

export function avaliarPontoCalibracao(args: {
  itemModelo?: ItemChecklistModelo;
  resposta: RespostaChecklist;
  pontosCertificado?: PontoPadraoCert[];
}): RespostaChecklist {
  const r = args.resposta;
  const item = args.itemModelo;
  const padrao = item?.valorPadrao ?? r.valorConfigurado ?? r.valorReferencia ?? null;
  const media = mediaLeituras(r.leituras) ?? (r.valorMedido != null ? Number(r.valorMedido) : null);
  const ponto = padrao != null ? pontoPadraoMaisProximo(padrao, args.pontosCertificado) : null;
  // sem correção a finalização é bloqueada (bloqueiosMetrologicosPadrao); 0 aqui só para a prévia
  const correcao = correcaoDoPonto(ponto) ?? 0;
  const avaliado = avaliarMedicao({
    valorMedido: media,
    valorReferencia: padrao,
    correcao,
    item: { tolerancia: item?.tolerancia ?? null, limite: item?.limite ?? null },
  });
  return {
    ...r,
    origemMedicao: r.origemMedicao ?? "MANUAL",
    valorConfigurado: padrao ?? r.valorConfigurado,
    valorReferencia: padrao ?? r.valorReferencia,
    valorMedido: media,
    media,
    mediaCorrigida: avaliado.mediaCorrigida,
    correcaoPadrao: correcao || undefined,
    incertezaExpandida: ponto?.incertezaExpandida != null ? Number(ponto.incertezaExpandida) : r.incertezaExpandida,
    fatorK: ponto?.fatorK != null ? Number(ponto.fatorK) : r.fatorK,
    probabilidadeAbrangencia:
      ponto?.probabilidadeAbrangencia != null ? Number(ponto.probabilidadeAbrangencia) : r.probabilidadeAbrangencia,
    pontoCertificadoRef:
      ponto?.valorNominal != null
        ? `nominal=${ponto.valorNominal}`
        : ponto?.valorConvencional != null
          ? `conv=${ponto.valorConvencional}`
          : r.pontoCertificadoRef,
    erroAbs: avaliado.erroAbs,
    erroPct: avaliado.erroPct,
    limite: item?.limite ?? item?.tolerancia?.valor ?? null,
    toleranciaTexto: item?.tolerancia?.texto ?? r.toleranciaTexto,
    criterioReferencia: item?.tolerancia?.referencia ?? r.criterioReferencia,
    criterioVersao: item?.tolerancia?.versao ?? r.criterioVersao,
    grandeza: item?.grandeza ?? r.grandeza,
    unidade: item?.unidade ?? r.unidade,
    avaliacao: avaliado.status,
    status: avaliado.status,
  };
}

function ehMedicao(r: RespostaChecklist, tipoLaudo: string): boolean {
  if (["check", "texto", "selecao", "aprovado_reprovado", "na"].includes(r.tipo ?? "")) return false;
  if (r.tipo === "calibracao" || r.tipo === "medicao") return true;
  if (tipoLaudo === "CALIBRACAO" && (r.valorConfigurado != null || (r.leituras?.length ?? 0) > 0)) return true;
  if ((tipoLaudo === "TSE" || tipoLaudo === "CALIBRACAO") && r.valorMedido != null) return true;
  return false;
}

export function itensObrigatoriosPendentes(respostas: RespostaChecklist[], modelo?: ItemChecklistModelo[]): string[] {
  const pendentes: string[] = [];
  for (const [i, r] of respostas.entries()) {
    const m = modelo?.find((x) => x.id && x.id === r.id) ?? modelo?.[i];
    const obrigatorio = r.obrigatorio ?? m?.obrigatorio;
    if (!obrigatorio) continue;
    const tipo = r.tipo ?? m?.tipo;
    const label = r.pergunta ?? m?.pergunta ?? `Item ${i + 1}`;
    if (tipo === "texto" && !String(r.valorTexto ?? r.valor ?? "").trim() && !r.observacao?.trim()) pendentes.push(label);
    else if (["numero", "medicao", "calibracao"].includes(tipo ?? "") && r.valorMedido == null && mediaLeituras(r.leituras) == null && r.status !== "NA")
      pendentes.push(label);
    else if (!r.status) pendentes.push(label);
  }
  return pendentes;
}

export function calcularResultadoLaudo(tipo: string, respostas: RespostaChecklist[]): ResultadoLaudoCalc {
  if (tipo === "CALIBRACAO" || tipo === "TSE") {
    const medicao = respostas.filter((r) => ehMedicao(r, tipo));
    const checks = respostas.filter((r) => r.tipo === "check" || r.tipo === "aprovado_reprovado");
    if (checks.some((r) => r.status === "NAO" || r.status === "REPROVADO")) return "REPROVADO";
    if (medicao.some((r) => r.status === "REPROVADO" || r.avaliacao === "REPROVADO")) return "REPROVADO";
    const preenchidosNaoAvaliados = medicao.filter((r) => {
      const temValor = r.valorMedido != null || mediaLeituras(r.leituras) != null;
      return temValor && (r.status === "NAO_AVALIADO" || r.avaliacao === "NAO_AVALIADO");
    });
    if (preenchidosNaoAvaliados.length > 0) return "NAO_AVALIADO";
    if (medicao.length > 0 && medicao.every((r) => r.status === "NAO_AVALIADO" || r.avaliacao === "NAO_AVALIADO" || !r.status)) {
      return "NAO_AVALIADO";
    }
    const rest = medicao.filter((r) => r.status !== "NA" && r.status !== "APROVADO" && r.avaliacao !== "APROVADO");
    if (rest.some((r) => r.status === "NAO_AVALIADO" || r.avaliacao === "NAO_AVALIADO" || !r.status)) return "NAO_AVALIADO";
    if (medicao.length === 0 && checks.length === 0) return "NAO_AVALIADO";
    return "APROVADO";
  }
  if (respostas.some((r) => r.status === "NAO" || r.status === "REPROVADO")) return "REPROVADO";
  if (respostas.some((r) => !!r.observacao?.trim() && r.status !== "NAO" && r.status !== "NA")) return "APROVADO_COM_RESSALVAS";
  if (!respostas.length) return "NAO_AVALIADO";
  return "APROVADO";
}

export function statusCertificadoNaData(
  validade: Date | string | null | undefined,
  dataServico: Date | string = new Date(),
  diasAlerta = 60,
): StatusCertificadoNaData {
  if (!validade) return "SEM_CERTIFICADO";
  // Dia civil (America/Sao_Paulo), inclusivo: vale até o fim do dia da validade.
  const v = dataCivilDeData(validade);
  const d = dataCivilDeInstante(dataServico);
  if (!v || !d) return "SEM_CERTIFICADO";
  const dias = diasCivisEntre(d, v);
  if (dias < 0) return "VENCIDO";
  if (dias <= diasAlerta) return "A_VENCER";
  return "VALIDO";
}

function asDate(v: Date | string | null | undefined): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function diaServico(dataServico: Date | string): string {
  // "YYYY-MM-DD" vale como dia; instante vale pelo dia civil em São Paulo.
  return dataCivilDeInstante(dataServico) ?? dataCivilDeInstante(new Date())!;
}

function cobreDia(c: CertificadoPadraoRef, dia: string): boolean {
  const emi = dataCivilDeData(c.dataEmissao);
  const val = dataCivilDeData(c.dataValidade);
  if (!val) return false;
  return (!emi || emi <= dia) && dia <= val;
}

/** RN-L14: só certificado com emissão ≤ execução ≤ validade (dia civil SP, inclusivo). Nenhum cobre → null. */
export function certificadoVigenteNaData(
  certificados: CertificadoPadraoRef[] | undefined,
  dataServico: Date | string,
): CertificadoPadraoRef | null {
  if (!certificados?.length) return null;
  const dia = diaServico(dataServico);
  const cobrindo = certificados.filter((c) => cobreDia(c, dia));
  // Ordem: vigente primeiro, depois a maior revisão; emissão mais recente só desempata.
  // Uma revisão mais nova nunca perde por ter emissão anterior.
  cobrindo.sort(
    (a, b) =>
      Number(b.vigente === true) - Number(a.vigente === true) ||
      (b.revisao ?? 0) - (a.revisao ?? 0) ||
      (dataCivilDeData(b.dataEmissao) ?? "").localeCompare(dataCivilDeData(a.dataEmissao) ?? ""),
  );
  return cobrindo[0] ?? null;
}

/**
 * Certificado já emitido na data e fora da vigência (validade anterior ou ausente).
 * Não devolve emissão posterior nem o primeiro da lista.
 * Não autoriza o laudo (RN-L14): o fluxo só usa isto para a mensagem de vencido (RN-L15).
 */
export function certificadoJaEmitidoForaDaVigencia(
  certificados: CertificadoPadraoRef[] | undefined,
  dataServico: Date | string,
): CertificadoPadraoRef | null {
  if (!certificados?.length) return null;
  const dia = diaServico(dataServico);
  const anteriores = certificados.filter((c) => {
    const emi = dataCivilDeData(c.dataEmissao);
    if (emi && emi > dia) return false;
    return !cobreDia(c, dia);
  });
  anteriores.sort((a, b) => (asDate(b.dataValidade)?.getTime() ?? 0) - (asDate(a.dataValidade)?.getTime() ?? 0));
  return anteriores[0] ?? null;
}

export function snapshotInstrumentoNaData(args: {
  instrumento: {
    id: string;
    nome: string;
    nSerie: string;
    fabricante?: string | null;
    modelo?: string | null;
    codigoPatrimonio?: string | null;
    tipoAnalisador?: string | null;
    identificacaoExterna?: string | null;
    certificadoNumero?: string | null;
    certificadoValidade?: Date | string | null;
    laboratorioEmissor?: string | null;
  };
  certificados?: CertificadoPadraoRef[];
  dataServico: Date | string;
  diasAlerta?: number;
}) {
  const vigente = certificadoVigenteNaData(args.certificados, args.dataServico);
  // Lista informada e nenhum cobre a data: não herdar certificadoValidade do instrumento
  // (esse campo copia a validade do vigente e ignora a emissão — aceitaria certificado futuro).
  const listaInformada = (args.certificados?.length ?? 0) > 0;
  const cert =
    vigente ?? (listaInformada ? certificadoJaEmitidoForaDaVigencia(args.certificados, args.dataServico) : null);
  const validade = cert?.dataValidade ?? (listaInformada ? null : args.instrumento.certificadoValidade);
  const statusNaData = statusCertificadoNaData(validade, args.dataServico, args.diasAlerta ?? 60);
  const identificacao = [args.instrumento.nSerie, args.instrumento.codigoPatrimonio, args.instrumento.identificacaoExterna]
    .filter(Boolean)
    .join(" · ");
  return {
    instrumentoId: args.instrumento.id,
    nome: args.instrumento.nome,
    nSerie: args.instrumento.nSerie,
    identificacao,
    tipoAnalisador: args.instrumento.tipoAnalisador ?? null,
    fabricante: args.instrumento.fabricante ?? null,
    modelo: args.instrumento.modelo ?? null,
    origemMedicao: "MANUAL" as const,
    certificado: cert || validade
      ? {
          id: cert?.id,
          numero: cert?.numero ?? args.instrumento.certificadoNumero ?? null,
          dataEmissao: asDate(cert?.dataEmissao)?.toISOString() ?? null,
          dataValidade: asDate(validade)?.toISOString() ?? null,
          laboratorioEmissor: cert?.laboratorioEmissor ?? args.instrumento.laboratorioEmissor ?? null,
          statusNaData,
          fatorAbrangencia: numOuNull(cert?.fatorAbrangencia),
          probabilidadeAbrangencia: numOuNull(cert?.probabilidadeAbrangencia),
          pontos: (cert?.pontos ?? []).map((p) => pontoComHeranca({ ...p }, cert)),
        }
      : null,
  };
}

export function avisoAssinaturaNaoCertificada(): string {
  return "A identificação de quem finalizou registra autoria e data. Não constitui assinatura digital certificada (ICP-Brasil ou equivalente).";
}
