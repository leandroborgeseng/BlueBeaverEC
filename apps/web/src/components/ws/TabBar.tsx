"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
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
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [canScroll, setCanScroll] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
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
    if (!menu && !addOpen && !overflowOpen) return;
    const close = () => {
      setMenu(null);
      setAddOpen(false);
      setOverflowOpen(false);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu, addOpen, overflowOpen]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const medir = () => {
      const box = el.getBoundingClientRect();
      const fora: string[] = [];
      el.querySelectorAll<HTMLElement>("[data-tab-id]").forEach((node) => {
        const r = node.getBoundingClientRect();
        if (r.left < box.left - 1 || r.right > box.right + 1) {
          const id = node.dataset.tabId;
          if (id) fora.push(id);
        }
      });
      setHiddenIds(fora);
      setCanScroll(el.scrollWidth > el.clientWidth + 1);
      const ativa = el.querySelector<HTMLElement>(".bb-tab-item.is-on .bb-tab");
      if (ativa) {
        const r = ativa.getBoundingClientRect();
        if (r.left < box.left || r.right > box.right) {
          ativa.scrollIntoView({ inline: "nearest", block: "nearest" });
        }
      }
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    el.addEventListener("scroll", medir, { passive: true });
    return () => {
      obs.disconnect();
      el.removeEventListener("scroll", medir);
    };
  }, [shown.map((t) => t.id).join("|"), chosen?.id]);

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

  function focarAba(id: string) {
    const btn = tabBtnRefs.current.get(id);
    btn?.focus();
  }

  /** Fecha aba; se era a ativa, navega (router.push) para a vizinha e preserva o foco. */
  function fecharAbaComNavegacao(fechandoId: string) {
    const idx = shown.findIndex((t) => t.id === fechandoId);
    if (idx < 0) return;
    const fechando = shown[idx];
    const vizinho = shown[idx + 1] ?? shown[idx - 1] ?? null;
    const eraAtiva = chosen ? fechando.key === chosen.key : fechando.id === activeTabId;
    requestCloseTab(fechando.id);
    window.setTimeout(() => {
      const st = useWorkspaceStore.getState();
      const ainda = st.tabs.find((t) => t.id === fechando.id);
      if (ainda?.askClose) return; // aguarda confirmação de dirty
      if (ainda) return;
      if (vizinho && eraAtiva) {
        activate(vizinho.id, vizinho.href);
        focarAba(vizinho.id);
      } else if (vizinho) {
        focarAba(vizinho.id);
      } else {
        const fallback =
          scrollRef.current?.closest(".bb-tabs")?.querySelector<HTMLElement>(
            'button.bb-icon-btn, button.bb-tabs-nav, [tabindex]:not([tabindex="-1"])',
          ) ?? null;
        fallback?.focus();
      }
    }, 0);
  }

  function onTabListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!shown.length) return;
    const ids = shown.map((t) => t.id);
    const ativoId = chosen?.id ?? activeTabId ?? ids[0];
    const idx = Math.max(0, ids.indexOf(ativoId));
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = shown[(idx + 1) % shown.length];
      activate(next.id, next.href);
      focarAba(next.id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const next = shown[(idx - 1 + shown.length) % shown.length];
      activate(next.id, next.href);
      focarAba(next.id);
    } else if (e.key === "Home") {
      e.preventDefault();
      const next = shown[0];
      activate(next.id, next.href);
      focarAba(next.id);
    } else if (e.key === "End") {
      e.preventDefault();
      const next = shown[shown.length - 1];
      activate(next.id, next.href);
      focarAba(next.id);
    } else if (e.key === "Delete") {
      e.preventDefault();
      const fechando = shown[idx];
      if (!fechando) return;
      fecharAbaComNavegacao(fechando.id);
    }
  }

  return (
    <div className="bb-tabs" data-bb-region="abas" tabIndex={-1}>
      {canScroll && (
        <button type="button" className="bb-tabs-nav" aria-label="Abas anteriores" onClick={() => scrollRef.current?.scrollBy({ left: -160, behavior: "smooth" })}>
          ‹
        </button>
      )}
      <div className="bb-tabs-track">
        <div
          ref={scrollRef}
          className="bb-tabs-scroll"
          role="tablist"
          aria-label="Abas abertas"
          onKeyDown={onTabListKeyDown}
        >
          {shown.map((tab) => {
            const on = chosen ? tab.key === chosen.key : tab.id === activeTabId;
            return (
              /* N21: role="tab" e botão fechar são irmãos — nunca aninhados. */
              <div
                key={tab.key}
                data-tab-id={tab.id}
                className={`bb-tab-item${on ? " is-on" : ""}`}
              >
                <button
                  type="button"
                  className="bb-tab"
                  role="tab"
                  tabIndex={on ? 0 : -1}
                  aria-selected={on}
                  id={`ws-tab-${tab.id}`}
                  title={tab.title}
                  ref={(el) => {
                    if (el) tabBtnRefs.current.set(tab.id, el);
                    else tabBtnRefs.current.delete(tab.id);
                  }}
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
                <button
                  type="button"
                  className="bb-tab-x"
                  aria-label={`Fechar ${tab.title}`}
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    fecharAbaComNavegacao(tab.id);
                  }}
                >
                  ×
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {hiddenIds.length > 0 && (
        <div className="bb-tabs-overflow">
          <button
            type="button"
            className="bb-tabs-nav"
            aria-label={`${hiddenIds.length} abas fora da faixa`}
            aria-expanded={overflowOpen}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setOverflowOpen((v) => !v)}
          >
            +{hiddenIds.length}
          </button>
          {overflowOpen && (
            <div className="bb-menu" style={{ top: 36, right: 0 }} onMouseDown={(e) => e.stopPropagation()}>
              {shown
                .filter((tab) => hiddenIds.includes(tab.id))
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setOverflowOpen(false);
                      activate(tab.id, tab.href);
                    }}
                  >
                    {tab.dirty ? "● " : ""}
                    {tab.title}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
      {canScroll && (
        <button type="button" className="bb-tabs-nav" aria-label="Próximas abas" onClick={() => scrollRef.current?.scrollBy({ left: 160, behavior: "smooth" })}>
          ›
        </button>
      )}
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
