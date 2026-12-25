/**
 * Catálogo central de erros HTTP amigáveis (N09).
 * Detalhes técnicos ficam só no console — nunca na UI.
 */

export const ERRO_HTTP = {
  401: "E-mail ou senha incorretos.",
  403: "Seu perfil não tem acesso a esta ação.",
  404: "Registro não encontrado.",
  409: "Este registro foi alterado por outra pessoa. Recarregue e tente de novo.",
  422: "Revise os campos destacados e tente de novo.",
  500: "Não foi possível concluir. Tente de novo.",
  rede: "Não foi possível concluir. Tente de novo.",
} as const;

const TECNICO =
  /must be an email|should not be empty|must be a string|must be longer|must be a number|internal server error|erro \d{3}|\/api\/|validation failed|bad request|unauthorized|forbidden|not found|econnrefused|failed to fetch|networkerror|load failed/i;

function textoBruto(raw: unknown): string {
  if (Array.isArray(raw)) return raw.map(String).join(" · ");
  if (typeof raw === "string") return raw;
  if (raw instanceof Error) return raw.message;
  return "";
}

function parecePortugues(text: string): boolean {
  return (
    /[áàâãéêíóôõúç]/i.test(text) ||
    /\b(não|senha|e-mail|perfil|registro|campo|lista|indisponível|tente|falha|erro ao)\b/i.test(text) ||
    /ZZTESTE/i.test(text)
  );
}

/** Remove rotas, códigos HTTP e mensagens de DTO em inglês. */
export function mensagemAmigavel(raw: unknown, status?: number): string {
  const text = textoBruto(raw).trim();

  // 401/403: sempre mensagem padrão de acesso (nunca vazar detalhe técnico).
  if (status === 401) return ERRO_HTTP[401];
  if (status === 403) return ERRO_HTTP[403];
  if (status === 404 && (!text || TECNICO.test(text))) return ERRO_HTTP[404];
  if (status === 409 && (!text || TECNICO.test(text))) return ERRO_HTTP[409];

  if (!text) {
    if (status === 422 || status === 400) return ERRO_HTTP[422];
    if (status != null && status >= 500) return ERRO_HTTP[500];
    return ERRO_HTTP[500];
  }

  if (TECNICO.test(text)) {
    if (status === 400 || status === 422) return ERRO_HTTP[422];
    if (/unauthorized|401/i.test(text)) return ERRO_HTTP[401];
    if (/forbidden|403/i.test(text)) return ERRO_HTTP[403];
    return ERRO_HTTP[500];
  }

  // Mensagens já em português do backend (ou fixtures ZZTESTE) passam — inclusive em 500.
  if (parecePortugues(text)) return text;

  if (/^[A-Za-z0-9_ .\-/:[\]{}'",]+$/.test(text) && /[A-Za-z]{4,}/.test(text)) {
    if (status === 400 || status === 422) return ERRO_HTTP[422];
    return ERRO_HTTP[500];
  }

  return text;
}

export function logErroTecnico(contexto: string, err: unknown, status?: number) {
  if (typeof console !== "undefined") {
    console.error(`[${contexto}]`, status ?? "", err);
  }
}

/** Extrai status e mensagem amigável de um Error lançado por `api()`. */
export function erroDeApi(err: unknown, contexto = "api"): string {
  const status =
    err && typeof err === "object" && "status" in err
      ? Number((err as { status?: number }).status)
      : undefined;
  const raw = err instanceof Error ? err.message : err;
  logErroTecnico(contexto, err, status);
  return mensagemAmigavel(raw, status);
}
