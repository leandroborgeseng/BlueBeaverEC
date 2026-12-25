"use client";

import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

/**
 * Diálogo padrão (N46): role="dialog", aria-modal, foco gerenciado,
 * rodapé fixo — risco à esquerda; Cancelar e ação principal à direita.
 */
export function BbDialog({
  open,
  title,
  children,
  onClose,
  riskAction,
  cancelLabel = "Cancelar",
  confirmLabel = "Salvar",
  onConfirm,
  confirmTone = "primary",
  busy,
  erro,
  width = "min(480px, 100%)",
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  onClose: () => void;
  /** Ação de risco (Arquivar, Excluir…) — à esquerda. */
  riskAction?: ReactNode;
  cancelLabel?: string;
  confirmLabel?: string;
  onConfirm?: () => void | Promise<void>;
  confirmTone?: "primary" | "danger";
  busy?: boolean;
  erro?: string | null;
  width?: string;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const t = window.setTimeout(() => {
      const root = panelRef.current;
      if (!root) return;
      const first = root.querySelector<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      first?.focus();
    }, 0);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      previousFocus.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const painel = (
    <div
      className="bb-dialog-veil is-fixed"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="bb-dialog bb-dialog-pad"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{ width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className="bb-dialog-title">
          {title}
        </h2>
        <div className="bb-dialog-body">{children}</div>
        {erro ? <div className="bb-dialog-erro" role="alert">{erro}</div> : null}
        <div className="bb-dialog-footer">
          <div className="bb-dialog-risk">{riskAction}</div>
          <div className="bb-dialog-actions">
            <button type="button" className="bb-btn" disabled={busy} onClick={onClose}>
              {cancelLabel}
            </button>
            {onConfirm ? (
              <button
                type="button"
                className={`bb-btn ${confirmTone === "danger" ? "is-danger" : "is-primary"}`}
                disabled={busy}
                onClick={() => void onConfirm()}
              >
                {busy ? "Aguarde…" : confirmLabel}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(painel, document.body);
}

/** Confirmação com consequência em uma linha (N46). */
export function BbConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger,
  busy,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  /** Consequência clara em uma linha. */
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  children?: ReactNode;
}) {
  if (danger) {
    return (
      <BbDialog
        open={open}
        title={title}
        onClose={onCancel}
        cancelLabel={cancelLabel}
        busy={busy}
        riskAction={
          <button
            type="button"
            className="bb-btn is-danger-outline"
            disabled={busy}
            onClick={() => void onConfirm()}
          >
            {busy ? "Aguarde…" : confirmLabel}
          </button>
        }
      >
        {message ? <p className="bb-dialog-message">{message}</p> : null}
        {children}
      </BbDialog>
    );
  }
  return (
    <BbDialog
      open={open}
      title={title}
      onClose={onCancel}
      cancelLabel={cancelLabel}
      confirmLabel={confirmLabel}
      onConfirm={onConfirm}
      confirmTone="primary"
      busy={busy}
    >
      {message ? <p className="bb-dialog-message">{message}</p> : null}
      {children}
    </BbDialog>
  );
}
