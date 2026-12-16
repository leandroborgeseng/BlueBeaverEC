"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useWorkspaceStore } from "@/store/windows";
import { tabKey } from "@/components/ws/route-meta";

export function TabBar() {
  const router = useRouter();
  const tabs = useWorkspaceStore((s) => s.tabs);
  const activeTabId = useWorkspaceStore((s) => s.activeTabId);
  const focusTab = useWorkspaceStore((s) => s.focusTab);
  const requestCloseTab = useWorkspaceStore((s) => s.requestCloseTab);
  const closeTab = useWorkspaceStore((s) => s.closeTab);
  const detachTab = useWorkspaceStore((s) => s.detachTab);
  const setSplit = useWorkspaceStore((s) => s.setSplit);
  const area = useWorkspaceStore((s) => s.area);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const wide = area.width >= 1280;

  const pathname = usePathname() || "";
  const search = useSearchParams()?.toString() ?? "";
  const urlKey = tabKey(pathname, search);
  const visible = tabs.filter((t) => !t.detached);
  const byKey = new Map<string, (typeof visible)[number]>();
  for (const tab of visible) {
    const prev = byKey.get(tab.key);
    if (!prev || tab.id === activeTabId) byKey.set(tab.key, tab);
  }
  const shown = [...byKey.values()];
  const chosen = shown.find((t) => t.key === urlKey) ?? null;

  useEffect(() => {
    if (!menu && !addOpen) return;
    const close = () => {
      setMenu(null);
      setAddOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu, addOpen]);

  function activate(id: string, href: string) {
    focusTab(id);
    router.push(href);
  }

  function closeOthers(id: string) {
    for (const tab of visible) {
      if (tab.id !== id) closeTab(tab.id);
    }
  }

  function closeRight(id: string) {
    const idx = visible.findIndex((t) => t.id === id);
    visible.slice(idx + 1).forEach((t) => closeTab(t.id));
  }

  return (
    <div className="bb-tabs" data-bb-region="abas" tabIndex={-1}>
      <div className="bb-tabs-track">
        <div className="bb-tabs-scroll" role="tablist" aria-label="Abas abertas">
          {shown.map((tab) => {
            const on = chosen ? tab.key === chosen.key : tab.id === activeTabId;
            return (
              <button
                key={tab.key}
                type="button"
                className={`bb-tab${on ? " is-on" : ""}`}
                role="tab"
                aria-selected={on}
                id={`ws-tab-${tab.id}`}
                onClick={() => activate(tab.id, tab.href)}
                onAuxClick={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    requestCloseTab(tab.id);
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ id: tab.id, x: e.clientX, y: e.clientY });
                }}
              >
                <span className="bb-tab-title">{tab.title}</span>
                {tab.dirty && <span className="bb-dirty" title="não salvo" aria-label="não salvo" />}
              </button>
            );
          })}
        </div>
        <div className="bb-tab-closes">
          {shown.map((tab) => (
            <span key={tab.key} className="bb-tab-close-slot">
              <button type="button" className="bb-tab-x" aria-label={`Fechar ${tab.title}`} onClick={() => requestCloseTab(tab.id)}>
                ×
              </button>
            </span>
          ))}
        </div>
      </div>
      <button type="button" className="bb-icon-btn" aria-label="Abrir tela" title="Abrir tela" onClick={() => setAddOpen((v) => !v)}>
        +
      </button>
      {addOpen && (
        <div className="bb-menu" style={{ top: 78, right: 12 }} onMouseDown={(e) => e.stopPropagation()}>
          {[
            ["/os", "Ordens de Serviço"],
            ["/equipamentos", "Equipamentos"],
            ["/gestao/planos-manutencao", "Planos de Manutenção"],
          ].map(([href, title]) => (
            <button
              key={href}
              type="button"
              onClick={() => {
                setAddOpen(false);
                router.push(href);
              }}
            >
              {title}
            </button>
          ))}
        </div>
      )}
      {menu && (
        <div className="bb-menu" style={{ top: menu.y, left: menu.x }} onMouseDown={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => { detachTab(menu.id); setMenu(null); }}>
            Destacar como janela
          </button>
          <button
            type="button"
            disabled={!wide}
            title={wide ? "Abrir à direita" : "Precisa de tela com pelo menos 1280 px"}
            onClick={() => {
              if (!wide || !activeTabId) return;
              setSplit({ leftId: activeTabId, rightId: menu.id, ratio: 0.5 });
              setMenu(null);
            }}
          >
            Abrir ao lado (direita)
          </button>
          <button
            type="button"
            disabled={!wide}
            title={wide ? "Abrir à esquerda" : "Precisa de tela com pelo menos 1280 px"}
            onClick={() => {
              if (!wide || !activeTabId) return;
              setSplit({ leftId: menu.id, rightId: activeTabId, ratio: 0.5 });
              setMenu(null);
            }}
          >
            Abrir ao lado (esquerda)
          </button>
          <button
            type="button"
            onClick={() => {
              setSplit(null);
              setMenu(null);
            }}
          >
            Juntar
          </button>
          <button
            type="button"
            onClick={() => {
              router.refresh();
              setMenu(null);
            }}
          >
            Atualizar
          </button>
          <button type="button" disabled title="Salvar pesquisa como padrão fica no próximo incremento">
            Salvar pesquisa como padrão
          </button>
          <button type="button" onClick={() => { requestCloseTab(menu.id); setMenu(null); }}>
            Fechar
          </button>
          <button type="button" onClick={() => { closeOthers(menu.id); setMenu(null); }}>
            Fechar as outras abas
          </button>
          <button type="button" onClick={() => { closeRight(menu.id); setMenu(null); }}>
            Fechar abas à direita
          </button>
        </div>
      )}
    </div>
  );
}
