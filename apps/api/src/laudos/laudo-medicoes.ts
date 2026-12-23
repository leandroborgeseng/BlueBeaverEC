/**
 * Montagem e validação de medições GUM do laudo (L2b).
 * Usa o motor `@aion/shared` calcularMedicaoGum; zona de incerteza = NÃO CONFORME (D7).
 */
import {
  calcularMedicaoGum,
  type ComponenteIncertezaEntrada,
  type LimiteEntrada,
  type PontoCertificadoGum,
  type RegraDecisaoGum,
  type ResultadoMedicaoGum,
} from "@aion/shared";

export const MSG_PONTOS_INCOMPLETOS = "Pontos obrigatórios incompletos";
export const MSG_SEM_PONTO_UNIDADE = "Certificado do padrão não tem ponto na unidade";
export const MSG_K_AUSENTE = "Informe k no ponto ou no certificado do padrão";

export type ItemSnapshotMedicao = {
  id?: string;
  pergunta?: string;
  secao?: string;
  tipo?: string;
  obrigatorio?: boolean;
  unidade?: string | null;
  grandeza?: string | null;
  valorPadrao?: number | null;
  repeticoes?: number | null;
  resolucao?: number | null;
  aplicarCorrecao?: boolean;
  regra?: string | null;
  baseLimite?: "NOMINAL" | "VVC" | null;
  limitePonto?: LimiteEntrada | null;
  componentes?: ComponenteIncertezaEntrada[] | null;
  tipoPadrao?: string | null;
  nLeituras?: number | null;
};

export type MedicaoEntrada = {
  itemId: string;
  pontoId: string;
  leituras: Array<number | null | undefined>;
  laudoPadraoId?: string | null;
  ordem?: number;
};

export type PontoMontado = {
  itemId: string;
  pontoId: string;
  chave: string;
  titulo: string;
  secao?: string;
  unidade?: string | null;
  grandeza?: string | null;
  vn: number | null;
  nLeituras: number;
  obrigatorio: boolean;
  item: ItemSnapshotMedicao;
};

/** Ids no snapshot achatado: `<itemId>:<pontoId>`. */
export function parseItemPontoId(id: string): { itemId: string; pontoId: string } {
  const i = id.indexOf(":");
  if (i <= 0) return { itemId: id, pontoId: "p1" };
  return { itemId: id.slice(0, i), pontoId: id.slice(i + 1) };
}

export function chaveMedicao(itemId: string, pontoId: string): string {
  return `${itemId}:${pontoId}`;
}

/** Pontos de medição do procedimento congelado no laudo. */
export function pontosDoSnapshot(itens: ItemSnapshotMedicao[] | null | undefined): PontoMontado[] {
  const out: PontoMontado[] = [];
  let ordem = 0;
  for (const it of itens ?? []) {
    const tipo = (it.tipo ?? "").toLowerCase();
    if (tipo !== "calibracao" && tipo !== "medicao" && tipo !== "medição") continue;
    const id = it.id?.trim() || `item-${ordem + 1}`;
    const { itemId, pontoId } = parseItemPontoId(id);
    const nLeituras = Math.max(1, Number(it.nLeituras ?? it.repeticoes ?? 3) || 3);
    out.push({
      itemId,
      pontoId,
      chave: chaveMedicao(itemId, pontoId),
      titulo: it.pergunta ?? `Ponto ${it.valorPadrao ?? pontoId}`,
      secao: it.secao,
      unidade: it.unidade,
      grandeza: it.grandeza,
      vn: it.valorPadrao != null && Number.isFinite(Number(it.valorPadrao)) ? Number(it.valorPadrao) : null,
      nLeituras,
      obrigatorio: it.obrigatorio !== false,
      item: it,
    });
    ordem += 1;
  }
  return out;
}

export function leiturasPreenchidas(leituras: Array<number | null | undefined>): number[] {
  return (leituras ?? []).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
}

/** Ponto obrigatório incompleto: menos de 1 leitura preenchida (SPEC RN-L26 / critério 25). */
export function pontoIncompleto(ponto: PontoMontado, leituras: Array<number | null | undefined>): boolean {
  if (!ponto.obrigatorio) return false;
  return leiturasPreenchidas(leituras).length < 1;
}

export function listarPontosIncompletos(
  pontos: PontoMontado[],
  entradas: MedicaoEntrada[],
): string[] {
  const porChave = new Map(entradas.map((e) => [chaveMedicao(e.itemId, e.pontoId), e]));
  const faltando: string[] = [];
  for (const p of pontos) {
    const e = porChave.get(p.chave);
    if (pontoIncompleto(p, e?.leituras ?? [])) {
      faltando.push(p.titulo);
    }
  }
  return faltando;
}

export type CalcPonto = {
  itemId: string;
  pontoId: string;
  ordem: number;
  vn: number | null;
  leituras: number[];
  resultado: ResultadoMedicaoGum;
  laudoPadraoId?: string | null;
  certificadoPontoId?: string | null;
};

