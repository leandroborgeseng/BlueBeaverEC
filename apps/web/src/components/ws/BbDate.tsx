"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

export type BbDateMode = "date" | "month";

export function mascararData(bruto: string, mode: BbDateMode = "date") {
  const digitos = bruto.replace(/\D/g, "").slice(0, mode === "month" ? 6 : 8);
  if (mode === "month") {
    if (digitos.length <= 2) return digitos;
    return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  }
  if (digitos.length <= 2) return digitos;
  if (digitos.length <= 4) return `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
  return `${digitos.slice(0, 2)}/${digitos.slice(2, 4)}/${digitos.slice(4)}`;
}

export function isoParaExibicao(iso: string, mode: BbDateMode = "date") {
  if (!iso) return "";
  if (mode === "month") {
    const m = /^(\d{4})-(\d{2})/.exec(iso);
    return m ? `${m[2]}/${m[1]}` : "";
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Converte DD/MM/AAAA (ou MM/AAAA) em ISO. Data inválida devolve null. */
export function exibicaoParaIso(texto: string, mode: BbDateMode = "date"): string | null {
  if (mode === "month") {
    const m = /^(\d{2})\/(\d{4})$/.exec(texto);
    if (!m) return null;
    const mes = Number(m[1]);
    const ano = Number(m[2]);
    if (mes < 1 || mes > 12 || ano < 1000) return null;
    return `${m[2]}-${m[1]}`;
  }
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const ano = Number(m[3]);
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCFullYear() !== ano || dt.getUTCMonth() !== mes - 1 || dt.getUTCDate() !== dia) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function BbDate({
  name,
  id,
  value,
  defaultValue = "",
  onChange,
  mode = "date",
  required,
  disabled,
  readOnly,
  "aria-label": ariaLabel,
  "aria-required": ariaRequired,
  className,
  style,
}: {
  name?: string;
  id?: string;
  /** ISO: AAAA-MM-DD ou AAAA-MM. */
  value?: string;
  defaultValue?: string;
  onChange?: (iso: string) => void;
  mode?: BbDateMode;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  "aria-label"?: string;
  "aria-required"?: boolean;
  className?: string;
  /**
   * N15: só largura/flex no contêiner. Borda, fundo, raio e altura ficam no campo interno.
   * Propriedades de borda/fundo/altura no `style` são ignoradas no wrapper.
   */
  style?: CSSProperties;
}) {
  const controlado = value !== undefined;
  const [interno, setInterno] = useState(defaultValue);
  const iso = controlado ? value : interno;
  const [texto, setTexto] = useState(() => isoParaExibicao(iso, mode));
  const [invalido, setInvalido] = useState(false);
  const nativo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTexto(isoParaExibicao(iso, mode));
    setInvalido(false);
  }, [iso, mode]);

  function emitir(proximo: string) {
    if (!controlado) setInterno(proximo);
    onChange?.(proximo);
  }

  function aoDigitar(bruto: string) {
    const mascarado = mascararData(bruto, mode);
    setTexto(mascarado);
    if (!mascarado) {
      setInvalido(false);
      emitir("");
      return;
    }
    const completo = mode === "month" ? mascarado.length === 7 : mascarado.length === 10;
    if (!completo) {
      setInvalido(false);
      return;
    }
    const convertido = exibicaoParaIso(mascarado, mode);
    if (!convertido) {
      setInvalido(true);
      return;
    }
    setInvalido(false);
    emitir(convertido);
  }

  const placeholder = mode === "month" ? "MM/AAAA" : "DD/MM/AAAA";

  // N15: contêiner aceita apenas dimensões de layout.
  const wrapStyle: CSSProperties | undefined = style
    ? {
        width: style.width,
        minWidth: style.minWidth,
        maxWidth: style.maxWidth,
        flex: style.flex,
        flexGrow: style.flexGrow,
        flexShrink: style.flexShrink,
        flexBasis: style.flexBasis,
        alignSelf: style.alignSelf,
        margin: style.margin,
        marginTop: style.marginTop,
        marginRight: style.marginRight,
        marginBottom: style.marginBottom,
        marginLeft: style.marginLeft,
      }
    : undefined;

  return (
    <span className={`bb-date${mode === "month" ? " is-month" : ""}`} style={wrapStyle}>
      <input
        id={id}
        className={`bb-field bb-date-input${className ? ` ${className}` : ""}`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-required={ariaRequired || required || undefined}
        aria-invalid={invalido || undefined}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        value={texto}
        onChange={(e) => aoDigitar(e.target.value)}
      />
      <button
        type="button"
        className="bb-date-btn"
        aria-label={mode === "month" ? "Abrir seletor de mês" : "Abrir calendário"}
        disabled={disabled || readOnly}
        onClick={() => {
          const el = nativo.current;
          if (!el) return;
          if (typeof el.showPicker === "function") {
            try {
              el.showPicker();
              return;
            } catch {
              /* alguns navegadores exigem o clique nativo */
            }
          }
          el.focus();
          el.click();
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2 6.5h12M5 2v2.5M11 2v2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
      {name ? <input type="hidden" name={name} value={iso} /> : null}
      <input
        ref={nativo}
        className="bb-date-native"
        tabIndex={-1}
        aria-hidden="true"
        type={mode === "month" ? "month" : "date"}
        value={(iso || "").slice(0, mode === "month" ? 7 : 10)}
        disabled={disabled}
        onChange={(e) => {
          const proximo = e.target.value;
          setInvalido(false);
          emitir(proximo);
          setTexto(isoParaExibicao(proximo, mode));
        }}
      />
    </span>
  );
}
