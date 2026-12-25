"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { EquipamentoEditor } from "@/components/shell/editors/EquipamentoEditor";
import { LaudoEditor } from "@/components/shell/editors/LaudoEditor";
import { OsEditor } from "@/components/shell/editors/OsEditor";
import NovaOsPage from "@/app/(app)/os/nova/page";
import { PlanoForm } from "@/components/planos/PlanoForm";
import { ProcedimentoEditor } from "@/components/procedimentos/ProcedimentoEditor";
import { PadraoJanela } from "@/components/laudos/PadraoJanela";
import { temPermissaoEspecial, PERMISSAO_NIVEL, temPermissao } from "@aion/shared";
import { useSession } from "@/lib/session";
import { LogPanel, PropriedadesPanel } from "@/components/ws/RecordPanels";
import { RecordModeProvider } from "@/components/ws/RecordModeContext";
import {
  isNewRecord,
  isRecordKind,
  modeBadgeLabel,
  snapEdgeAt,
  windowAriaLabel,
} from "@/store/workspace-logic.mjs";
import { useWorkspaceStore, type FloatingWin } from "@/store/windows";
import { focusIntoWindow, restoreFocus } from "@/components/shell/window-focus";

export { firstEditableField, focusIntoWindow } from "@/components/shell/window-focus";

function confirmarVoltarConsultar(dirty: boolean): boolean {
  if (!dirty) return true;
  if (typeof window === "undefined") return true;
  return window.confirm("Há alterações não salvas. Descartar e voltar para Consultar?");
}

export function FloatingWindowLayer() {
  const windows = useWorkspaceStore((s) => s.windows);
  const activeWindowId = useWorkspaceStore((s) => s.activeWindowId);
  const focus = useWorkspaceStore((s) => s.focus);
  const requestClose = useWorkspaceStore((s) => s.requestClose);
  const minimize = useWorkspaceStore((s) => s.minimize);
  const toggleMaximize = useWorkspaceStore((s) => s.toggleMaximize);
  const move = useWorkspaceStore((s) => s.move);
  const resize = useWorkspaceStore((s) => s.resize);
  const toggleMode = useWorkspaceStore((s) => s.toggleMode);
  const resolveClose = useWorkspaceStore((s) => s.resolveClose);
  const applySnap = useWorkspaceStore((s) => s.applySnap);
  const area = useWorkspaceStore((s) => s.area);
  const dockWindow = useWorkspaceStore((s) => s.dockWindow);
  const setDirty = useWorkspaceStore((s) => s.setDirty);
  const setArea = useWorkspaceStore((s) => s.setArea);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "F2" || !activeWindowId) return;
      const win = useWorkspaceStore.getState().windows.find((w) => w.id === activeWindowId);
      if (!win || !isRecordKind(win.kind)) return;
      e.preventDefault();
      if (win.mode === "alterar" && !confirmarVoltarConsultar(win.dirty)) return;
      toggleMode(activeWindowId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeWindowId, toggleMode]);

  /** N05: ao redimensionar o navegador, recalcula a área e reclampa as janelas. */
  useEffect(() => {
    const apply = () => {
      const el = document.querySelector(".bb-workspace");
      if (!el) return;
      const rect = el.getBoundingClientRect();
      setArea({ width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) });
    };
    window.addEventListener("resize", apply);
    return () => window.removeEventListener("resize", apply);
  }, [setArea]);

  return (
    <div className="bb-windows" data-bb-region="janelas" tabIndex={-1} role="region" aria-label="Janelas">
      {windows
        .filter((w) => !w.minimized)
        .map((w) => (
          <WindowFrame
            key={w.id}
            win={w}
            active={w.id === activeWindowId}
            onFocus={() => focus(w.id)}
            onClose={() => {
              const back = w.returnFocusId;
              requestClose(w.id);
              if (!w.dirty) restoreFocus(back);
            }}
            onMinimize={() => minimize(w.id)}
            onMaximize={() => toggleMaximize(w.id)}
            onMove={(x, y) => move(w.id, x, y)}
            onResize={(patch) => resize(w.id, patch)}
            onToggleMode={() => {
              if (w.mode === "alterar" && !confirmarVoltarConsultar(w.dirty)) return;
              toggleMode(w.id);
            }}
            onDiscard={() => {
              const back = w.returnFocusId;
              resolveClose(w.id, "descartar");
              restoreFocus(back);
            }}
            onSave={() => {
              resolveClose(w.id, "salvar");
              window.dispatchEvent(new CustomEvent("bb-ws-save", { detail: { id: w.id, closeAfter: true } }));
            }}
            onCancelClose={() => resolveClose(w.id, "cancelar")}
            onSnap={(x, y) => {
              const edge = snapEdgeAt(x, y, area);
              if (edge) applySnap(w.id, edge);
            }}
            onDock={() => dockWindow(w.id)}
            onDirty={(count) => setDirty(w.id, count > 0, count)}
          />
        ))}
    </div>
  );
}