export function calcularPontoGum(args: {
  ponto: PontoMontado;
  leituras: Array<number | null | undefined>;
  pontosCertificado?: PontoCertificadoGum[] | null;
  ordem?: number;
  laudoPadraoId?: string | null;
}): CalcPonto {
  const it = args.ponto.item;
  const regra: RegraDecisaoGum = it.regra === "CONSIDERANDO_U" ? "CONSIDERANDO_U" : "DIRETA";
  const resultado = calcularMedicaoGum({
    leituras: args.leituras,
    valorNominal: args.ponto.vn,
    resolucao: it.resolucao,
    aplicarCorrecao: it.aplicarCorrecao === true,
    pontosCertificado: args.pontosCertificado,
    unidade: args.ponto.unidade,
    grandeza: args.ponto.grandeza,
    componentes: it.componentes,
    limite: it.limitePonto ?? undefined,
    base: it.baseLimite ?? "NOMINAL",
    regra,
  });
  return {
    itemId: args.ponto.itemId,
    pontoId: args.ponto.pontoId,
    ordem: args.ordem ?? 0,
    vn: args.ponto.vn,
    leituras: resultado.leituras,
    resultado,
    laudoPadraoId: args.laudoPadraoId ?? null,
    certificadoPontoId: (resultado.memoria as { referencia?: string } | undefined)
      ? ((args.pontosCertificado ?? []).find((p) => p.id && resultado.memoria && (resultado.memoria as { referencia?: string }).referencia === p.id)?.id ?? null)
      : null,
  };
}

/** Resultado calculado do laudo a partir das conformidades dos pontos. */
export function resultadoCalculadoDeMedicoes(
  calcs: Array<{ resultado: { conformidade: string } }>,
): "APROVADO" | "REPROVADO" | "NAO_AVALIADO" {
  if (!calcs.length) return "NAO_AVALIADO";
  let algumAvaliado = false;
  for (const c of calcs) {
    const conf = c.resultado.conformidade;
    if (conf === "NAO_CONFORME") return "REPROVADO";
    if (conf === "CONFORME") algumAvaliado = true;
  }
  return algumAvaliado ? "APROVADO" : "NAO_AVALIADO";
}

export function linhaPersistencia(calc: CalcPonto) {
  const r = calc.resultado;
  return {
    itemId: calc.itemId,
    pontoId: calc.pontoId,
    ordem: calc.ordem,
    laudoPadraoId: calc.laudoPadraoId ?? null,
    certificadoPontoId: calc.certificadoPontoId ?? null,
    leituras: calc.leituras,
    vn: calc.vn,
    media: r.media,
    desvioPadrao: r.desvioPadrao,
    mediaCorrigida: r.mediaCorrigida,
    uA: r.uA,
    uPadrao: r.uPadrao,
    uResolucao: r.uResolucao,
    uOutras: r.uOutras,
    uc: r.uc,
    veff: r.veff,
    fatorK: r.fatorK,
    uk: r.uk,
    erro: r.erro,
    erroRelativoPct: r.erroRelativoPct,
    limiteMin: r.limiteMin,
    limiteMax: r.limiteMax,
    conformidade: r.conformidade,
    memoria: {
      ...r.memoria,
      avisos: r.avisos,
      zonaIncerteza: r.zonaIncerteza,
      uEquipamento: Math.sqrt(r.uA ** 2 + r.uResolucao ** 2),
    },
  };
}

/** Espelho em respostas JSON (D13) para PDF legado e telas. */
export function espelharRespostas(
  pontos: PontoMontado[],
  calcs: CalcPonto[],
  respostasAtuais: unknown[] | null | undefined,
): unknown[] {
  const porChave = new Map(calcs.map((c) => [chaveMedicao(c.itemId, c.pontoId), c]));
  const base = Array.isArray(respostasAtuais) ? [...respostasAtuais] : [];
  const porId = new Map(
    base.map((r, i) => {
      const row = r as { id?: string };
      return [row.id ?? `idx-${i}`, i] as const;
    }),
  );
  for (const p of pontos) {
    const calc = porChave.get(p.chave);
    if (!calc) continue;
    const r = calc.resultado;
    const espelho = {
      id: p.chave,
      pergunta: p.titulo,
      secao: p.secao,
      tipo: "calibracao",
      unidade: p.unidade,
      grandeza: p.grandeza,
      valorConfigurado: p.vn,
      leituras: calc.leituras,
      media: r.media,
      desvioPadrao: r.desvioPadrao,
      erroAbs: r.erro,
      erroPct: r.erroRelativoPct,
      uk: r.uk,
      fatorK: r.fatorK,
      uc: r.uc,
      conformidade: r.conformidade,
      zonaIncerteza: r.zonaIncerteza,
      limiteMin: r.limiteMin,
      limiteMax: r.limiteMax,
      origemMedicao: "MANUAL",
    };
    const idx = porId.get(p.chave);
    if (idx != null) base[idx] = { ...(base[idx] as object), ...espelho };
    else base.push(espelho);
  }
  return base;
}
