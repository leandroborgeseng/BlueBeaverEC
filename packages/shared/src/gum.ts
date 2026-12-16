/**
 * Motor metrológico GUM (JCGM 100:2008) com decisão por banda de guarda Uk (ILAC-G8).
 * Cálculo em dupla precisão. A comparação com limites usa o valor não arredondado.
 * D5: correção do padrão desligada por padrão.
 * D6: incerteza do padrão pelo ponto mais próximo; interpolação linear entre vizinhos.
 * D7: zona de incerteza na regra Considerando U = NÃO CONFORME.
 * D11: k de Student a 95,45 %; k = 2,00 quando ν_eff ≥ 100 ou infinito.
 */
export const DISTRIBUICOES_INCERTEZA = ["NORMAL", "RETANGULAR", "TRIANGULAR", "U"] as const;
export type DistribuicaoIncerteza = (typeof DISTRIBUICOES_INCERTEZA)[number];
export type RegraDecisaoGum = "DIRETA" | "CONSIDERANDO_U";
export type ConformidadePonto = "CONFORME" | "NAO_CONFORME" | "NAO_AVALIADO" | "NAO_APLICA";

/** Tabela GUM G.2 (95,45 %). 100 → 2,03 na tabela; o motor usa 2,00 a partir de ν_eff 100 (D11). */
const ANCORAS_K: Array<[number, number]> = [
  [1, 13.97],
  [2, 4.53],
  [3, 3.31],
  [4, 2.87],
  [5, 2.65],
  [6, 2.52],
  [7, 2.43],
  [8, 2.37],
  [9, 2.32],
  [10, 2.28],
  [11, 2.25],
  [12, 2.23],
  [13, 2.21],
  [14, 2.2],
  [15, 2.18],
  [16, 2.17],
  [17, 2.16],
  [18, 2.15],
  [19, 2.14],
  [20, 2.13],
  [25, 2.11],
  [30, 2.09],
  [35, 2.07],
  [40, 2.06],
  [45, 2.06],
  [50, 2.05],
  [100, 2.03],
];

/** Valor tabelado (inclui 100 → 2,03). ν entre âncoras é interpolado e arredondado a 2 casas. */
export function kTabelaGum(nu: number): number {
  if (!Number.isFinite(nu) || nu >= 100) return 2.03;
  const v = Math.max(1, Math.floor(nu));
  for (let i = 0; i < ANCORAS_K.length - 1; i++) {
    const [a, ka] = ANCORAS_K[i];
    const [b, kb] = ANCORAS_K[i + 1];
    if (v === a) return ka;
    if (v > a && v < b) return Math.round((ka + ((kb - ka) * (v - a)) / (b - a)) * 100) / 100;
  }
  return 2.03;
}

/** k usado no cálculo: ν_eff ≥ 100 ou infinito → 2,00; fracionário truncado para baixo. */
export function kDeVeff(veff: number | null): number {
  if (veff == null || !Number.isFinite(veff) || veff >= 100) return 2;
  return kTabelaGum(Math.max(1, Math.floor(veff)));
}

export function divisorDistribuicao(distribuicao: DistribuicaoIncerteza | null | undefined, informado?: number | null): number {
  if (informado != null && Number.isFinite(informado) && informado > 0) return informado;
  switch (distribuicao) {
    case "NORMAL":
      return 1;
    case "TRIANGULAR":
      return Math.sqrt(6);
    case "U":
      return Math.sqrt(2);
    default:
      return Math.sqrt(3);
  }
}

export type PontoCertificadoGum = {
  id?: string;
  unidade?: string | null;
  grandeza?: string | null;
  valorNominal?: number | null;
  valorConvencional?: number | null;
  incertezaExpandida?: number | null;
  fatorK?: number | null;
  correcao?: number | null;
};

export type IncertezaPadrao = {
  Up: number | null;
  k: number | null;
  kAusente: boolean;
  interpolado: boolean;
  semUnidade: boolean;
  correcao: number | null;
  referencia: string | null;
};

