/**
 * Montagem do payload do PDF Effort a partir do laudo (respostas + snapshot + medições).
 * Funções puras — testáveis sem Nest/Prisma.
 */
import { chaveMedicao, type ItemSnapshotMedicao } from "./laudo-medicoes";
import type { RespostaChecklist } from "./laudo-regras";
import type { ChecklistPdfItem, MedicaoPdfLinha } from "./certificado-laudo-pdf";

export type RespostaPdf = Pick<
  RespostaChecklist,
  "id" | "pergunta" | "tipo" | "status" | "unidade" | "valor" | "valorMedido" | "media" | "leituras" | "observacao"
>;

export type MedicaoLinhaDb = {
  itemId: string;
  pontoId: string;
  vn?: number | null;
  leituras?: unknown;
  media?: number | null;
  mediaCorrigida?: number | null;
  desvioPadrao?: number | null;
  fatorK?: number | null;
  uk?: number | null;
  uA?: number | null;
  uResolucao?: number | null;
  uPadrao?: number | null;
  uc?: number | null;
  erro?: number | null;
  erroRelativoPct?: number | null;
  limiteMin?: number | null;
  limiteMax?: number | null;
  conformidade?: string | null;
  memoria?: unknown;
};

/** Evita "CREA:CREA-..." quando o cadastro já traz o prefixo. */
export function formatarCreaRegistro(registro?: string | null): string | null {
  const raw = registro?.trim();
  if (!raw) return null;
  const semPrefixo = raw.replace(/^CREA[\s:\-]*/i, "").trim();
  if (!semPrefixo) return null;
  return `CREA:${semPrefixo}`;
}

function leituraAmbiental(r: RespostaPdf): string {
  const n =
    (typeof r.valorMedido === "number" && Number.isFinite(r.valorMedido) ? r.valorMedido : null) ??
    (typeof r.media === "number" && Number.isFinite(r.media) ? r.media : null) ??
    (typeof r.valor === "number" && Number.isFinite(r.valor) ? r.valor : null) ??
    (typeof r.valor === "string" && r.valor.trim() && Number.isFinite(Number(r.valor)) ? Number(r.valor) : null) ??
    (Array.isArray(r.leituras)
      ? r.leituras.find((x): x is number => typeof x === "number" && Number.isFinite(x))
      : null);
  if (n == null) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
}

function pontoAmbiental(r: RespostaPdf): string {
  const u = (r.unidade ?? "").toUpperCase();
  const id = r.id ?? "";
  const pergunta = r.pergunta ?? "";
  if (id.endsWith(":ur") || u.includes("UR") || /umidade/i.test(pergunta)) {
    return "UMIDADE RELATIVA (UR (%))";
  }
  if (id.endsWith(":t") || u.includes("°C") || u.includes("ºC") || /temperatura/i.test(pergunta)) {
    return "TEMPERATURA (ºC)";
  }
  return (pergunta || "Ambiente").toUpperCase();
}

function ehRespostaAmbiental(r: RespostaPdf): boolean {
  if (r.tipo !== "numero") return false;
  const id = r.id ?? "";
  const u = (r.unidade ?? "").toUpperCase();
  const pergunta = r.pergunta ?? "";
  return (
    id.endsWith(":t") ||
    id.endsWith(":ur") ||
    u === "°C" ||
    u === "ºC" ||
    u.includes("%UR") ||
    u === "%UR" ||
    /temperatura|umidade/i.test(pergunta)
  );
}

/** Condições ambientais a partir das respostas achatadas (AMBIENTE → numero :t/:ur). */
export function mapearCondicoesAmbientaisDeRespostas(
  respostas: RespostaPdf[] | null | undefined,
): Array<{ ponto: string; leitura: string }> {
  return (respostas ?? []).filter(ehRespostaAmbiental).map((r) => ({
    ponto: pontoAmbiental(r),
    leitura: leituraAmbiental(r),
  }));
}

/** Verificações gerais (QUALITATIVA → check) para a tabela ✓/X. */
export function mapearChecklistDeRespostas(
  respostas: RespostaPdf[] | null | undefined,
): ChecklistPdfItem[] {
  return (respostas ?? [])
    .filter((r) => r.tipo === "check" || r.tipo === "aprovado_reprovado")
    .map((r) => {
      const status = (r.status ?? "").toUpperCase();
      let ok: boolean | null = null;
      if (status === "SIM" || status === "APROVADO") ok = true;
      else if (status === "NAO" || status === "REPROVADO") ok = false;
      return {
        item: r.pergunta?.trim() || "—",
        ok,
        observacao: r.observacao?.trim() || "",
      };
    });
}

/** Unidade do ponto no snapshot achatado (`itemId:pontoId`). */
export function unidadeMedicaoDoSnapshot(
  itens: ItemSnapshotMedicao[] | null | undefined,
  itemId: string,
  pontoId: string,
): string | null {
  const chave = chaveMedicao(itemId, pontoId);
  const it = (itens ?? []).find((x) => x.id === chave || x.id === itemId);
  const u = it?.unidade?.trim();
  return u || null;
}

export function tituloMedicaoDoSnapshot(
  itens: ItemSnapshotMedicao[] | null | undefined,
  itemId: string,
  pontoId: string,
  fallback: string,
): string {
  const chave = chaveMedicao(itemId, pontoId);
  const it = (itens ?? []).find((x) => x.id === chave || x.id === itemId);
  return it?.pergunta?.trim() || fallback;
}

/** Medições do PDF com unidade/título vindos do procedimento congelado. */
export function mapearMedicoesCertificadoPdf(
  medicoes: MedicaoLinhaDb[],
  itensSnapshot: ItemSnapshotMedicao[] | null | undefined,
): MedicaoPdfLinha[] {
  return medicoes.map((m) => {
    const fallbackTitulo = `${m.vn ?? m.pontoId}`;
    return {
      titulo: tituloMedicaoDoSnapshot(itensSnapshot, m.itemId, m.pontoId, fallbackTitulo),
      unidade: unidadeMedicaoDoSnapshot(itensSnapshot, m.itemId, m.pontoId),
      vn: m.vn,
      leituras: Array.isArray(m.leituras) ? (m.leituras as number[]) : [],
      media: m.media,
      mediaCorrigida: m.mediaCorrigida,
      desvioPadrao: m.desvioPadrao,
      fatorK: m.fatorK,
      uk: m.uk,
      uA: m.uA,
      uResolucao: m.uResolucao,
      uPadrao: m.uPadrao,
      uc: m.uc,
      erro: m.erro,
      erroRelativoPct: m.erroRelativoPct,
      limiteMin: m.limiteMin,
      limiteMax: m.limiteMax,
      conformidade: m.conformidade,
      memoria: (m.memoria as Record<string, unknown>) ?? null,
    };
  });
}
