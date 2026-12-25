"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { closeRestoringFocus } from "@/components/shell/window-focus";
import { useSession } from "@/lib/session";
import { useWorkspaceStore } from "@/store/windows";
import {
  clearDraftsInStorage,
  cycleActive,
  cycleRegion,
  focusBarIndex,
  isRecordKind,
  matchShortcut,
  restoreSession,
  sessionKey,
  snapshotSession,
} from "@/store/workspace-logic.mjs";

const REGIAO_INICIAL = "conteudo";

type AvisoSessao = { texto: string; desfazer: () => void; carimbo: string };

let avisoAtual: AvisoSessao | null = null;
const ouvintesAviso = new Set<() => void>();

function publicarAviso(aviso: AvisoSessao | null) {
  avisoAtual = aviso;
  ouvintesAviso.forEach((fn) => fn());
}

export function useAvisoSessao() {
  const [, atualizar] = useState(0);
  useEffect(() => {
    const fn = () => atualizar((n) => n + 1);
    ouvintesAviso.add(fn);
    return () => {
      ouvintesAviso.delete(fn);
    };
  }, []);
  return avisoAtual;
}

export function fecharAvisoSessao() {
  publicarAviso(null);
}

/** O mesmo efeito do botão Desfazer de antes: esvazia a sessão restaurada e some o aviso. */
export function desfazerSessaoRestaurada() {
  useWorkspaceStore.setState({
    tabs: [],
    windows: [],
    activeTabId: null,
    activeWindowId: null,
    drafts: {},
    scrolls: {},
  });
  publicarAviso(null);
}

export function limparRascunhosLocais(userId: string) {
  const entries: Array<{ key: string; value: string }> = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key) entries.push({ key, value: localStorage.getItem(key) ?? "" });
  }
  for (const entry of clearDraftsInStorage(entries, userId)) {
    localStorage.setItem(entry.key, entry.value);
  }
}

