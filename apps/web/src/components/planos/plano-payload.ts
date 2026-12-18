/** Campos de PlanoBody. Fora desta lista a API recusa o JSON (forbidNonWhitelisted). */
export const CAMPOS_CORPO_PLANO = [
  "descricao",
  "status",
  "abrirComoExterna",
  "abrangencia",
  "rondaSetores",
  "rondaEquipamentos",
  "tipoAtividade",
  "oficina",
  "prioridade",
  "responsavelId",
  "ocorrenciaPadrao",
  "causaPadrao",
  "pendenciaPadrao",
  "procedimentoId",
  "fornecedorServicoExternoId",
  "contratoId",
  "observacao",
  "exigirChecklist",
  "monitoramentoCorporativo",
  "usaPeriodicidadeTempo",
  "periodicidadeAcordadaFornecedor",
  "periodicidadeValor",
  "periodicidadeUnidade",
  "notificarDiasAntes",
  "periodicidadeIdealValor",
  "periodicidadeIdealUnidade",
  "notificarIdealDiasAntes",
  "regraSabado",
  "regraDomingo",
  "regraFeriado",
  "usarFechamentoQualquerOs",
  "parametroProxima",
  "emailsExternos",
] as const;

/** Copia só os campos do formulário. id, relações e carimbos da API ficam de fora. */
export function formularioPlano<T extends Record<string, unknown>>(base: T, bruto?: Record<string, unknown> | null): T & { codigo?: number } {
  const next = { ...base };
  const src = bruto ?? {};
  for (const key of Object.keys(base)) {
    if (src[key] != null) (next as Record<string, unknown>)[key] = src[key];
  }
  const codigo = src.codigo;
  return typeof codigo === "number" ? { ...next, codigo } : next;
}

export function corpoPlano(
  form: Record<string, unknown>,
  opts: { novo?: boolean; versaoRegistro?: number | null; forcar?: boolean } = {},
) {
  const body: Record<string, unknown> = {};
  for (const key of CAMPOS_CORPO_PLANO) {
    if (key in form) body[key] = form[key];
  }
  body.usarFechamentoQualquerOs = false;
  body.responsavelId = form.responsavelId || null;
  body.procedimentoId = form.procedimentoId || null;
  body.fornecedorServicoExternoId = form.fornecedorServicoExternoId || null;
  body.contratoId = form.contratoId || null;
  body.periodicidadeIdealValor = form.periodicidadeIdealValor === "" ? null : Number(form.periodicidadeIdealValor);
  body.notificarIdealDiasAntes = form.notificarIdealDiasAntes === "" ? null : Number(form.notificarIdealDiasAntes);
  body.periodicidadeValor = Number(form.periodicidadeValor);
  body.notificarDiasAntes = form.notificarDiasAntes === null ? null : Number(form.notificarDiasAntes);
  if (!opts.novo) body.versaoRegistro = opts.versaoRegistro;
  body.forcar = opts.forcar === true;
  return body;
}

/** A resposta de RH traz id, planoId e minutos. O PUT só aceita serviço e quantidade. */
export function linhasRh(items: Array<Record<string, unknown>>) {
  return items.map((r) => ({ servico: String(r.servico ?? ""), quantidade: String(r.quantidade ?? "") }));
}
