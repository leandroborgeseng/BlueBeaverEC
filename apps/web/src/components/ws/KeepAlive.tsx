"use client";

import { useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useWorkspaceStore } from "@/store/windows";
import { SCREEN_BY_KEY } from "./screen-registry";

/**
 * Mantém montada a árvore de cada aba já visitada.
 * Trocar de aba esconde o painel sem desmontar, então filtro, rolagem e estado local permanecem.
 * Telas do registro são instâncias próprias. O slot `children` do App Router só entra na aba ativa
 * de uma rota ainda não extraída — ele sempre descreve a rota corrente.
 */
export function KeepAlive({ tabKey, children }: { tabKey: string; children: ReactNode }) {
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const split = useWorkspaceStore((s) => s.split);
  const dismissTabClose = useWorkspaceStore((s) => s.dismissTabClose);
  const closeTab = useWorkspaceStore((s) => s.closeTab);
  const [, setPortalTick] = useState(0);
  const detachedKey = tabs.map((t) => (t.detached ? t.id : "")).join(",");
  useLayoutEffect(() => {
    setPortalTick((n) => n + 1);
  }, [detachedKey]);

  const known = new Set<string>([tabKey, ...tabs.map((t) => t.key)]);

  const active = tabs.find((t) => t.id === activeTabId);
  const activeKey = active?.key ?? tabKey;
  const left = split ? tabs.find((t) => t.id === split.leftId) : null;
  const right = split ? tabs.find((t) => t.id === split.rightId) : null;

  const panes = [...known].filter((key) => SCREEN_BY_KEY[key] || key === tabKey);

  function pane(key: string, visible: boolean) {
    const Screen = SCREEN_BY_KEY[key];
    const tab = tabs.find((t) => t.key === key);
    const detached = Boolean(tab?.detached);
    const show = visible || (detached && Boolean(Screen));
    if (!Screen && !visible) return null;
    const node = (
      <div
        key={key}
        data-ws-pane={key}
        data-mounted="true"
        data-active={visible ? "true" : "false"}
        className="bb-pane"
        style={{ display: show ? "flex" : "none", flex: 1 }}
        inert={!show ? true : undefined}
      >
        {Screen ? <Screen /> : children}
        {tab?.askClose && (
          <div className="bb-dialog-veil" role="dialog" aria-modal="true" aria-labelledby={`ask-${tab.id}`}>
            <div className="bb-dialog">
              <h2 id={`ask-${tab.id}`}>Salvar alterações em ‘{tab.title}’?</h2>
              <p>Há alterações não salvas nesta aba.</p>
              <div className="bb-dialog-actions">
                <button type="button" className="bb-btn" onClick={() => dismissTabClose(tab.id)}>
                  Cancelar
                </button>
                <button type="button" className="bb-btn is-danger" onClick={() => closeTab(tab.id)}>
                  Descartar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
    if (detached && tab && typeof document !== "undefined") {
      const host = document.getElementById(`bb-slot-${tab.id}`);
      if (host) return createPortal(node, host);
    }
    return node;
  }

  if (left && right) {
    return (
      <div
        className="bb-split"
        style={{ gridTemplateColumns: `minmax(480px, ${split!.ratio}fr) 6px minmax(480px, ${1 - split!.ratio}fr)` }}
      >
        {pane(left.key, true)}
        <SplitBar />
        {pane(right.key, true)}
        {panes
          .filter((key) => key !== left.key && key !== right.key)
          .map((key) => pane(key, false))}
      </div>
    );
  }

  return <div className="bb-alive">{panes.map((key) => pane(key, key === activeKey))}</div>;
}

function SplitBar() {
  const setSplit = useWorkspaceStore((s) => s.setSplit);
  const split = useWorkspaceStore((s) => s.split);
  return (
    <div
      className="bb-split-bar"
      role="separator"
      aria-orientation="vertical"
      onPointerDown={(e) => {
        if (!split) return;
        const parent = (e.currentTarget.parentElement as HTMLElement) ?? null;
        if (!parent) return;
        const rect = parent.getBoundingClientRect();
        const move = (ev: PointerEvent) => {
          const raw = (ev.clientX - rect.left) / rect.width;
          const min = 480 / rect.width;
          const ratio = Math.min(1 - min, Math.max(min, raw));
          setSplit({ ...split, ratio });
        };
        const up = () => {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      }}
    />
  );
}
