export type LinhaAuditoria = {
  campo: string;
  de: unknown;
  para: unknown;
  valorAnterior: string | null;
  valorNovo: string | null;
};

export function textoValor(v: unknown): string | null {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function linhasAuditoria(
  antes: Record<string, unknown>,
  depois: Record<string, unknown>,
  campos: string[],
): LinhaAuditoria[] {
  const out: LinhaAuditoria[] = [];
  for (const campo of campos) {
    const a = antes[campo] ?? null;
    const b = depois[campo] ?? null;
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    out.push({ campo, de: a, para: b, valorAnterior: textoValor(a), valorNovo: textoValor(b) });
  }
  return out;
}

export function horaConflito(em: Date | string | null | undefined): string {
  if (!em) return "--:--";
  const d = em instanceof Date ? em : new Date(em);
  if (Number.isNaN(d.getTime())) return "--:--";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function mensagemConflito(nome: string, em: Date | string | null | undefined): string {
  const quem = nome.trim() || "outra pessoa";
  return `Este registro foi alterado por ${quem} às ${horaConflito(em)} enquanto você editava.`;
}

export function conflitoSeVersao(
  versaoAtual: number,
  versaoEnviada: unknown,
  ctx: { nome?: string | null; em?: Date | string | null; forcar?: boolean },
) {
  if (ctx.forcar) return null;
  if (versaoEnviada == null || versaoEnviada === "") return null;
  const n = typeof versaoEnviada === "number" ? versaoEnviada : Number(versaoEnviada);
  if (!Number.isFinite(n)) return null;
  if (n === versaoAtual) return null;
  const nome = ctx.nome?.trim() || "outra pessoa";
  const em = ctx.em == null ? null : ctx.em instanceof Date ? ctx.em.toISOString() : String(ctx.em);
  return {
    statusCode: 409 as const,
    code: "VERSAO" as const,
    message: mensagemConflito(nome, ctx.em ?? null),
    versaoAtual,
    alteradoPor: nome,
    alteradoEm: em,
  };
}
