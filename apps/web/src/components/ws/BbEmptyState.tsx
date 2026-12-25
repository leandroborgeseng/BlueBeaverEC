"use client";

import type { ReactNode } from "react";

/**
 * Estado vazio padronizado (N30): motivo claro + ação útil quando aplicável.
 */
export function BbEmptyState({
  title,
  description,
  action,
  tone = "neutral",
}: {
  /** Motivo principal (obrigatório). */
  title: string;
  /** Orientação ou contexto adicional. */
  description?: ReactNode;
  /** CTA útil (ex.: Abrir chamado, Novo…). */
  action?: ReactNode;
  tone?: "neutral" | "info";
}) {
  return (
    <div
      className={`bb-empty-state${tone === "info" ? " is-info" : ""}`}
      role="status"
      data-bb-empty="true"
    >
      <p className="bb-empty-state-title">{title}</p>
      {description != null && description !== "" ? (
        <div className="bb-empty-state-desc">{description}</div>
      ) : null}
      {action ? <div className="bb-empty-state-action">{action}</div> : null}
    </div>
  );
}
