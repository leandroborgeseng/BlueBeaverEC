"use client";

import { useEffect, useState } from "react";
import { FieldLabel, fieldStyle } from "@/components/ui/aion-ui";
import { BbConfirmDialog, BbDialog } from "@/components/ws/BbDialog";

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  danger,
  requireJustification,
  justificationMin = 3,
  justificationOptions,
  justificationLabel = "Justificativa",
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  requireJustification?: boolean;
  justificationMin?: number;
  justificationOptions?: string[];
  justificationLabel?: string;
  children?: React.ReactNode;
  onConfirm: (justificativa?: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const [justificativa, setJustificativa] = useState("");
  const [motivo, setMotivo] = useState("");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const temOpcoes = Boolean(justificationOptions?.length);

  useEffect(() => {
    if (open) {
      setJustificativa("");
      setMotivo("");
      setErro(null);
      setBusy(false);
    }
  }, [open]);

  async function submit() {
    let texto: string | undefined;
    if (requireJustification && temOpcoes) {
      if (!motivo.trim()) {
        setErro("Selecione o motivo");
        return;
      }
      texto = justificativa.trim() ? `${motivo.trim()} — ${justificativa.trim()}` : motivo.trim();
    } else if (requireJustification) {
      if (justificativa.trim().length < justificationMin) {
        setErro(`Justificativa obrigatória (mín. ${justificationMin} caracteres)`);
        return;
      }
      texto = justificativa.trim();
    }
    setBusy(true);
    setErro(null);
    try {
      await onConfirm(texto);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
      setBusy(false);
    }
  }

  const corpo = (
    <>
      {message ? <p className="bb-dialog-message">{message}</p> : null}
      {requireJustification && (
        <div style={{ marginBottom: 14 }}>
          <FieldLabel>{justificationLabel}</FieldLabel>
          {temOpcoes ? (
            <>
              <select
                autoFocus
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="bb-field"
                style={{ ...fieldStyle, marginBottom: 8 }}
              >
                <option value="">Selecione…</option>
                {justificationOptions!.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <textarea
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
                rows={2}
                className="bb-field"
                style={fieldStyle}
                placeholder="Complemento (opcional)"
              />
            </>
          ) : (
            <textarea
              autoFocus
              value={justificativa}
              onChange={(e) => setJustificativa(e.target.value)}
              rows={3}
              className="bb-field"
              style={fieldStyle}
              placeholder="Descreva o motivo…"
            />
          )}
        </div>
      )}
      {children}
    </>
  );

  if (!requireJustification && !children) {
    return (
      <BbConfirmDialog
        open={open}
        title={title}
        message={message}
        confirmLabel={confirmLabel}
        cancelLabel={cancelLabel}
        danger={danger}
        busy={busy}
        onConfirm={() => void submit()}
        onCancel={onCancel}
      />
    );
  }

  if (danger) {
    return (
      <BbDialog
        open={open}
        title={title}
        onClose={onCancel}
        cancelLabel={cancelLabel}
        busy={busy}
        erro={erro}
        riskAction={
          <button
            type="button"
            className="bb-btn is-danger-outline"
            disabled={busy}
            onClick={() => void submit()}
          >
            {busy ? "Aguarde…" : confirmLabel}
          </button>
        }
      >
        {corpo}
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
      onConfirm={() => void submit()}
      busy={busy}
      erro={erro}
    >
      {corpo}
    </BbDialog>
  );
}
