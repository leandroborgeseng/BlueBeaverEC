"use client";

import type { ReactNode } from "react";

export type BbSegmentItem = {
  id: string;
  label: ReactNode;
  disabled?: boolean;
};

/**
 * Segmento neutro (N22): muda a visão/filtro do mesmo conteúdo (Estoque, OS por área, Qualidade).
 */
export function BbSegmented({
  items,
  value,
  onChange,
  "aria-label": ariaLabel = "Visão",
  className,
}: {
  items: BbSegmentItem[];
  value: string;
  onChange: (id: string) => void;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <div
      className={`bb-segmented${className ? ` ${className}` : ""}`}
      role="group"
      aria-label={ariaLabel}
    >
      {items.map((item) => {
        const on = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            className={`bb-segment${on ? " is-on" : ""}`}
            aria-pressed={on}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
