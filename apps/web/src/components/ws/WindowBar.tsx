"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { groupBarItems } from "@/store/workspace-logic.mjs";
import { useWorkspaceStore } from "@/store/windows";
import { AvisoSessaoBar } from "@/components/ws/WorkspaceRuntime";

export function WindowBar() {
  const router = useRouter();
  const state = useWorkspaceStore();
  const focusTab = useWorkspaceStore((s) => s.focusTab);
  const focus = useWorkspaceStore((s) => s.focus);
  const minimize = useWorkspaceStore((s) => s.minimize);
  const requestClose = useWorkspaceStore((s) => s.requestClose);
  const requestCloseTab = useWorkspaceStore((s) => s.requestCloseTab);
  const grouped = groupBarItems(state);
  const semAbas = grouped.grouped
    ? {
        ...grouped,
        groups: grouped.groups
          .map((g) => ({ ...g, list: g.list.filter((entry) => entry.type !== "tab") }))
          .filter((g) => g.list.length > 0),
      }
    : { ...grouped, items: grouped.items.filter((entry) => entry.type !== "tab") };

  function onTab(id: string, href: string) {
    focusTab(id);
    router.push(href);
  }

  function onWindow(id: string) {
    const win = state.windows.find((w) => w.id === id);
    if (!win) return;
    if (state.activeWindowId === id && !win.minimized) minimize(id);
    else focus(id);
  }

  function item(entry: { type: string; id: string }) {
    if (entry.type === "tab") {
      const tab = state.tabs.find((t) => t.id === entry.id);
      if (!tab) return null;
      const on = state.activeTabId === tab.id && !state.activeWindowId;
      return (
        <button
          key={tab.id}
          type="button"
          className={`bb-winbar-item${on ? " is-on" : ""}`}
          onClick={() => onTab(tab.id, tab.href)}
          onAuxClick={(e) => {
            if (e.button === 1) requestCloseTab(tab.id);
          }}
          aria-current={on ? "true" : undefined}
        >
          <span>{tab.title}</span>
          {tab.dirty && <i className="bb-dirty" title="não salvo" aria-label="não salvo" />}
        </button>
      );
    }
    const win = state.windows.find((w) => w.id === entry.id);
    if (!win) return null;
    const on = state.activeWindowId === win.id && !win.minimized;
    return (
      <button
        key={win.id}
        type="button"
        className={`bb-winbar-item${on ? " is-on" : ""}${win.minimized ? " is-min" : ""}`}
        onClick={() => onWindow(win.id)}
        onAuxClick={(e) => {
          if (e.button === 1) requestClose(win.id);
        }}
        aria-current={on ? "true" : undefined}
      >
        <span>
          {win.title}
          {win.minimized ? " · minimizada" : isRecord(win.kind) ? ` · ${win.mode === "alterar" ? "Alterar" : "Consultar"}` : ""}
        </span>
        {win.dirty && <i className="bb-dirty" title="não salvo" aria-label="não salvo" />}
      </button>
    );
  }

  return (
    <div className="bb-winbar" role="region" aria-label="Barra de janelas" data-bb-region="barra" tabIndex={-1}>
      <div role="toolbar" aria-label="Janelas abertas" style={{ display: "flex", flex: 1, alignItems: "center", gap: 4, minWidth: 0, height: "100%" }}>
        <button type="button" className="bb-winbar-btn" onClick={() => router.push("/dashboard")}>
          Início
        </button>
        <div className="bb-winbar-items">
          {(semAbas.grouped ? semAbas.groups : []).length || !semAbas.grouped
            ? semAbas.grouped
            ? semAbas.groups.map((g) => (
                <details key={g.module}>
                  <summary className="bb-winbar-item">
                    {g.module} ({g.list.length})
                  </summary>
                  <div className="bb-menu" style={{ bottom: 40, position: "absolute" }}>
                    {g.list.map((entry) => item(entry))}
                  </div>
                </details>
              ))
            : semAbas.items.map((entry) => item(entry))
            : null}
        </div>
        <AvisoSessaoBar />
        <span style={{ fontSize: 12, color: "var(--bb-text-muted)", flex: "none", marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            className="bb-winbar-btn"
            title="Lista de atalhos (Ctrl+/)"
            onClick={() => window.dispatchEvent(new CustomEvent("bb-open-panel", { detail: "atalhos" }))}
          >
            Ctrl+/ atalhos
          </button>
          <span>Densidade: <DensityLabel /></span>
        </span>
      </div>
    </div>
  );
}

function isRecord(kind: string) {
  return kind === "os" || kind === "equipamento" || kind === "plano" || kind === "laudo" || kind === "procedimento" || kind === "padrao";
}

function DensityLabel() {
  const [label, setLabel] = useState("Compacta");
  useEffect(() => {
    const read = () =>
      setLabel(document.body.classList.contains("densidade-confortavel") ? "Confortável" : "Compacta");
    read();
    window.addEventListener("bb-densidade", read);
    return () => window.removeEventListener("bb-densidade", read);
  }, []);
  return <>{label}</>;
}
