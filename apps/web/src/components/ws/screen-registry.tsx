"use client";

import type { ComponentType } from "react";
import OsListaScreen from "@/components/screens/OsListaScreen";
import EquipamentosScreen from "@/components/screens/EquipamentosScreen";
import PlanosManutencaoScreen from "@/components/screens/PlanosManutencaoScreen";
import ProcedimentosScreen from "@/components/screens/ProcedimentosScreen";
import InstrumentosPage from "@/app/(app)/instrumentos/page";
import NovaOsPage from "@/app/(app)/os/nova/page";
import NovoPlanoPage from "@/app/(app)/gestao/planos-manutencao/novo/page";
import { CadastrosScreen, type CadastroTab } from "@/components/screens/CadastrosScreen";
import DashboardPage from "@/app/(app)/dashboard/page";
import PessoasPage from "@/app/(app)/pessoas/page";
import ConfigPage from "@/app/(app)/config/page";
import RelatoriosPage from "@/app/(app)/gestao/relatorios/page";
import RelatoriosEquipPage from "@/app/(app)/equipamentos/relatorios/page";
import OsAreaPage from "@/app/(app)/os/area/page";
import OsAuditoriaPage from "@/app/(app)/os/auditoria/page";
import OsDominiosPage from "@/app/(app)/os/dominios/page";
import OsFilasPage from "@/app/(app)/os/filas/page";
import OsNaoAtribuidasPage from "@/app/(app)/os/nao-atribuidas/page";
import OsQuadroPage from "@/app/(app)/os/quadro-processos/page";
import OsRapidaPage from "@/app/(app)/os/rapida/page";
import OsTriagemPage from "@/app/(app)/os/triagem-solicitacoes/page";
import CustoPage from "@/app/(app)/equipamentos/custo-substituicao/page";
import FichaVidaHubPage from "@/app/(app)/equipamentos/ficha-vida/page";
import NovosModelosPage from "@/app/(app)/equipamentos/novos-modelos/page";
import ObsolescenciaPage from "@/app/(app)/equipamentos/obsolescencia/page";
import PadroesPage from "@/app/(app)/equipamentos/padroes-preferenciais/page";
import SemInstalacaoPage from "@/app/(app)/equipamentos/sem-instalacao/page";
import TransportePage from "@/app/(app)/equipamentos/transporte/page";
import ConsolidarPage from "@/app/(app)/equipamentos/consolidar-modelos/page";

function cadastro(tab: CadastroTab, abaKey: string): ComponentType {
  return function TelaCadastro() {
    return <CadastrosScreen tab={tab} abaKey={abaKey} />;
  };
}

/**
 * Telas extraídas do App Router.
 * O `children` do layout é o slot da rota ativa: recolocá-lo numa aba escondida
 * redesenha a rota atual e perde filtro e rolagem. Estas telas são montadas
 * pelo workspace e permanecem vivas enquanto a aba existir.
 */
export const SCREEN_BY_KEY: Record<string, ComponentType> = {
  "/os": OsListaScreen,
  "/equipamentos": EquipamentosScreen,
  "/gestao/planos-manutencao": PlanosManutencaoScreen,
  "/procedimentos-laudo": ProcedimentosScreen,
  "/instrumentos": InstrumentosPage,
  "/os/nova": NovaOsPage,
  "/gestao/planos-manutencao/novo": NovoPlanoPage,
  "/dashboard": DashboardPage,
  "/pessoas": PessoasPage,
  "/config": ConfigPage,
  "/gestao/relatorios": RelatoriosPage,
  "/cadastros": cadastro("fabricantes", "/cadastros"),
  "/cadastros?tab=fabricantes": cadastro("fabricantes", "/cadastros?tab=fabricantes"),
  "/cadastros?tab=modelos": cadastro("modelos", "/cadastros?tab=modelos"),
  "/cadastros?tab=setores": cadastro("setores", "/cadastros?tab=setores"),
  "/cadastros?tab=localizacoes": cadastro("localizacoes", "/cadastros?tab=localizacoes"),
  "/cadastros?tab=planos": cadastro("planos", "/cadastros?tab=planos"),
  "/cadastros?tab=fornecedores": cadastro("fornecedores", "/cadastros?tab=fornecedores"),
  "/os/area": OsAreaPage,
  "/os/auditoria": OsAuditoriaPage,
  "/os/dominios": OsDominiosPage,
  "/os/filas": OsFilasPage,
  "/os/nao-atribuidas": OsNaoAtribuidasPage,
  "/os/quadro-processos": OsQuadroPage,
  "/os/rapida": OsRapidaPage,
  "/os/triagem-solicitacoes": OsTriagemPage,
  "/equipamentos/custo-substituicao": CustoPage,
  "/equipamentos/ficha-vida": FichaVidaHubPage,
  "/equipamentos/novos-modelos": NovosModelosPage,
  "/equipamentos/obsolescencia": ObsolescenciaPage,
  "/equipamentos/padroes-preferenciais": PadroesPage,
  "/equipamentos/relatorios": RelatoriosEquipPage,
  "/equipamentos/sem-instalacao": SemInstalacaoPage,
  "/equipamentos/transporte": TransportePage,
  "/equipamentos/consolidar-modelos": ConsolidarPage,
};
