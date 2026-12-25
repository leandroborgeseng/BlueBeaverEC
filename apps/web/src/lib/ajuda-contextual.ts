/**
 * Ajuda contextual por rota (N37) — o que fazer na tela e atalhos úteis.
 */

export type AjudaContexto = {
  titulo: string;
  oQueFazer: string[];
  ondeAcoes: string[];
  atalhos: string[];
};

const PADRAO: AjudaContexto = {
  titulo: "Ajuda do workspace",
  oQueFazer: [
    "Use a barra lateral para abrir módulos (OS, equipamentos, gestão).",
    "Janelas flutuantes guardam o registro em edição sem perder o contexto da lista.",
  ],
  ondeAcoes: [
    "Busca global: Ctrl+K na barra superior.",
    "Notificações: sino à direita; alertas do mesmo assunto ficam agrupados.",
    "Favoritos e recentes: ícones ao lado da busca.",
  ],
  atalhos: [
    "Ctrl+Tab — próxima janela/aba",
    "F2 — alternar Consultar / Alterar",
    "Ctrl+S — salvar",
    "Alt+W — fechar janela",
    "Ctrl+/ — atalhos do workspace",
  ],
};

const POR_PREFIXO: Array<{ test: (path: string) => boolean; ajuda: AjudaContexto }> = [
  {
    test: (p) => p.startsWith("/os"),
    ajuda: {
      titulo: "Ajuda · Ordens de serviço",
      oQueFazer: [
        "Filtre por situação, prioridade ou só atrasadas.",
        "Abra uma OS em janela para consultar ou alterar sem sair da lista.",
        "Use Filas para ver contagens e ir direto à área, triagem ou não atribuídas.",
      ],
      ondeAcoes: [
        "Nova OS: botão primário no cabeçalho da lista.",
        "Atribuir / mudar status: na própria janela da OS ou em Não atribuídas.",
        "Triagem: /os/triagem-solicitacoes para pedidos do portal.",
      ],
      atalhos: PADRAO.atalhos,
    },
  },
  {
    test: (p) => p.startsWith("/equipamentos"),
    ajuda: {
      titulo: "Ajuda · Equipamentos",
      oQueFazer: [
        "Busque por TAG, patrimônio ou nome.",
        "Abra o cadastro em janela; use Log e Propriedades na barra da janela.",
      ],
      ondeAcoes: [
        "Novo equipamento: ação no cabeçalho.",
        "Documentos e ciclo de vida: abas dentro do editor.",
      ],
      atalhos: PADRAO.atalhos,
    },
  },
  {
    test: (p) => p.startsWith("/gestao"),
    ajuda: {
      titulo: "Ajuda · Gestão",
      oQueFazer: [
        "Acompanhe maturidade, conformidade, indicadores e CAPEX nesta área.",
        "Telas estratégicas mostram progresso e a próxima ação recomendada.",
      ],
      ondeAcoes: [
        "Dashboard executivo: iniciar ou continuar a avaliação de maturidade.",
        "Conformidade: evidencie requisitos pendentes no topo da tela.",
        "Relatórios: gere PDF ou planilha a partir dos modelos.",
      ],
      atalhos: PADRAO.atalhos,
    },
  },
  {
    test: (p) => p.startsWith("/financeiro"),
    ajuda: {
      titulo: "Ajuda · Financeiro",
      oQueFazer: [
        "Veja totais por tipo e o detalhamento por equipamento, setor ou centro de custo.",
        "Exporte o extrato quando precisar conferir lançamentos.",
      ],
      ondeAcoes: ["Troque o agrupamento pelos botões acima do detalhamento."],
      atalhos: PADRAO.atalhos,
    },
  },
  {
    test: (p) => p.startsWith("/config"),
    ajuda: {
      titulo: "Ajuda · Configurações",
      oQueFazer: [
        "Ajuste dados da organização, usuários e permissões por módulo.",
        "O valor/hora da mão de obra alimenta custos de OS quando preenchido.",
      ],
      ondeAcoes: ["Abas Organização, Usuários e Logs no topo da tela."],
      atalhos: PADRAO.atalhos,
    },
  },
  {
    test: (p) => p.startsWith("/portal"),
    ajuda: {
      titulo: "Ajuda · Portal do solicitante",
      oQueFazer: [
        "Acompanhe suas solicitações e OS do setor.",
        "Se aparecer falta de acesso, volte à lista de minhas OS.",
      ],
      ondeAcoes: ["Comentários e anexos ficam no detalhe da OS."],
      atalhos: ["Use a navegação do portal para voltar à lista."],
    },
  },
  {
    test: (p) => p.startsWith("/dashboard") || p === "/",
    ajuda: {
      titulo: "Ajuda · Início",
      oQueFazer: [
        "Os cartões mostram a situação atual do parque e das OS.",
        "Listas de atenção levam direto à OS ou ao equipamento.",
      ],
      ondeAcoes: ["Atalhos para filas e módulos ficam nos painéis abaixo dos KPIs."],
      atalhos: PADRAO.atalhos,
    },
  },
];

export function ajudaParaRota(pathname: string | null | undefined): AjudaContexto {
  const path = String(pathname || "/");
  for (const row of POR_PREFIXO) {
    if (row.test(path)) return row.ajuda;
  }
  return PADRAO;
}
