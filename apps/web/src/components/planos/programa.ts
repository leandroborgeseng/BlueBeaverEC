export const PERFIS_PROGRAMAM = ["ADMIN", "GESTOR", "ENGENHEIRO"];

export function podeProgramar(perfil?: string | null) {
  return PERFIS_PROGRAMAM.includes(perfil ?? "");
}

export const ABRANGENCIAS = [
  ["EQUIPAMENTOS", "Equipamentos"],
  ["SETORES", "Setores"],
  ["RONDA", "Ronda/Inspeção"],
] as const;

export const TIPOS = ["PREVENTIVA", "CALIBRACAO", "TSE", "QUALIFICACAO", "OUTRO"] as const;

export const UNIDADES = [
  ["DIA", "Dia"],
  ["SEMANA", "Semana"],
  ["MES", "Mês"],
  ["ANO", "Ano"],
] as const;

export const PARAMETROS = [
  ["PADRAO", "Padrão"],
  ["DATA_ABERTURA", "Data de Abertura"],
  ["CONCLUSAO_SERVICO_EXTERNO", "Data de conclusão do serviço externo"],
  ["EXECUCAO_CALIBRACAO", "Data da Execução do Procedimento de Calibração"],
  ["DATA_FECHAMENTO", "Data de Fechamento"],
  ["DATA_MAO_DE_OBRA", "Data da Mão de Obra"],
  ["SOLUCAO_OCORRENCIA", "Data da Solução da Ocorrência"],
  ["ABERTURA_ULTIMO_DIA_MES", "Data de Abertura (para Último Dia do Mês)"],
] as const;

export const REGRAS = [
  ["ABRIR", "Abrir OS neste dia"],
  ["ADIAR", "Adiar abertura"],
  ["ANTECIPAR", "Antecipar abertura"],
] as const;

export const FILTROS_RONDA_SETOR = [
  ["TODOS", "Todos os setores"],
  ["SETOR_DA_OS", "Setor da OS"],
  ["SELECIONADOS", "Selecionar setores"],
] as const;

export const FILTROS_RONDA_EQ = [
  ["TODOS", "Todos os equipamentos dos setores"],
  ["SETOR_DA_OS", "Setor da OS"],
  ["SELECIONADOS", "Selecionar equipamentos"],
] as const;
