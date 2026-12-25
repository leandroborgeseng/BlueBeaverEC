/**
 * Dicionário único de situações/status (N11).
 * Todo valor de enum exibido na UI deve ter tradução sem "_" aqui.
 */

export type StatusTom = "neutro" | "andamento" | "atencao" | "critico" | "concluido";

export type StatusEntrada = {
  label: string;
  tom: StatusTom;
};

/** Valores conhecidos (enums Prisma + unions TS) que a UI pode exibir. */
export const STATUS_ENUM_VALUES = [
  // StatusOS
  "NAO_ATRIBUIDA",
  "ABERTA",
  "EM_ANDAMENTO",
  "AGUARDANDO",
  "CONCLUIDA",
  "CANCELADA",
  // PrioridadeOS / UrgenciaSolicitacao / Criticidade
  "BAIXA",
  "MEDIA",
  "ALTA",
  "URGENTE",
  "PARADA_CRITICA",
  // StatusSolicitacao
  "PENDENTE",
  "CONVERTIDA",
  "RECUSADA",
  // SituacaoEquipamento
  "ATIVO",
  "EM_GARANTIA",
  "EM_GARANTIA_ESTENDIDA",
  "INATIVO",
  "ARQUIVADO",
  // CondicaoUsoEquipamento
  "APTO",
  "RESTRITO",
  "PARADO",
  // PropriedadeEquipamento
  "PROPRIO",
  "LOCADO",
  "COMODATO",
  "OUTRO",
  // ResultadoLaudo / análise
  "APROVADO",
  "REPROVADO",
  "APROVADO_COM_RESSALVAS",
  "PENDENTE_ASSINATURA",
  "NAO_AVALIADO",
  "AGUARDANDO_ANALISE",
  // StatusDocumentoLaudo / procedimento
  "RASCUNHO",
  "FINAL",
  "PUBLICADO",
  // StatusCertificado (+ SEM_CERTIFICADO)
  "VALIDO",
  "A_VENCER",
  "VENCIDO",
  "SEM_CERTIFICADO",
  // Planos
  "PAUSADO",
  "SUSPENSO",
  "DESATIVADO",
  "PREVISTA",
  "VENCIDA",
  "OS_GERADA",
  "EXECUTADA",
  "OS_ABERTA",
  "REALIZADA",
  "NAO_REALIZADA",
  "BLOQUEADA",
  "AGUARDANDO_LAUDO",
  "OK",
  "FALHA",
  // Contratos / atendimento
  "VIGENTE",
  "ORCAMENTO",
  "ORCAMENTO_RECEBIDO",
  "DECISAO",
  "ENVIADO",
  "AGUARDANDO_RETORNO",
  "RETORNADO",
  "CONFERENCIA",
  "LIBERADO",
  // Auditoria / NC / conformidade
  "PLANEJADA",
  "EM_EXECUCAO",
  "EM_ACAO",
  "FECHADA",
  "CONFORME",
  "PARCIAL",
  "NAO_CONFORME",
  "SEM_EVIDENCIA",
  // Documentos controlados / ocorrência / alerta
  "OBSOLETO",
  "EM_INVESTIGACAO",
  "ACOES_EM_ANDAMENTO",
  "ABERTO",
  "CONCLUIDO",
  // Capex
  "PROPOSTO",
  "EXECUTADO",
  // Componentes recuperados
  "EM_RASTREAMENTO",
  "REAPROVEITADO",
  "DESCARTADO",
  // Estoque / auxiliares
  "ABAIXO_DO_MINIMO",
  "ATRASADA",
  "AGUARDANDO_PECA",
  "SOBRECARGA",
  "APROVADA",
  "SEM_VALIDADE",
  // Checklist
  "SIM",
  "NAO",
  "NA",
  // Visibilidade
  "PUBLICO",
  "INTERNO",
] as const;

export type StatusEnumValue = (typeof STATUS_ENUM_VALUES)[number];

