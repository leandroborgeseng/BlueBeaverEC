/** Título e módulo da aba, iguais aos itens do menu quando a rota é conhecida. */

const TITLES: Record<string, { title: string; module: string }> = {
  "/dashboard": { title: "Início", module: "Dashboard" },
  "/equipamentos": { title: "Equipamentos", module: "Equipamentos" },
  "/cadastros?tab=planos": { title: "Plano de Descrições", module: "Equipamentos" },
  "/cadastros?tab=fabricantes": { title: "Fabricantes", module: "Equipamentos" },
  "/cadastros?tab=modelos": { title: "Modelos", module: "Equipamentos" },
  "/cadastros": { title: "Fabricantes", module: "Equipamentos" },
  "/cadastros?tab=setores": { title: "Cadastros Básicos", module: "Equipamentos" },
  "/cadastros?tab=localizacoes": { title: "Localizações", module: "Equipamentos" },
  "/cadastros?tab=fornecedores": { title: "Fornecedores do cadastro", module: "Equipamentos" },
  "/equipamentos/novos-modelos": { title: "Novos Modelos e Fabricantes", module: "Equipamentos" },
  "/equipamentos/custo-substituicao": { title: "Custo de Substituição", module: "Equipamentos" },
  "/instrumentos": { title: "Rastreabilidade dos Padrões", module: "Equipamentos" },
  "/equipamentos/padroes-preferenciais": { title: "Padrões Preferenciais", module: "Equipamentos" },
  "/equipamentos/sem-instalacao": { title: "Equipamentos Sem Data de Instalação", module: "Equipamentos" },
  "/equipamentos/relatorios": { title: "Relatórios", module: "Equipamentos" },
  "/equipamentos/transporte": { title: "Transporte", module: "Equipamentos" },
  "/equipamentos/obsolescencia": { title: "Obsolescência", module: "Equipamentos" },
  "/equipamentos/ficha-vida": { title: "Ficha Vida", module: "Equipamentos" },
  "/laudos": { title: "Laudos", module: "Equipamentos" },
  "/laudos/analise": { title: "Certificados Aguardando Análise", module: "Equipamentos" },
  "/laudos/novo": { title: "Novo Laudo", module: "Equipamentos" },
  "/procedimentos-laudo": { title: "Procedimentos de Manutenção", module: "Equipamentos" },
  "/os": { title: "Ordens de Serviço", module: "Ordens de Serviço" },
  "/os/area": { title: "Área de trabalho", module: "Ordens de Serviço" },
  "/os/nova": { title: "Nova OS", module: "Ordens de Serviço" },
  "/os/rapida": { title: "OS Rápida", module: "Ordens de Serviço" },
  "/os/dominios": { title: "Domínios da OS", module: "Ordens de Serviço" },
  "/os/auditoria": { title: "Auditoria de OS", module: "Ordens de Serviço" },
  "/os/filas": { title: "Filas de OS", module: "Ordens de Serviço" },
  "/os/nao-atribuidas": { title: "Não atribuídas", module: "Ordens de Serviço" },
  "/os/quadro-processos": { title: "Quadro de Processos", module: "Ordens de Serviço" },
  "/os/triagem-solicitacoes": { title: "Triagem de Solicitações", module: "Ordens de Serviço" },
  "/gestao/cronograma-manutencao": { title: "Cronograma de Manutenção", module: "Gestão da Manutenção" },
  "/gestao/planos-manutencao": { title: "Planos de Manutenção", module: "Gestão da Manutenção" },
  "/gestao/planos-manutencao/planejamento": { title: "Planejamento", module: "Gestão da Manutenção" },
  "/gestao/planos-manutencao/previsto-realizado": { title: "Previsto × realizado", module: "Gestão da Manutenção" },
  "/gestao/planos-manutencao/previstas": { title: "Previstas", module: "Gestão da Manutenção" },
  "/gestao/planos-manutencao/novo": { title: "Novo plano", module: "Gestão da Manutenção" },
  "/contratos": { title: "Contratos", module: "Gestão da Manutenção" },
  "/fornecedores": { title: "Fornecedores", module: "Gestão da Manutenção" },
  "/atendimentos-externos": { title: "Assistência externa", module: "Gestão da Manutenção" },
  "/pessoas": { title: "Colaboradores", module: "Gestão da Manutenção" },
  "/certificados": { title: "Certificados", module: "Gestão da Manutenção" },
  "/biblioteca-pops": { title: "Biblioteca de POPs", module: "Gestão da Manutenção" },
  "/qualidade": { title: "Docs, treinamentos e segurança", module: "Gestão da Manutenção" },
  "/estoque": { title: "Estoque", module: "Estoque" },
  "/financeiro": { title: "Financeiro", module: "Financeiro" },
  "/config": { title: "Usuários", module: "Config" },
  "/gestao/relatorios": { title: "Relatórios Executivos", module: "Gestão da Manutenção" },
  "/gestao/dashboard-executivo": { title: "Dashboard executivo", module: "Evolução Estratégica" },
  "/auditorias": { title: "Auditorias", module: "Evolução Estratégica" },
  "/portal/abrir-solicitacao": { title: "Abrir solicitação", module: "Portal Solicitante" },
  "/portal/cronograma": { title: "Cronograma de Manutenção", module: "Portal Solicitante" },
  "/portal/documentos": { title: "Relatórios de serviço", module: "Portal Solicitante" },
  "/portal/inventario": { title: "Inventário do Setor", module: "Portal Solicitante" },
  "/portal/os-abertas": { title: "OS abertas", module: "Portal Solicitante" },
  "/qualidade/alertas": { title: "Alertas de campo", module: "Gestão da Manutenção" },
  "/qualidade/documentos": { title: "Documentos", module: "Gestão da Manutenção" },
  "/qualidade/ocorrencias": { title: "Ocorrências", module: "Gestão da Manutenção" },
  "/qualidade/treinamentos": { title: "Treinamentos", module: "Gestão da Manutenção" },
  "/gestao/avaliacao-maturidade": { title: "Avaliação de Maturidade", module: "Evolução Estratégica" },
  "/gestao/capex": { title: "CAPEX e Plano Diretor", module: "Evolução Estratégica" },
  "/gestao/conformidade": { title: "Conformidade e POPs", module: "Evolução Estratégica" },
  "/gestao/indicadores": { title: "Indicadores", module: "Evolução Estratégica" },
  "/gestao/jornada-evolucao": { title: "Jornada de Evolução", module: "Evolução Estratégica" },
  "/gestao/mapeamento-planos": { title: "Mapeamento de planos", module: "Gestão da Manutenção" },
  "/config/feriados": { title: "Feriados", module: "Config" },
};

