"use client";

import { useEffect } from "react";
import { useWorkspaceStore } from "@/store/windows";

/** F2 na lista só quando a aba está ativa e nenhuma janela flutuante tem o foco. */
export function useListF2(tabKey: string, onF2: () => void) {
  const activeKey = useWorkspaceStore((s) => s.tabs.find((t) => t.id === s.activeTabId)?.key ?? null);
  const activeWindowId = useWorkspaceStore((s) => s.activeWindowId);

  useEffect(() => {
    if (activeKey !== tabKey || activeWindowId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F2") return;
      e.preventDefault();
      onF2();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeKey, activeWindowId, tabKey, onF2]);
}