export const STATUS_DICT: Record<StatusEnumValue, StatusEntrada> = {
  NAO_ATRIBUIDA: { label: "Não atribuída", tom: "neutro" },
  ABERTA: { label: "Aberta", tom: "andamento" },
  EM_ANDAMENTO: { label: "Em andamento", tom: "andamento" },
  AGUARDANDO: { label: "Aguardando", tom: "atencao" },
  CONCLUIDA: { label: "Concluída", tom: "concluido" },
  CANCELADA: { label: "Cancelada", tom: "neutro" },

  BAIXA: { label: "Baixa", tom: "neutro" },
  MEDIA: { label: "Média", tom: "atencao" },
  ALTA: { label: "Alta", tom: "critico" },
  URGENTE: { label: "Urgente", tom: "critico" },
  PARADA_CRITICA: { label: "Parada crítica", tom: "critico" },

  PENDENTE: { label: "Pendente", tom: "atencao" },
  CONVERTIDA: { label: "Convertida", tom: "concluido" },
  RECUSADA: { label: "Recusada", tom: "critico" },

  ATIVO: { label: "Em operação", tom: "concluido" },
  EM_GARANTIA: { label: "Em operação (garantia)", tom: "andamento" },
  EM_GARANTIA_ESTENDIDA: { label: "Em operação (garantia estendida)", tom: "andamento" },
  INATIVO: { label: "Desativado", tom: "neutro" },
  ARQUIVADO: { label: "Arquivado", tom: "neutro" },

  APTO: { label: "Apto para uso", tom: "concluido" },
  RESTRITO: { label: "Uso restrito", tom: "atencao" },
  PARADO: { label: "Parado", tom: "critico" },

  PROPRIO: { label: "Próprio", tom: "neutro" },
  LOCADO: { label: "Locado", tom: "neutro" },
  COMODATO: { label: "Comodato", tom: "neutro" },
  OUTRO: { label: "Outro", tom: "neutro" },

  APROVADO: { label: "Aprovado", tom: "concluido" },
  REPROVADO: { label: "Reprovado", tom: "critico" },
  APROVADO_COM_RESSALVAS: { label: "Aprovado com ressalvas", tom: "atencao" },
  PENDENTE_ASSINATURA: { label: "Pendente de assinatura", tom: "atencao" },
  NAO_AVALIADO: { label: "Não avaliado", tom: "neutro" },
  AGUARDANDO_ANALISE: { label: "Aguardando análise", tom: "atencao" },

  RASCUNHO: { label: "Rascunho", tom: "neutro" },
  FINAL: { label: "Final", tom: "concluido" },
  PUBLICADO: { label: "Publicado", tom: "concluido" },

  VALIDO: { label: "Válido", tom: "concluido" },
  A_VENCER: { label: "A vencer", tom: "atencao" },
  VENCIDO: { label: "Vencido", tom: "critico" },
  SEM_CERTIFICADO: { label: "Sem certificado", tom: "atencao" },

  PAUSADO: { label: "Pausado", tom: "atencao" },
  SUSPENSO: { label: "Suspenso", tom: "atencao" },
  DESATIVADO: { label: "Desativado", tom: "neutro" },
  PREVISTA: { label: "Prevista", tom: "neutro" },
  VENCIDA: { label: "Vencida", tom: "critico" },
  OS_GERADA: { label: "OS gerada", tom: "andamento" },
  EXECUTADA: { label: "Executada", tom: "concluido" },
  OS_ABERTA: { label: "OS aberta", tom: "andamento" },
  REALIZADA: { label: "Realizada", tom: "concluido" },
  NAO_REALIZADA: { label: "Não realizada", tom: "critico" },
  BLOQUEADA: { label: "Bloqueada", tom: "critico" },
  AGUARDANDO_LAUDO: { label: "Aguardando laudo", tom: "atencao" },
  OK: { label: "Ok", tom: "concluido" },
  FALHA: { label: "Falha", tom: "critico" },

  VIGENTE: { label: "Vigente", tom: "concluido" },
  ORCAMENTO: { label: "Orçamento", tom: "andamento" },
  ORCAMENTO_RECEBIDO: { label: "Orçamento recebido", tom: "andamento" },
  DECISAO: { label: "Decisão", tom: "atencao" },
  ENVIADO: { label: "Enviado", tom: "andamento" },
  AGUARDANDO_RETORNO: { label: "Aguardando retorno", tom: "atencao" },
  RETORNADO: { label: "Retornado", tom: "andamento" },
  CONFERENCIA: { label: "Conferência", tom: "andamento" },
  LIBERADO: { label: "Liberado", tom: "concluido" },

  PLANEJADA: { label: "Planejada", tom: "neutro" },
  EM_EXECUCAO: { label: "Em execução", tom: "andamento" },
  EM_ACAO: { label: "Em ação", tom: "andamento" },
  FECHADA: { label: "Fechada", tom: "concluido" },
  CONFORME: { label: "Conforme", tom: "concluido" },
  PARCIAL: { label: "Parcial", tom: "atencao" },
  NAO_CONFORME: { label: "Não conforme", tom: "critico" },
  SEM_EVIDENCIA: { label: "Sem evidência", tom: "atencao" },

  OBSOLETO: { label: "Obsoleto", tom: "neutro" },
  EM_INVESTIGACAO: { label: "Em investigação", tom: "andamento" },
  ACOES_EM_ANDAMENTO: { label: "Ações em andamento", tom: "andamento" },
  ABERTO: { label: "Aberto", tom: "andamento" },
  CONCLUIDO: { label: "Concluído", tom: "concluido" },

  PROPOSTO: { label: "Proposto", tom: "neutro" },
  EXECUTADO: { label: "Executado", tom: "concluido" },

  EM_RASTREAMENTO: { label: "Em rastreamento", tom: "andamento" },
  REAPROVEITADO: { label: "Reaproveitado", tom: "concluido" },
  DESCARTADO: { label: "Descartado", tom: "neutro" },

  ABAIXO_DO_MINIMO: { label: "Abaixo do mínimo", tom: "critico" },
  ATRASADA: { label: "Atrasada", tom: "critico" },
  AGUARDANDO_PECA: { label: "Aguardando peça", tom: "atencao" },
  SOBRECARGA: { label: "Sobrecarga", tom: "critico" },
  APROVADA: { label: "Aprovada", tom: "concluido" },
  SEM_VALIDADE: { label: "Sem validade", tom: "neutro" },

  SIM: { label: "Sim", tom: "concluido" },
  NAO: { label: "Não", tom: "critico" },
  NA: { label: "N/A", tom: "neutro" },

  PUBLICO: { label: "Público", tom: "neutro" },
  INTERNO: { label: "Interno", tom: "neutro" },
};

function normalizarChave(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

/** Traduz código interno para português. Sem tradução conhecida devolve o valor sem "_". */
export function labelStatus(valor?: string | null): string {
  if (valor == null || valor === "") return "—";
  const key = normalizarChave(valor);
  const entrada = STATUS_DICT[key as StatusEnumValue];
  if (entrada) return entrada.label;
  return valor.replace(/_/g, " ");
}

export function tomStatus(valor?: string | null): StatusTom {
  if (valor == null || valor === "") return "neutro";
  const key = normalizarChave(valor);
  return STATUS_DICT[key as StatusEnumValue]?.tom ?? "neutro";
}

export function statusEntrada(valor?: string | null): StatusEntrada {
  return { label: labelStatus(valor), tom: tomStatus(valor) };
}