const PREFIXES: Array<{ prefix: string; title: string; module: string }> = [
  { prefix: "/fornecedores/", title: "Fornecedor", module: "Gestão da Manutenção" },
  { prefix: "/instrumentos/", title: "Padrão", module: "Equipamentos" },
  { prefix: "/portal/os/", title: "Solicitação", module: "Portal Solicitante" },
  { prefix: "/gestao/planos-manutencao/", title: "Plano de manutenção", module: "Gestão da Manutenção" },
];

function byPrefix(pathname: string) {
  return PREFIXES.find((item) => pathname.startsWith(item.prefix));
}

export function tabKey(pathname: string, search = "") {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const keep = new URLSearchParams();
  for (const name of ["tab", "aba", "id"]) {
    const value = q.get(name);
    if (value) keep.set(name, value);
  }
  const rest = keep.toString();
  return rest ? `${pathname}?${rest}` : pathname;
}

export function titleForPath(pathname: string, search = "") {
  const key = tabKey(pathname, search);
  return TITLES[key]?.title ?? TITLES[pathname]?.title ?? byPrefix(pathname)?.title ?? humanize(pathname);
}

export function moduleForPath(pathname: string, search = "") {
  const key = tabKey(pathname, search);
  return TITLES[key]?.module ?? TITLES[pathname]?.module ?? byPrefix(pathname)?.module ?? "Geral";
}

function humanize(pathname: string) {
  const seg = pathname.split("/").filter(Boolean).pop() ?? "Tela";
  const text = decodeURIComponent(seg).replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
