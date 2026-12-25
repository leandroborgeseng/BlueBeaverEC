"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

export type BbMultiOption = { value: string; label: string };

/** Concordância singular/plural: "1 participante", "2 participantes". */
export function rotuloContagem(n: number, labelPlural: string): string {
  if (n !== 1) return labelPlural;
  if (labelPlural.endsWith("ores")) return labelPlural.slice(0, -2); // setores → setor
  if (labelPlural.endsWith("s")) return labelPlural.slice(0, -1);
  return labelPlural;
}

/**
 * Seletor múltiplo com busca, checkboxes e chips (N17).
 * Operação completa por teclado sem Ctrl.
 */
export function BbMultiSelect({
  options,
  value,
  onChange,
  name,
  label = "itens",
  ariaLabel,
  disabled,
  placeholder = "Buscar…",
  minVisible = 6,
}: {
  options: BbMultiOption[];
  value: string[];
  onChange: (next: string[]) => void;
  name?: string;
  /** Ex.: "equipamentos" → "3 equipamentos" */
  label?: string;
  ariaLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  minVisible?: number;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const searchId = `${uid}-search`;
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = useMemo(() => new Set(value), [value]);
  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return options;
    return options.filter((o) => o.label.toLowerCase().includes(t) || o.value.toLowerCase().includes(t));
  }, [options, q]);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function toggle(v: string) {
    if (disabled) return;
    if (selected.has(v)) onChange(value.filter((x) => x !== v));
    else onChange([...value, v]);
  }

  function remove(v: string) {
    if (disabled) return;
    onChange(value.filter((x) => x !== v));
  }

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setHi((h) => Math.min(filtradas.length - 1, h + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHi((h) => Math.max(0, h - 1));
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      const opt = filtradas[hi];
      if (opt) {
        e.preventDefault();
        toggle(opt.value);
      }
      return;
    }
    if ((e.key === "Backspace" || e.key === "Delete") && !q && value.length) {
      e.preventDefault();
      remove(value[value.length - 1]!);
    }
  }

  const contagem = `${value.length} ${rotuloContagem(value.length, label)}`;

  return (
    <div ref={rootRef} className="bb-multiselect" data-bb-multiselect="">
      {name &&
        value.map((v) => (
          <input key={v} type="hidden" name={name} value={v} />
        ))}
      <div className="bb-multiselect-chips" aria-live="polite">
        {value.map((v) => {
          const opt = options.find((o) => o.value === v);
          return (
            <span key={v} className="bb-chip">
              <span>{opt?.label ?? v}</span>
              {!disabled && (
                <button
                  type="button"
                  className="bb-chip-x"
                  aria-label={`Remover ${opt?.label ?? v}`}
                  onClick={() => remove(v)}
                >
                  ×
                </button>
              )}
            </span>
          );
        })}
        <span className="bb-multiselect-count">{contagem}</span>
      </div>
      <button
        type="button"
        className="bb-field bb-multiselect-trigger"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel ?? `Selecionar ${label}`}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "Fechar lista" : "Abrir lista"}
      </button>
      {open && (
        <div className="bb-multiselect-panel" id={listId} role="listbox" aria-multiselectable="true" aria-label={ariaLabel ?? label}>
          <label className="bb-label" htmlFor={searchId}>
            Buscar
          </label>
          <input
            ref={searchRef}
            id={searchId}
            className="bb-field"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setHi(0);
            }}
            onKeyDown={onSearchKey}
            placeholder={placeholder}
            disabled={disabled}
            aria-autocomplete="list"
          />
          <ul
            className="bb-multiselect-list"
            style={{ maxHeight: `calc(${Math.max(minVisible, 6)} * var(--bb-ctl-h) + 8px)` }}
          >
            {filtradas.length === 0 && (
              <li className="bb-multiselect-empty">Nenhuma opção</li>
            )}
            {filtradas.map((o, i) => {
              const on = selected.has(o.value);
              return (
                <li key={o.value}>
                  <label
                    className={`bb-multiselect-opt${i === hi ? " is-hi" : ""}${on ? " is-on" : ""}`}
                    onMouseEnter={() => setHi(i)}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={disabled}
                      onChange={() => toggle(o.value)}
                      aria-checked={on}
                    />
                    <span>{o.label}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