function eixoPonto(p: PontoCertificadoGum): number | null {
  if (p.valorNominal != null && Number.isFinite(p.valorNominal)) return p.valorNominal;
  if (p.valorConvencional != null && Number.isFinite(p.valorConvencional)) return p.valorConvencional;
  return null;
}

function mesmaChave(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

/**
 * D6: mesma unidade (e grandeza, se as duas informarem). Entre dois pontos, interpola U.
 * Fora do intervalo usa o ponto mais próximo, sem extrapolar.
 */
export function incertezaPadraoNoPonto(
  pontos: PontoCertificadoGum[] | null | undefined,
  alvo: number | null,
  unidade?: string | null,
  grandeza?: string | null,
): IncertezaPadrao {
  const vazio: IncertezaPadrao = { Up: null, k: null, kAusente: false, interpolado: false, semUnidade: false, correcao: null, referencia: null };
  const todos = pontos ?? [];
  const daUnidade = unidade?.trim()
    ? todos.filter((p) => mesmaChave(p.unidade, unidade))
    : todos;
  if (unidade?.trim() && daUnidade.length === 0) return { ...vazio, semUnidade: true };
  const comGrandeza = grandeza?.trim()
    ? daUnidade.filter((p) => !p.grandeza?.trim() || mesmaChave(p.grandeza, grandeza))
    : daUnidade;
  const lista = (comGrandeza.length ? comGrandeza : daUnidade).filter((p) => (p.incertezaExpandida ?? 0) > 0);
  if (!lista.length) return unidade?.trim() ? { ...vazio, semUnidade: true } : vazio;

  const comEixo = lista
    .map((p) => ({ p, x: eixoPonto(p) }))
    .filter((x): x is { p: PontoCertificadoGum; x: number } => x.x != null)
    .sort((a, b) => a.x - b.x);

  const usar = (p: PontoCertificadoGum, Up: number, interpolado: boolean, kForcado?: number | null): IncertezaPadrao => {
    const k = kForcado !== undefined ? kForcado : p.fatorK ?? null;
    return {
      Up,
      k: k != null && k > 0 ? k : null,
      kAusente: !(k != null && k > 0),
      interpolado,
      semUnidade: false,
      correcao: p.correcao ?? null,
      referencia: p.id ?? null,
    };
  };

  if (alvo == null || !Number.isFinite(alvo) || comEixo.length === 0) {
    return usar(lista[0], Number(lista[0].incertezaExpandida), false);
  }
  const exato = comEixo.find((x) => Math.abs(x.x - alvo) <= 1e-9);
  if (exato) return usar(exato.p, Number(exato.p.incertezaExpandida), false);
  let abaixo = comEixo[0];
  let acima = comEixo[comEixo.length - 1];
  for (let i = 0; i < comEixo.length - 1; i++) {
    if (comEixo[i].x <= alvo && alvo <= comEixo[i + 1].x) {
      abaixo = comEixo[i];
      acima = comEixo[i + 1];
      const t = (alvo - abaixo.x) / (acima.x - abaixo.x);
      const Up = Number(abaixo.p.incertezaExpandida) + (Number(acima.p.incertezaExpandida) - Number(abaixo.p.incertezaExpandida)) * t;
      const ka = abaixo.p.fatorK;
      const kb = acima.p.fatorK;
      const k = ka != null && kb != null && ka > 0 && kb > 0 ? ka + (kb - ka) * t : (ka ?? kb ?? null);
      const base = Math.abs(alvo - abaixo.x) <= Math.abs(alvo - acima.x) ? abaixo.p : acima.p;
      return usar(base, Up, true, k);
    }
  }
  const mais = comEixo.reduce((m, x) => (Math.abs(x.x - alvo) < Math.abs(m.x - alvo) ? x : m), comEixo[0]);
  return usar(mais.p, Number(mais.p.incertezaExpandida), false);
}

export type LimiteEntrada = {
  tipo: "INTERVALO" | "NOM_ABS" | "NOM_PCT" | "MAX_LE" | "MAX_LT" | "MIN_GE" | "SEM_LIMITE" | string;
  a?: number | null;
  b?: number | null;
};

export type LimitesEfetivos = {
  min: number | null;
  max: number | null;
  minEstrito: boolean;
  maxEstrito: boolean;
  semLimite: boolean;
  base: number | null;
};

/** B = VN, ou VVC do padrão quando a base do ponto é VVC. */
export function limitesEfetivos(
  limite: LimiteEntrada | null | undefined,
  valorNominal: number | null,
  base: "NOMINAL" | "VVC" | null | undefined,
  vvc: number | null | undefined,
): LimitesEfetivos {
  const sem: LimitesEfetivos = { min: null, max: null, minEstrito: false, maxEstrito: false, semLimite: true, base: null };
  if (!limite || limite.tipo === "SEM_LIMITE") return sem;
  if (limite.tipo === "INTERVALO" && Number(limite.a ?? 0) === 0 && Number(limite.b ?? 0) === 0) return sem;
  const B = base === "VVC" ? (vvc ?? valorNominal) : valorNominal;
  switch (limite.tipo) {
    case "INTERVALO":
      return { min: limite.a ?? null, max: limite.b ?? null, minEstrito: false, maxEstrito: false, semLimite: false, base: B };
    case "NOM_ABS":
      return B == null || limite.a == null
        ? sem
        : { min: B - Number(limite.a), max: B + Number(limite.a), minEstrito: false, maxEstrito: false, semLimite: false, base: B };
    case "NOM_PCT":
      return B == null || limite.a == null
        ? sem
        : {
            min: B * (1 - Number(limite.a) / 100),
            max: B * (1 + Number(limite.a) / 100),
            minEstrito: false,
            maxEstrito: false,
            semLimite: false,
            base: B,
          };
    case "MAX_LE":
      return { min: null, max: limite.b ?? null, minEstrito: false, maxEstrito: false, semLimite: limite.b == null, base: B };
    case "MAX_LT":
      return { min: null, max: limite.b ?? null, minEstrito: false, maxEstrito: true, semLimite: limite.b == null, base: B };
    case "MIN_GE":
      return { min: limite.a ?? null, max: null, minEstrito: false, maxEstrito: false, semLimite: limite.a == null, base: B };
    default:
      return sem;
  }
}

function respeita(x: number, lim: LimitesEfetivos, lado: "baixo" | "cima"): boolean {
  if (lado === "baixo") {
    if (lim.min == null) return true;
    return lim.minEstrito ? x > lim.min : x >= lim.min;
  }
  if (lim.max == null) return true;
  return lim.maxEstrito ? x < lim.max : x <= lim.max;
}

export function pontoDentro(x: number, lim: LimitesEfetivos): boolean {
  return respeita(x, lim, "baixo") && respeita(x, lim, "cima");
}

export type DecisaoConformidade = {
  conformidade: ConformidadePonto;
  zonaIncerteza: boolean;
};

/** D7: se a banda cruza o limite e a média está dentro, NÃO CONFORME com marca de zona. */
export function decidirConformidade(
  mediaCorrigida: number | null,
  uk: number | null,
  lim: LimitesEfetivos,
  regra: RegraDecisaoGum,
): DecisaoConformidade {
  if (lim.semLimite || mediaCorrigida == null) return { conformidade: "NAO_AVALIADO", zonaIncerteza: false };
  if (regra === "DIRETA") {
    return { conformidade: pontoDentro(mediaCorrigida, lim) ? "CONFORME" : "NAO_CONFORME", zonaIncerteza: false };
  }
  const u = uk ?? 0;
  const lo = mediaCorrigida - u;
  const hi = mediaCorrigida + u;
  const bandaDentro = respeita(lo, lim, "baixo") && respeita(hi, lim, "cima");
  if (bandaDentro) return { conformidade: "CONFORME", zonaIncerteza: false };
  const mediaDentro = pontoDentro(mediaCorrigida, lim);
  return { conformidade: "NAO_CONFORME", zonaIncerteza: mediaDentro };
}

export type ComponenteIncertezaEntrada = {
  nome: string;
  valor: number;
  unidade?: string | null;
  distribuicao?: DistribuicaoIncerteza | null;
  divisor?: number | null;
  grausLiberdade?: number | null;
};

export type ComponenteCalculado = {
  nome: string;
  valor: number;
  distribuicao: DistribuicaoIncerteza;
  divisor: number;
  u: number;
  nu: number | null;
};

export type ResultadoMedicaoGum = {
  n: number;
  leituras: number[];
  media: number | null;
  desvioPadrao: number | null;
  correcao: number;
  mediaCorrigida: number | null;
  uA: number;
  nuA: number | null;
  uPadrao: number | null;
  Up: number | null;
  kPadrao: number | null;
  kPadraoAusente: boolean;
  semPontoUnidade: boolean;
  interpolado: boolean;
  uResolucao: number;
  componentes: ComponenteCalculado[];
  uOutras: number;
  uc: number;
  veff: number | null;
  fatorK: number;
  uk: number;
  erro: number | null;
  erroRelativoPct: number | null;
  limiteMin: number | null;
  limiteMax: number | null;
  conformidade: ConformidadePonto;
  zonaIncerteza: boolean;
  avisos: string[];
  memoria: Record<string, unknown>;
};

export const AVISO_LEITURA_UNICA = "Leitura única: sem estimativa de repetitividade";

function mediaDe(xs: number[]): number | null {
  if (!xs.length) return null;
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

function desvioAmostral(xs: number[], media: number): number | null {
  if (xs.length < 2) return null;
  const ss = xs.reduce((s, x) => s + (x - media) ** 2, 0);
  return Math.sqrt(ss / (xs.length - 1));
}

export type EntradaMedicaoGum = {
  leituras: Array<number | null | undefined>;
  valorNominal?: number | null;
  resolucao?: number | null;
  aplicarCorrecao?: boolean;
  correcao?: number | null;
  pontosCertificado?: PontoCertificadoGum[] | null;
  unidade?: string | null;
  grandeza?: string | null;
  /** VVC explícito; senão o eixo do ponto de certificado usado. */
  vvc?: number | null;
  componentes?: ComponenteIncertezaEntrada[] | null;
  limite?: LimiteEntrada | null;
  base?: "NOMINAL" | "VVC" | null;
  regra?: RegraDecisaoGum | null;
};

export function calcularMedicaoGum(entrada: EntradaMedicaoGum): ResultadoMedicaoGum {
  const leituras = (entrada.leituras ?? []).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  const n = leituras.length;
  const media = mediaDe(leituras);
  const s = media == null ? null : desvioAmostral(leituras, media);
  const avisos: string[] = [];
  const uA = n >= 2 && s != null ? s / Math.sqrt(n) : 0;
  const nuA = n >= 2 ? n - 1 : null;
  if (n === 1 && !(entrada.componentes ?? []).length) avisos.push(AVISO_LEITURA_UNICA);

  const alvo = entrada.valorNominal ?? null;
  const padrao = incertezaPadraoNoPonto(entrada.pontosCertificado, alvo, entrada.unidade, entrada.grandeza);
  const uPadrao = padrao.Up != null && padrao.k != null && padrao.k > 0 ? padrao.Up / padrao.k : padrao.kAusente ? null : padrao.Up;
  const d = entrada.resolucao != null && entrada.resolucao > 0 ? entrada.resolucao : 0;
  const uResolucao = d > 0 ? d / Math.sqrt(12) : 0;
  const componentes: ComponenteCalculado[] = (entrada.componentes ?? []).map((c) => {
    const dist = (c.distribuicao ?? "RETANGULAR") as DistribuicaoIncerteza;
    const divisor = divisorDistribuicao(dist, c.divisor);
    const u = divisor > 0 ? Number(c.valor) / divisor : 0;
    const nu = c.grausLiberdade != null && Number.isFinite(c.grausLiberdade) ? c.grausLiberdade : null;
    return { nome: c.nome, valor: Number(c.valor), distribuicao: dist, divisor, u, nu };
  });
  const uOutras = Math.sqrt(componentes.reduce((s, c) => s + c.u ** 2, 0));
  const termos = [uA, uPadrao ?? 0, uResolucao, ...componentes.map((c) => c.u)];
  const uc = Math.sqrt(termos.reduce((s, u) => s + u ** 2, 0));
  const parcelas: Array<{ u: number; nu: number }> = [];
  if (nuA != null && uA !== 0) parcelas.push({ u: uA, nu: nuA });
  for (const c of componentes) if (c.nu != null && c.nu > 0 && c.u !== 0) parcelas.push({ u: c.u, nu: c.nu });
  let veff: number | null = null;
  if (parcelas.length) {
    const den = parcelas.reduce((s, p) => s + p.u ** 4 / p.nu, 0);
    veff = den > 0 ? uc ** 4 / den : null;
  }
  const fatorK = kDeVeff(veff);
  const uk = fatorK * uc;
  const aplicar = entrada.aplicarCorrecao === true;
  const correcao = aplicar ? Number(entrada.correcao ?? padrao.correcao ?? 0) : 0;
  const mediaCorrigida = media == null ? null : media + (Number.isFinite(correcao) ? correcao : 0);
  const vn = entrada.valorNominal ?? null;
  const erro = mediaCorrigida == null || vn == null ? null : mediaCorrigida - vn;
  const erroRelativoPct = erro == null || vn == null || vn === 0 ? null : (erro / vn) * 100;
  const vvc = entrada.vvc ?? (padrao.interpolado || padrao.Up != null ? (alvo ?? null) : null);
  const lim = limitesEfetivos(entrada.limite, vn, entrada.base, entrada.base === "VVC" ? (entrada.vvc ?? vvc) : vn);
  const regra: RegraDecisaoGum = entrada.regra === "CONSIDERANDO_U" ? "CONSIDERANDO_U" : "DIRETA";
  const decisao = mediaCorrigida == null ? { conformidade: "NAO_AVALIADO" as const, zonaIncerteza: false } : decidirConformidade(mediaCorrigida, uk, lim, regra);

  const memoria = {
    leituras,
    n,
    media,
    s,
    correcao,
    mediaCorrigida,
    componentes: componentes.map((c) => ({ valor: c.valor, distribuicao: c.distribuicao, divisor: c.divisor, u: c.u, nu: c.nu, nome: c.nome })),
    uA,
    uPadrao,
    Up: padrao.Up,
    uResolucao,
    uc,
    veff,
    k: fatorK,
    uk,
    erro,
    erroRelativoPct,
    limites: { min: lim.min, max: lim.max },
    regra,
    resultado: decisao.conformidade,
    zonaIncerteza: decisao.zonaIncerteza,
  };

  return {
    n,
    leituras,
    media,
    desvioPadrao: s,
    correcao,
    mediaCorrigida,
    uA,
    nuA,
    uPadrao,
    Up: padrao.Up,
    kPadrao: padrao.k,
    kPadraoAusente: padrao.kAusente,
    semPontoUnidade: padrao.semUnidade,
    interpolado: padrao.interpolado,
    uResolucao,
    componentes,
    uOutras,
    uc,
    veff,
    fatorK,
    uk,
    erro,
    erroRelativoPct,
    limiteMin: lim.min,
    limiteMax: lim.max,
    conformidade: decisao.conformidade,
    zonaIncerteza: decisao.zonaIncerteza,
    avisos,
    memoria,
  };
}