function WindowFrame({
  win,
  active,
  onFocus,
  onClose,
  onMinimize,
  onMaximize,
  onMove,
  onResize,
  onToggleMode,
  onDiscard,
  onSave,
  onCancelClose,
  onSnap,
  onDock,
  onDirty,
}: {
  win: FloatingWin;
  active: boolean;
  onFocus: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onMove: (x: number, y: number) => void;
  onResize: (patch: { x?: number; y?: number; width?: number; height?: number }) => void;
  onToggleMode: () => void;
  onDiscard: () => void;
  onSave: () => void;
  onCancelClose: () => void;
  onSnap: (x: number, y: number) => void;
  onDock: () => void;
  onDirty: (count: number) => void;
}) {
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number } | null>(null);
  const [snapPreview, setSnapPreview] = useState<"left" | "right" | "top" | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLElement>(null);
  const focusedOnce = useRef(false);
  const titleId = `bb-win-title-${win.id}`;
  const record = isRecordKind(win.kind);
  const badge = modeBadgeLabel(win);
  const novo = isNewRecord(win);
  const recordMode = record ? (win.mode === "consultar" ? "consultar" : novo ? "novo" : "alterar") : "alterar";
  const ariaLabel = windowAriaLabel(win);

  useEffect(() => {
    focusedOnce.current = false;
  }, [win.id]);

  useEffect(() => {
    // Só move o foco na abertura (ou troca de modo). Não reagendar se o usuário já digita.
    if (focusedOnce.current && document.activeElement && frameRef.current?.contains(document.activeElement)) {
      const tag = document.activeElement.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    }
    focusedOnce.current = true;
    focusIntoWindow(frameRef.current, win.mode, titleRef.current);
  }, [win.id, win.mode]);

  function startResize(e: ReactPointerEvent, edge: string) {
    e.stopPropagation();
    e.preventDefault();
    const origin = { cx: e.clientX, cy: e.clientY, x: win.x, y: win.y, width: win.width, height: win.height };
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - origin.cx;
      const dy = ev.clientY - origin.cy;
      let x = origin.x;
      let y = origin.y;
      let width = origin.width;
      let height = origin.height;
      if (edge.includes("e")) width = origin.width + dx;
      if (edge.includes("s")) height = origin.height + dy;
      if (edge.includes("w")) {
        width = origin.width - dx;
        x = origin.x + dx;
      }
      if (edge.includes("n")) {
        height = origin.height - dy;
        y = origin.y + dy;
      }
      onResize({ x, y, width, height });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const autoHeight = !win.maximized && (win.kind === "log" || win.kind === "propriedades");
  const box = win.maximized
    ? { left: 0, top: 0, width: "100%", height: "100%" }
    : autoHeight
      ? { left: win.x, top: win.y, width: win.width, height: "auto" as const, maxHeight: "min(72vh, 720px)" }
      : { left: win.x, top: win.y, width: win.width, height: win.height };

  return (
    <div
      ref={frameRef}
      className={`bb-win${active ? " is-active" : ""}${win.maximized ? " is-max" : ""}${autoHeight ? " is-auto-height" : ""}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      aria-label={ariaLabel}
      aria-current={active ? "true" : undefined}
      style={{ ...box, zIndex: win.z }}
      onPointerDown={onFocus}
    >
      <div
        className="bb-win-title"
        onPointerDown={(e) => {
          if (win.maximized) return;
          drag.current = { dx: e.clientX - win.x, dy: e.clientY - win.y, sx: e.clientX, sy: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const x = e.clientX - drag.current.dx;
          const y = e.clientY - drag.current.dy;
          onMove(x, y);
          const edge = snapEdgeAt(x, y, useWorkspaceStore.getState().area);
          setSnapPreview(edge);
        }}
        onPointerUp={(e) => {
          if (!drag.current) return;
          const x = e.clientX - drag.current.dx;
          const y = e.clientY - drag.current.dy;
          const moved = Math.abs(e.clientX - drag.current.sx) + Math.abs(e.clientY - drag.current.sy) > 8;
          drag.current = null;
          setSnapPreview(null);
          if (moved) onSnap(x, y);
        }}
        onDoubleClick={onMaximize}
      >
        <strong
          id={titleId}
          ref={titleRef as React.RefObject<HTMLElement>}
          tabIndex={-1}
          data-bb-win-title=""
        >
          {win.title}
        </strong>
        {record && badge && (
          <span
            className={`bb-mode ${
              badge === "ALTERAR" || badge === "NOVO" ? "is-alterar" : "is-consultar"
            }${badge === "NOVO" ? " is-novo" : ""}`}
          >
            {badge}
          </span>
        )}
        {win.dirty && (
          <span className="bb-dirty" title="não salvo" aria-label="não salvo" />
        )}
        {win.dirtyCount > 0 && (
          <span style={{ fontSize: 12, color: "var(--bb-unsaved)", fontWeight: 600 }}>
            {win.dirtyCount} {win.dirtyCount === 1 ? "alteração não salva" : "alterações não salvas"}
          </span>
        )}
        <div className="bb-win-ctrls" data-bb-chrome="" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          {win.kind === "aba" && (
            <button type="button" title="Encaixar como aba" onClick={onDock}>
              ▣
            </button>
          )}
          <button type="button" title="Minimizar" onClick={onMinimize}>
            —
          </button>
          <button type="button" title={win.maximized ? "Restaurar" : "Maximizar"} onClick={onMaximize}>
            {win.maximized ? "❐" : "□"}
          </button>
          <button type="button" className="bb-win-close" title="Fechar" onClick={onClose}>
            ×
          </button>
        </div>
      </div>
      {record && !novo && (
        <div data-bb-chrome="" style={{ display: "flex", gap: 6, padding: "4px 8px", borderBottom: "1px solid var(--bb-border)" }}>
          <button type="button" className="bb-tbtn is-alterar" onClick={onToggleMode} aria-keyshortcuts="F2" title="Alterar Registro (F2)">
            {win.mode === "alterar" ? "Consultar (F2)" : "Alterar (F2)"}
          </button>
        </div>
      )}
      <div
        className={`bb-win-body ${
          win.mode === "consultar" ? "bb-consultar bb-mode-consultar" : "bb-alterar"
        }`}
      >
        <RecordModeProvider mode={recordMode}>
          <DirtyTracker enabled={record} windowId={win.id} onDirty={onDirty}>
            <WindowBody win={win} onClose={onClose} />
          </DirtyTracker>
        </RecordModeProvider>
      </div>
      {snapPreview &&
        typeof document !== "undefined" &&
        document.querySelector(".bb-workspace") &&
        createPortal(
          <div
            className="bb-snap-preview"
            style={
              snapPreview === "top"
                ? { left: 0, top: 0, right: 0, bottom: 0 }
                : snapPreview === "left"
                  ? { left: 0, top: 0, width: "50%", bottom: 0 }
                  : { right: 0, top: 0, width: "50%", bottom: 0 }
            }
          />,
          document.querySelector(".bb-workspace") as HTMLElement,
        )}
      {!win.maximized &&
        (["n", "s", "e", "w", "ne", "nw", "se", "sw"] as const).map((edge) => (
          <div key={edge} className={`bb-win-resize ${edge}`} onPointerDown={(e) => startResize(e, edge)} />
        ))}
      {win.askClose && (
        <div className="bb-dialog-veil" role="dialog" aria-modal="true" aria-labelledby={`close-${win.id}`}>
          <div className="bb-dialog">
            <h2 id={`close-${win.id}`}>Salvar alterações em ‘{win.title}’?</h2>
            <p>Descartar fecha sem gravar. Cancelar volta para a janela.</p>
            <div className="bb-dialog-actions">
              {win.mode !== "consultar" && (
                <button type="button" className="bb-btn is-primary" onClick={onSave}>
                  Salvar
                </button>
              )}
              <button type="button" className="bb-btn is-danger" onClick={onDiscard}>
                Descartar
              </button>
              <button type="button" className="bb-btn" onClick={onCancelClose}>
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProcedimentoNaJanela({ id, onClose }: { id: string; onClose: () => void }) {
  const sessao = useSession();
  const podePublicar = temPermissaoEspecial(sessao?.permissoesEspeciais, "procedimento.publicar");
  const podeAprovar = temPermissao(sessao?.permissoesModulos, "laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  return <ProcedimentoEditor procId={id} podePublicar={podePublicar} podeAprovar={podeAprovar} onFechar={onClose} />;
}

function WindowBody({ win, onClose }: { win: FloatingWin; onClose: () => void }) {
  const payload = win.payload ?? {};
  if (win.kind === "aba") {
    return <div id={`bb-slot-${String(payload.tabId ?? "")}`} style={{ flex: 1, minHeight: 280, height: "100%" }} />;
  }
  if (win.kind === "log") {
    return <LogPanel ownerKind={String(payload.ownerKind ?? "")} ownerId={String(payload.ownerId ?? "")} />;
  }
  if (win.kind === "propriedades") {
    return <PropriedadesPanel ownerKind={String(payload.ownerKind ?? "")} ownerId={String(payload.ownerId ?? "")} />;
  }
  if (win.kind === "equipamento" && payload.tag) {
    return <EquipamentoEditor key={String(payload.tag)} tag={String(payload.tag)} windowId={win.id} onDone={onClose} />;
  }
  if (win.kind === "os" && payload.novo) {
    return <NovaOsPage />;
  }
  if (win.kind === "os" && payload.numero != null) {
    return <OsEditor numero={Number(payload.numero)} codigo={String(payload.codigo ?? win.title)} onDone={onClose} windowId={win.id} />;
  }
  if (win.kind === "plano" && payload.id) {
    return <PlanoForm planoId={String(payload.id)} windowId={win.id} onDone={onClose} />;
  }
  if (win.kind === "procedimento" && payload.id) {
    return <ProcedimentoNaJanela id={String(payload.id)} onClose={onClose} />;
  }
  if (win.kind === "padrao" && payload.id) {
    return <PadraoJanela id={String(payload.id)} />;
  }
  if (win.kind === "laudo") {
    return (
      <LaudoEditor
        key={String(payload.id ?? payload.tipo ?? "novo")}
        laudoId={payload.id != null ? String(payload.id) : undefined}
        tipo={payload.tipo != null ? String(payload.tipo) : undefined}
        equipamentoTag={payload.equipamentoTag != null ? String(payload.equipamentoTag) : undefined}
        osNumero={payload.osNumero != null && payload.osNumero !== "" ? Number(payload.osNumero) : undefined}
        fluxoAnalise={payload.fluxoAnalise === true || payload.fluxoAnalise === "true"}
        windowId={win.id}
        onDone={onClose}
      />
    );
  }
  if (payload && Object.keys(payload).length) {
    return <pre style={{ margin: 0, whiteSpace: "pre-wrap" }}>{JSON.stringify(payload, null, 2)}</pre>;
  }
  return <p style={{ color: "var(--bb-text-muted)" }}>Janela {win.kind}.</p>;
}

/** Marca campos sujos; o bloqueio de edição em Consultar é por React (RecordModeProvider). */
function DirtyTracker({
  enabled,
  windowId,
  onDirty,
  children,
}: {
  enabled: boolean;
  windowId: string;
  onDirty: (count: number) => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const onDirtyRef = useRef(onDirty);
  onDirtyRef.current = onDirty;

  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled) return;
    let timer = 0;
    const mark = () => {
      const n = root.querySelectorAll(".bb-dirty-field").length;
      onDirtyRef.current(n);
    };
    const onInput = (e: Event) => {
      const el = e.target as HTMLElement | null;
      if (!el || el.closest("[data-bb-chrome]")) return;
      el.classList.add("bb-dirty-field");
      // O store não pode atualizar dentro do input: o re-render devolve o value
      // controlado antes do onChange do React e o caractere some. O ● espera o evento acabar.
      window.clearTimeout(timer);
      timer = window.setTimeout(mark, 0);
    };
    root.addEventListener("input", onInput);
    root.addEventListener("change", onInput);
    const onClean = (ev: Event) => {
      const id = (ev as CustomEvent<{ id?: string }>).detail?.id;
      if (id !== windowId) return;
      root.querySelectorAll(".bb-dirty-field").forEach((el) => el.classList.remove("bb-dirty-field"));
      onDirtyRef.current(0);
    };
    window.addEventListener("bb-edicao-limpa", onClean);
    return () => {
      window.clearTimeout(timer);
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onInput);
      window.removeEventListener("bb-edicao-limpa", onClean);
    };
  }, [enabled, windowId]);

  return <div ref={ref}>{children}</div>;
}
