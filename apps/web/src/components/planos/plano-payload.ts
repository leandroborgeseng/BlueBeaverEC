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

/** A janela deixa de ser “novo” e passa a ser o plano gravado, sem selo de alteração. */
export function janelaDoPlanoCriado(plano: { id: string; codigo?: number | null }) {
  return {
    title: `Plano ${plano.codigo ?? ""}`.trim(),
    key: `plano:${plano.id}`,
    payload: { id: plano.id, codigo: plano.codigo ?? null },
    dirty: false as const,
    dirtyCount: 0,
  };
}

/**
 * Depois de salvar o plano: o que fazer com janela flutuante / aba / rota.
 * - Salvar e fechar em FloatingWindow → fecha a janela (não a transforma no plano criado).
 * - Salvar e fechar em /gestao/planos-manutencao/novo → fecha a aba "Novo plano" e vai à lista.
 * - Salvar (sem fechar) em novo sem janela → troca a rota para o id criado.
 */
export function destinoAposSalvarPlano(opts: {
  fechar: boolean;
  planoId: "novo" | string;
  windowId?: string | null;
  criadoId?: string | null;
}): {
  atualizarJanelaCriada: boolean;
  fecharJanela: boolean;
  fecharAbaKey: string | null;
  navegarPara: string | null;
  substituirRota: string | null;
} {
  if (opts.fechar) {
    if (opts.windowId) {
      return {
        atualizarJanelaCriada: false,
        fecharJanela: true,
        fecharAbaKey: null,
        navegarPara: null,
        substituirRota: null,
      };
    }
    return {
      atualizarJanelaCriada: false,
      fecharJanela: false,
      fecharAbaKey: opts.planoId === "novo" ? "/gestao/planos-manutencao/novo" : null,
      navegarPara: "/gestao/planos-manutencao",
      substituirRota: null,
    };
  }
  if (opts.planoId === "novo" && opts.windowId) {
    return {
      atualizarJanelaCriada: true,
      fecharJanela: false,
      fecharAbaKey: null,
      navegarPara: null,
      substituirRota: null,
    };
  }
  if (opts.planoId === "novo" && !opts.windowId && opts.criadoId) {
    return {
      atualizarJanelaCriada: false,
      fecharJanela: false,
      fecharAbaKey: null,
      navegarPara: null,
      substituirRota: `/gestao/planos-manutencao/${opts.criadoId}`,
    };
  }
  return {
    atualizarJanelaCriada: false,
    fecharJanela: false,
    fecharAbaKey: null,
    navegarPara: null,
    substituirRota: null,
  };
}

function ladoEmBranco(valor: string) {
  const texto = valor.trim();
  return texto === "" || texto === "—" || texto === "-" || texto === "null";
}

/** O conflito lista campo vazio contra vazio. Essas linhas não são diferença. */
export function diferencasVisiveis(linhas: string[] | undefined | null): string[] {
  return (linhas ?? []).filter((linha) => {
    const seta = linha.indexOf("→");
    if (seta < 0) return true;
    const esq = linha.slice(0, seta);
    const anterior = esq.includes(":") ? esq.slice(esq.indexOf(":") + 1) : esq;
    return !(ladoEmBranco(anterior) && ladoEmBranco(linha.slice(seta + 1)));
  });
}
