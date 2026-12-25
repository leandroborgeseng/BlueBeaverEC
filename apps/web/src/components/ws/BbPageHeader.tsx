"use client";

import type { ReactNode } from "react";

/**
 * Cabeçalho único de página (N13).
 * Esquerda: título + subtítulo. Direita: Atualizar (ícone), ações secundárias, no máximo uma ação principal.
 * Ordem da página: cabeçalho → abas → filtros → conteúdo.
 */
export function BbPageHeader({
  title,
  subtitle,
  onRefresh,
  secondary,
  primary,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  onRefresh?: () => void;
  /** Ações secundárias (ghost / outline). */
  secondary?: ReactNode;
  /** Única ação principal de criação (laranja). */
  primary?: ReactNode;
  /** Atalho legado: bloco de ações à direita (preferir secondary + primary). */
  actions?: ReactNode;
}) {
  const direita = actions ?? (
    <>
      {onRefresh ? (
        <button
          type="button"
          className="bb-icon-btn"
          aria-label="Atualizar"
          title="Atualizar"
          onClick={onRefresh}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M13.5 8a5.5 5.5 0 1 1-1.4-3.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path d="M13.5 3.5v3h-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
      {secondary}
      {primary}
    </>
  );

  return (
    <header className="bb-page-header" data-bb-region="page-header">
      <div className="bb-page-header-text">
        <h1 className="bb-page-title">{title}</h1>
        {subtitle != null && subtitle !== "" ? <div className="bb-page-subtitle">{subtitle}</div> : null}
      </div>
      {(onRefresh || secondary || primary || actions) && (
        <div className="bb-page-header-actions" role="group" aria-label="Ações da página">
          {direita}
        </div>
      )}
    </header>
  );
}

/** Alias público pedido na auditoria. */
export const PageHeader = BbPageHeader;
