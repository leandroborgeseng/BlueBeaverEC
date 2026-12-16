/**
 * Regras puras do ciclo de análise (L2a). Sem banco e sem gancho de plano.
 */
export const MSG_D9 = "Quem executou ou finalizou o laudo não pode aprová-lo.";
export const MSG_D10 = "Técnico e técnico restrito emitem laudos, mas não aprovam.";
export const MSG_OS_CANCELADA = "Laudo de OS cancelada não pode ser aprovado.";
export const MSG_PARECER = "Parecer obrigatório na reprovação.";
export const MSG_MOTIVO_DEVOLVER = "Motivo obrigatório para devolver o laudo.";
export const MSG_CERT_REVISADO_LAUDO = "Certificado do padrão foi revisado; atualize para a revisão vigente";

export type SeloLaudo = "RASCUNHO" | "EM ANÁLISE" | "APROVADO" | "REPROVADO" | "RETIFICADO";

export function seloLaudo(l: {
  statusDocumento?: string | null;
  statusAnalise?: string | null;
  revisaoNumero?: number | null;
}): SeloLaudo {
  if (l.statusDocumento !== "FINAL") return "RASCUNHO";
  if (l.statusAnalise === "APROVADO") return "APROVADO";
  if (l.statusAnalise === "REPROVADO") return "REPROVADO";
  if ((l.revisaoNumero ?? 0) > 0 && l.statusAnalise === "AGUARDANDO_ANALISE") return "RETIFICADO";
  if (l.statusAnalise === "AGUARDANDO_ANALISE") return "EM ANÁLISE";
  return "RASCUNHO";
}

export function textoSelo(selo: SeloLaudo): string {
  if (selo === "EM ANÁLISE") return "AGUARDANDO ANÁLISE";
  if (selo === "RETIFICADO") return "RETIFICADO";
  return selo;
}

/** D10: técnico e técnico restrito, e quem não tem nível de aprovação, não decidem. */
export function perfilPodeDecidir(args: {
  perfil?: string | null;
  nivelLaudos?: number | null;
}): { ok: true } | { ok: false; status: 403; message: string } {
  const perfil = args.perfil ?? "";
  if (perfil === "TECNICO" || perfil === "TECNICO_RESTRITO" || (args.nivelLaudos != null && args.nivelLaudos < 3)) {
    return { ok: false, status: 403, message: MSG_D10 };
  }
  return { ok: true };
}

/** D10 e, na aprovação, D9 (executor ou quem finalizou). */
export function decisaoAprovacao(args: {
  perfil?: string | null;
  userId: string;
  tecnicoUsuarioId?: string | null;
  finalizadoPorId?: string | null;
  nivelLaudos?: number | null;
}): { ok: true } | { ok: false; status: 403; message: string } {
  const perfil = perfilPodeDecidir(args);
  if (!perfil.ok) return perfil;
  if (
    (args.tecnicoUsuarioId && args.tecnicoUsuarioId === args.userId) ||
    (args.finalizadoPorId && args.finalizadoPorId === args.userId)
  ) {
    return { ok: false, status: 403, message: MSG_D9 };
  }
  return { ok: true };
}

export function ordenarFila<T extends { enviadoAnaliseEm?: string | Date | null; createdAt?: string | Date | null }>(rows: T[]): T[] {
  const t = (v?: string | Date | null) => (v ? new Date(v).getTime() : 0);
  return [...rows].sort((a, b) => t(a.enviadoAnaliseEm) - t(b.enviadoAnaliseEm) || t(a.createdAt) - t(b.createdAt));
}
