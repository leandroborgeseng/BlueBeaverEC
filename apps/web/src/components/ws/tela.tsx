"use client";

import type { ReactNode } from "react";
import { chipsFrom } from "@/store/workspace-logic.mjs";

/** Moldura de tela de menu: toolbar do workspace e o conteúdo que já existia. */
export function TelaWs({
  titulo,
  onAtualizar,
  acoes,
  children,
}: {
  titulo: string;
  onAtualizar?: () => void;
  acoes?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bb-screen">
      <div className="bb-toolbar" role="toolbar" aria-label={titulo}>
        {acoes}
        {onAtualizar ? (
          <button type="button" className="bb-tbtn" title="Atualizar" onClick={onAtualizar}>
            Atualizar
          </button>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function TBtn({
  children,
  onClick,
  disabled,
  title,
  tone,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  tone?: "novo" | "alterar" | "excluir";
}) {
  const extra = tone === "novo" ? "is-novo" : tone === "alterar" ? "is-alterar" : tone === "excluir" ? "is-excluir" : "";
  return (
    <button type="button" className={`bb-tbtn ${extra}`.trim()} onClick={onClick} disabled={disabled} title={title} aria-disabled={disabled || undefined}>
      {children}
    </button>
  );
}

export function ChipsBar({
  filtros,
  onClear,
  onRemove,
}: {
  filtros: Record<string, string | false | null | undefined>;
  onClear: () => void;
  onRemove?: (key: string) => void;
}) {
  const chips = chipsFrom(filtros);
  if (!chips.length) return null;
  return (
    <div className="bb-chips" role="group" aria-label="Filtros aplicados">
      {chips.map((chip) => (
        <span key={chip.key} className="bb-chip">
          {chip.key}: {chip.value}
          {onRemove ? (
            <button type="button" aria-label={`Remover filtro ${chip.key}`} onClick={() => onRemove(chip.key)}>
              ×
            </button>
          ) : null}
        </span>
      ))}
      <button type="button" className="bb-btn" onClick={onClear}>
        Limpar todos
      </button>
    </div>
  );
}

export function GradeSkeleton({ linhas = 8 }: { linhas?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="bb-skel" style={{ margin: "6px 0" }} />
      ))}
    </div>
  );
}

export function ErroCarga({ texto, onRetry }: { texto: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <span>{texto}</span>{" "}
      <button type="button" className="bb-btn" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  );
}
