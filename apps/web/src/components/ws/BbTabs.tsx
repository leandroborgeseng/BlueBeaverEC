"use client";

import {
  useCallback,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";

export type BbTabItem = {
  id: string;
  label: ReactNode;
  disabled?: boolean;
};

/**
 * Abas sublinhadas (N22): mudam de conteúdo/seção.
 * role="tablist" / role="tab" com setas, Home e End.
 */
export function BbTabs({
  items,
  value,
  onChange,
  "aria-label": ariaLabel = "Seções",
  className,
}: {
  items: BbTabItem[];
  value: string;
  onChange: (id: string) => void;
  "aria-label"?: string;
  className?: string;
}) {
  const baseId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const focaveis = items.map((it, i) => ({ ...it, i })).filter((it) => !it.disabled);

  const focar = useCallback(
    (idx: number) => {
      const item = focaveis[idx];
      if (!item) return;
      onChange(item.id);
      refs.current[item.i]?.focus();
    },
    [focaveis, onChange],
  );

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const atual = focaveis.findIndex((it) => it.id === value);
    if (atual < 0) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      focar((atual + 1) % focaveis.length);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focar((atual - 1 + focaveis.length) % focaveis.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      focar(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focar(focaveis.length - 1);
    }
  }

  return (
    <div
      className={`bb-underlined-tabs${className ? ` ${className}` : ""}`}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
    >
      {items.map((item, i) => {
        const on = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={on}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={on ? 0 : -1}
            disabled={item.disabled}
            className={`bb-underlined-tab${on ? " is-on" : ""}`}
            onClick={() => onChange(item.id)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function BbTabPanel({
  id,
  tabId,
  value,
  children,
  className,
}: {
  id: string;
  tabId: string;
  value: string;
  children: ReactNode;
  className?: string;
}) {
  if (value !== tabId) return null;
  return (
    <div
      role="tabpanel"
      id={id}
      aria-labelledby={tabId}
      className={className}
      tabIndex={0}
    >
      {children}
    </div>
  );
}
