"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export type BbRowAction = {
  id: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
};

/** Menu "⋯" para ações secundárias de linha (N14). */
export function BbRowActions({
  actions,
  label = "Ações da linha",
}: {
  actions: BbRowAction[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!actions.length) return null;

  return (
    <div className="bb-row-actions" ref={rootRef}>
      <button
        type="button"
        className="bb-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        style={{ minWidth: 32, padding: "0 8px" }}
      >
        ⋯
      </button>
      {open ? (
        <div className="bb-row-actions-menu" role="menu" id={menuId}>
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitem"
              disabled={a.disabled}
              style={a.danger ? { color: "var(--bb-danger)" } : undefined}
              onClick={() => {
                setOpen(false);
                a.onClick();
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function BbRowActionsSlot({ children }: { children: ReactNode }) {
  return <div className="bb-row-actions">{children}</div>;
}
