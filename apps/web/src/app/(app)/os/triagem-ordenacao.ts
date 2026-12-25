/** N33 — pendentes primeiro, por criticidade; recusadas/tratadas depois. */
export const URG_RANK_TRIAGEM: Record<string, number> = {
  PARADA_CRITICA: 0,
  CRITICA: 1,
  URGENTE: 1,
  ALTA: 2,
  MEDIA: 3,
  BAIXA: 4,
};

export type SolicitacaoOrdenavel = {
  status: string;
  urgencia: string;
  protocolo: string;
};

export function ordenarTriagemSolicitacoes<T extends SolicitacaoOrdenavel>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const rankStatus = (s: string) => (s === "PENDENTE" ? 0 : 1);
    const rs = rankStatus(a.status) - rankStatus(b.status);
    if (rs !== 0) return rs;
    const ua = URG_RANK_TRIAGEM[a.urgencia] ?? 9;
    const ub = URG_RANK_TRIAGEM[b.urgencia] ?? 9;
    if (ua !== ub) return ua - ub;
    return String(b.protocolo).localeCompare(String(a.protocolo), "pt-BR");
  });
}