export function WorkspaceRuntime() {
  const me = useSession();
  const router = useRouter();
  const [region, setRegion] = useState(REGIAO_INICIAL);

  useEffect(() => {
    if (!me) return;
    if (localStorage.getItem("bbec.ws.restaurar") === "nao") return;
    const raw = localStorage.getItem(sessionKey(me.id, me.estabelecimentoId));
    if (!raw) return;
    try {
      const snap = JSON.parse(raw) as Record<string, unknown>;
      const restored = restoreSession(snap, { now: Date.now() });
      if (!restored.state.tabs.length && !restored.state.windows.length) return;
      useWorkspaceStore.setState(restored.state);
      if (!restored.notice) return;
      const carimbo = String((snap as { savedAt?: unknown }).savedAt ?? restored.notice);
      const chave = `bbec.ws.notice:${me.id}:${carimbo}`;
      if (sessionStorage.getItem(chave) === "1" && avisoAtual?.carimbo !== carimbo) return;
      sessionStorage.setItem(chave, "1");
      publicarAviso({
        texto: restored.notice,
        carimbo,
        desfazer: desfazerSessaoRestaurada,
      });
    } catch {
      return undefined;
    }
  }, [me]);

  useEffect(() => {
    if (!me) return;
    const key = sessionKey(me.id, me.estabelecimentoId);
    let timer: number | null = null;
    const unsub = useWorkspaceStore.subscribe((state) => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const data = {
          tabs: state.tabs,
          activeTabId: state.activeTabId,
          windows: state.windows,
          activeWindowId: state.activeWindowId,
          zTop: state.zTop,
          pending: null,
          split: state.split,
          area: state.area,
          scrolls: state.scrolls,
          drafts: state.drafts,
          saveRequest: null,
        };
        localStorage.setItem(key, JSON.stringify(snapshotSession(data)));
      }, 500);
    });
    return () => {
      unsub();
      if (timer) window.clearTimeout(timer);
    };
  }, [me]);

  useEffect(() => {
    const onBefore = (e: BeforeUnloadEvent) => {
      const s = useWorkspaceStore.getState();
      if (s.tabs.some((t) => t.dirty) || s.windows.some((w) => w.dirty) || Object.keys(s.drafts).length) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
      const action = matchShortcut({ key: e.key, alt: e.altKey, ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey, inField });
      if (!action) return;
      const st = useWorkspaceStore.getState();
      if (action === "paleta") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("bb-open-panel", { detail: "busca" }));
        return;
      }
      if (action === "esc") {
        const asking = st.windows.find((w) => w.askClose) || st.tabs.find((t) => t.askClose);
        if (asking) {
          e.preventDefault();
          st.resolveClose(asking.id, "cancelar");
          return;
        }
        window.dispatchEvent(new CustomEvent("bb-open-panel", { detail: null }));
        return;
      }
      if (action === "fechar") {
        e.preventDefault();
        if (st.activeWindowId) {
          const win = st.windows.find((w) => w.id === st.activeWindowId);
          closeRestoringFocus(win, () => st.requestClose(st.activeWindowId!));
        } else if (st.activeTabId) {
          st.requestCloseTab(st.activeTabId);
        }
        return;
      }
      if (action === "salvar" || action === "salvar-fechar") {
        e.preventDefault();
        const id = st.activeWindowId || st.activeTabId;
        if (!id) return;
        const winAtiva = st.windows.find((w) => w.id === id);
        if (winAtiva && isRecordKind(winAtiva.kind) && winAtiva.mode === "consultar") return;
        if (action === "salvar") {
          window.dispatchEvent(new CustomEvent("bb-ws-save", { detail: { id, closeAfter: false } }));
        } else if (inField) {
          window.dispatchEvent(new CustomEvent("bb-procurar"));
        } else {
          window.dispatchEvent(new CustomEvent("bb-ws-save", { detail: { id, closeAfter: true } }));
        }
        return;
      }
      if (action === "lookup") {
        e.preventDefault();
        const ativo = document.activeElement?.closest(".bb-lookup");
        const lupa =
          ativo?.querySelector<HTMLElement>("[data-bb-lookup]") ??
          document.querySelector<HTMLElement>(".bb-lookup [data-bb-lookup]");
        lupa?.click();
        return;
      }
      if (action === "regiao-proxima" || action === "regiao-anterior") {
        e.preventDefault();
        const next = cycleRegion(region, action === "regiao-anterior" ? -1 : 1);
        setRegion(next);
        document.querySelector<HTMLElement>(`[data-bb-region="${next}"]`)?.focus();
        return;
      }
      if (action === "encaixar-esquerda" || action === "encaixar-direita" || action === "maximizar" || action === "minimizar") {
        if (!st.activeWindowId) return;
        e.preventDefault();
        if (action === "minimizar") st.minimize(st.activeWindowId);
        else if (action === "maximizar") st.toggleMaximize(st.activeWindowId);
        else st.applySnap(st.activeWindowId, action === "encaixar-esquerda" ? "left" : "right");
        return;
      }
      if (action === "atalhos") {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent("bb-open-panel", { detail: "atalhos" }));
        return;
      }
      if (action === "proxima" || action === "anterior") {
        e.preventDefault();
        const next = cycleActive(st, action === "anterior" ? -1 : 1);
        const tab = next.tabs.find((t) => t.id === next.activeTabId);
        useWorkspaceStore.setState(next);
        if (tab && !next.activeWindowId) router.push(tab.href);
        return;
      }
      const barra = /^barra-(\d)$/.exec(action);
      if (barra) {
        e.preventDefault();
        const next = focusBarIndex(st, Number(barra[1]));
        const tab = next.tabs.find((t) => t.id === next.activeTabId);
        useWorkspaceStore.setState(next);
        if (tab && !next.activeWindowId) router.push(tab.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [region, router]);

  return null;
}

export function AvisoSessaoBar() {
  const aviso = useAvisoSessao();
  const [pausa, setPausa] = useState(false);
  const restante = useRef(6000);
  const inicio = useRef(0);

  useEffect(() => {
    restante.current = 6000;
  }, [aviso?.carimbo]);

  useEffect(() => {
    if (!aviso || pausa) return;
    inicio.current = Date.now();
    const timer = window.setTimeout(() => fecharAvisoSessao(), restante.current);
    return () => {
      window.clearTimeout(timer);
      restante.current = Math.max(0, restante.current - (Date.now() - inicio.current));
    };
  }, [aviso, pausa]);

  if (!aviso) return null;
  return (
    <div
      className="bb-session-note"
      role="status"
      onMouseEnter={() => setPausa(true)}
      onMouseLeave={() => setPausa(false)}
      onFocus={() => setPausa(true)}
      onBlur={() => setPausa(false)}
    >
      <span>
        {aviso.texto} ·{" "}
        <button type="button" className="bb-btn" onClick={aviso.desfazer}>
          Desfazer
        </button>
      </span>
      <button type="button" className="bb-session-x" aria-label="Fechar aviso" onClick={() => fecharAvisoSessao()}>
        ×
      </button>
    </div>
  );
}

export function restaurarPreferencia(on: boolean) {
  localStorage.setItem("bbec.ws.restaurar", on ? "sim" : "nao");
}
