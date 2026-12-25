"use client";

import type { ReactNode } from "react";
import { BbDialog } from "@/components/ws/BbDialog";

/** Modal de formulário (N46) — delega ao BbDialog padrão. */
export function FormDialog({
  open,
  title,
  children,
  confirmLabel = "Salvar",
  cancelLabel = "Cancelar",
  busy,
  erro,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  busy?: boolean;
  erro?: string | null;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  return (
    <BbDialog
      open={open}
      title={title}
      onClose={onCancel}
      cancelLabel={cancelLabel}
      confirmLabel={busy ? "Salvando…" : confirmLabel}
      onConfirm={onConfirm}
      busy={busy}
      erro={erro}
    >
      <div style={{ display: "grid", gap: "var(--bb-field-gap)" }}>{children}</div>
    </BbDialog>
  );
}
