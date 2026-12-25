/**
 * Formatadores pt-BR centralizados (N25).
 * Moeda, percentual, número, pluralização e durações legíveis.
 */

export function formatarMoeda(valor: number | null | undefined): string {
  if (valor == null || !Number.isFinite(Number(valor))) return "—";
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarPercentual(
  valor: number | null | undefined,
  opts?: { casas?: number; jaFracao?: boolean },
): string {
  if (valor == null || !Number.isFinite(Number(valor))) return "—";
  const casas = opts?.casas ?? 1;
  let n = Number(valor);
  if (opts?.jaFracao) n = n * 100;
  return `${n.toLocaleString("pt-BR", {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })}%`;
}

/** Número sem zero à esquerda (`0009` → `9`). */
export function formatarNumero(
  valor: number | null | undefined,
  opts?: { casas?: number; minimoCasas?: number },
): string {
  if (valor == null || !Number.isFinite(Number(valor))) return "—";
  const n = Number(valor);
  const max = opts?.casas;
  const min = opts?.minimoCasas ?? (max != null ? Math.min(max, 0) : undefined);
  if (max != null) {
    return n.toLocaleString("pt-BR", {
      minimumFractionDigits: min ?? 0,
      maximumFractionDigits: max,
    });
  }
  if (Number.isInteger(n)) return n.toLocaleString("pt-BR");
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

export function pluralizar(
  n: number,
  singular: string,
  plural?: string,
): string {
  const p = plural ?? `${singular}s`;
  const contagem = formatarNumero(n);
  return `${contagem} ${Math.abs(n) === 1 ? singular : p}`;
}

/**
 * Duração legível a partir de horas (fracionárias ok).
 * Ex.: 840 → "840 h"; 722.7 → "722 h 42 min"; 0.5 → "30 min".
 */
export function formatarDuracaoHoras(horas: number | null | undefined): string {
  if (horas == null || !Number.isFinite(Number(horas))) return "—";
  const totalMin = Math.round(Math.abs(Number(horas)) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h <= 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Duração a partir de minutos totais. */
export function formatarDuracaoMinutos(minutos: number | null | undefined): string {
  if (minutos == null || !Number.isFinite(Number(minutos))) return "—";
  return formatarDuracaoHoras(Number(minutos) / 60);
}

/** Dias legíveis: "1 dia" / "30 dias" / "30 dias de atraso". */
export function formatarDias(
  dias: number | null | undefined,
  opts?: { sufixo?: string },
): string {
  if (dias == null || !Number.isFinite(Number(dias))) return "—";
  const n = Math.abs(Math.trunc(Number(dias)));
  const base = pluralizar(n, "dia");
  return opts?.sufixo ? `${base} ${opts.sufixo}` : base;
}

/**
 * Texto de vigência de contrato (N36).
 * diasRestantes < 0 → "Vencido há N dia(s)"; >= 0 → "Vence em N dia(s)".
 */
export function formatarVigenciaContrato(diasRestantes: number | null | undefined): string {
  if (diasRestantes == null || !Number.isFinite(Number(diasRestantes))) return "";
  const d = Math.trunc(Number(diasRestantes));
  if (d < 0) {
    const n = Math.abs(d);
    return n === 1 ? "Vencido há 1 dia" : `Vencido há ${n} dias`;
  }
  if (d === 0) return "Vence hoje";
  return d === 1 ? "Vence em 1 dia" : `Vence em ${d} dias`;
}

/** Rótulo de mês curto: "2026-12" → "dez/26". */
export function formatarMesCurto(chave: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(chave.trim());
  if (!m) return chave;
  const meses = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const idx = Number(m[2]) - 1;
  if (idx < 0 || idx > 11) return chave;
  return `${meses[idx]}/${m[1].slice(2)}`;
}

/** Célula compacta previsto/realizado: "0/3" ou "–" quando não há previsão. */
export function formatarPrevistoRealizado(p: number, r: number, temPrevisao: boolean): string {
  if (!temPrevisao) return "–";
  return `${formatarNumero(r)}/${formatarNumero(p)}`;
}

/** Descrição acessível da célula previsto/realizado. */
export function descreverPrevistoRealizado(
  p: number,
  r: number,
  temPrevisao: boolean,
  percentual: number | null,
): string {
  if (!temPrevisao) return "Sem previsão neste mês";
  const pct =
    percentual == null
      ? ""
      : `, ${Math.round(percentual)} por cento realizado`;
  return `Previsto ${p}, realizado ${r}${pct}`;
}
