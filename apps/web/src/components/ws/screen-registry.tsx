"use client";

import type { ComponentType } from "react";
import OsListaScreen from "@/components/screens/OsListaScreen";
import EquipamentosScreen from "@/components/screens/EquipamentosScreen";
import PlanosManutencaoScreen from "@/components/screens/PlanosManutencaoScreen";
import ProcedimentosScreen from "@/components/screens/ProcedimentosScreen";
import FilaAnaliseScreen from "@/components/screens/FilaAnaliseScreen";
import InstrumentosPage from "@/app/(app)/instrumentos/page";
import NovaOsPage from "@/app/(app)/os/nova/page";
import NovoPlanoPage from "@/app/(app)/gestao/planos-manutencao/novo/page";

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
  "/laudos/analise": FilaAnaliseScreen,
  "/instrumentos": InstrumentosPage,
  "/os/nova": NovaOsPage,
  "/gestao/planos-manutencao/novo": NovoPlanoPage,
};
