"use client";

import type { CSSProperties, ReactNode } from "react";

/** Barra de filtros do workspace: grade 12 colunas, labels acima sem ":". */
export function BbFilterBar({
  children,
  className,
  style,
  "aria-label": ariaLabel = "Filtros",
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  "aria-label"?: string;
}) {
  return (
    <div
      className={`bb-filter-bar${className ? ` ${className}` : ""}`}
      role="search"
      aria-label={ariaLabel}
      style={style}
    >
      <div className="bb-filter-grid">{children}</div>
    </div>
  );
}

export function BbFilterField({
  label,
  htmlFor,
  span = 2,
  children,
  required,
}: {
  label: string;
  htmlFor?: string;
  span?: 2 | 3 | 4 | 5 | 6 | 12;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <div className={`bb-field-stack bb-span-${span}`}>
      {htmlFor ? (
        <label htmlFor={htmlFor} className={required ? "bb-label bb-req-label" : "bb-label"}>
          {label}
        </label>
      ) : (
        <span className={required ? "bb-label bb-req-label" : "bb-label"}>{label}</span>
      )}
      {children}
    </div>
  );
}

/** Espaçador de label para alinhar botões à base dos campos. */
export function BbFilterActions({ children }: { children: ReactNode }) {
  return (
    <div className="bb-field-stack bb-span-2 bb-filter-actions">
      <span className="bb-label" aria-hidden="true">
        &nbsp;
      </span>
      <div className="bb-filter-buttons">{children}</div>
    </div>
  );
}
