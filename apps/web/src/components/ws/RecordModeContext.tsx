"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { RecordMode } from "@/store/windows";

export type RecordModeValue = {
  mode: RecordMode | "novo";
  /** true quando a janela está em Consultar — campos e salvamento bloqueados */
  locked: boolean;
};

const RecordModeContext = createContext<RecordModeValue>({
  mode: "alterar",
  locked: false,
});

/** Fora de FloatingWindow (rotas standalone) o padrão é editável. */
export function RecordModeProvider({
  mode,
  children,
}: {
  mode: RecordMode | "novo";
  children: ReactNode;
}) {
  const locked = mode === "consultar";
  return <RecordModeContext.Provider value={{ mode, locked }}>{children}</RecordModeContext.Provider>;
}

export function useRecordMode(): RecordModeValue {
  return useContext(RecordModeContext);
}
