"use client";

import { type CSSProperties, type ReactNode } from "react";

export const ROW_STRIPE = "var(--bb-surface-alt)";
export const ROW_SEL = "var(--bb-row-selected)";
export const HEADER_BG = "var(--bb-header)";

export function padCount(n: number) {
  return String(n).padStart(4, "0");
}

export function WinScreen({
  title,
  toolbar,
  filters,
  footer,
  error,
  children,
  carregando,
  onRetry,
  onLimpar,
}: {
  title: string;
  toolbar?: ReactNode;
  filters?: ReactNode;
  footer?: ReactNode;
  error?: string | null;
  children: ReactNode;
  carregando?: boolean;
  onRetry?: () => void;
  onLimpar?: () => void;
}) {
  return (
    <div className="bb-screen bb-win-screen">
      <h1 className="bb-screen-title">{title}</h1>
      {toolbar ? (
        <div className="bb-toolbar" role="toolbar" aria-label={title}>
          {toolbar}
        </div>
      ) : null}
      {filters ? <div className="bb-filters">{filters}</div> : null}
      {onLimpar ? (
        <div className="bb-chips">
          <button type="button" className="bb-btn" onClick={onLimpar}>
            Limpar
          </button>
        </div>
      ) : null}
      {error ? (
        <div role="alert">
          <span>Não foi possível carregar {title}. {error}</span>{" "}
          {onRetry ? (
            <button type="button" className="bb-btn" onClick={onRetry}>
              Tentar de novo
            </button>
          ) : null}
        </div>
      ) : null}
      {carregando ? (
        <div aria-busy="true" aria-label="Carregando">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="bb-skel" style={{ margin: "6px 0" }} />
          ))}
        </div>
      ) : (
        <div style={{ flex: 1, overflow: "auto", background: "var(--bb-surface)", minHeight: 180 }}>{children}</div>
      )}
      {footer ? <div style={footerBar}>{footer}</div> : null}
    </div>
  );
}

function tomDoBotao(children: ReactNode) {
  const text = typeof children === "string" ? children : "";
  if (text === "Novo" || text.startsWith("Nova")) return "is-novo";
  if (text === "Alterar" || text.startsWith("Alterar")) return "is-alterar";
  if (text === "Excluir") return "is-excluir";
  return "";
}

export function ToolBtn({
  children,
  onClick,
  disabled,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button type="button" className={`bb-tbtn ${tomDoBotao(children)}`.trim()} onClick={onClick} disabled={disabled} title={title} aria-disabled={disabled || undefined}>
      {children}
    </button>
  );
}

export function FRow({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5, flexWrap: "wrap" }}>{children}</div>;
}

export function FItem({
  label,
  children,
  labelWidth = 92,
  grow,
}: {
  label: string;
  children: ReactNode;
  labelWidth?: number;
  grow?: boolean;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flex: grow ? 1 : undefined, minWidth: grow ? 180 : undefined }}>
      <span style={{ width: labelWidth, textAlign: "right", fontSize: 12, flexShrink: 0 }}>{label}</span>
      {children}
    </div>
  );
}

/** Espelho inline de `.bb-field` para listas (U-POL-1/2). Preferir `className="bb-field"`. */
export const winFld: CSSProperties = {
  height: "var(--bb-ctl-h)",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius-s)",
  fontSize: "var(--bb-fs-base)",
  fontFamily: "var(--bb-font)",
  padding: "0 var(--bb-pad-x)",
  backgroundColor: "var(--bb-surface)",
  color: "var(--bb-text)",
  boxSizing: "border-box",
  minWidth: 0,
};

export function ZebraTable({
  columns,
  children,
}: {
  columns: Array<{ key: string; label: string; width?: number | string }>;
  children: ReactNode;
}) {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th
              key={c.key}
              style={{
                ...th,
                width: c.width,
                whiteSpace: "nowrap",
              }}
            >
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function zebraRow(index: number, selected: boolean, extra?: CSSProperties): CSSProperties {
  return {
    background: selected ? ROW_SEL : index % 2 === 1 ? ROW_STRIPE : "#fff",
    cursor: "pointer",
    color: "var(--bb-text)",
    boxShadow: selected ? "inset 3px 0 0 var(--bb-row-selected-bar)" : undefined,
    ...extra,
  };
}

export const td: CSSProperties = {
  padding: "0 8px",
  height: "var(--bb-row-h)",
  borderBottom: "1px solid var(--bb-border)",
  whiteSpace: "nowrap",
};

const footerBar: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: 16,
  padding: "6px 8px",
  borderTop: "1px solid var(--bb-border)",
  background: "var(--bb-surface-alt)",
  fontSize: 12,
  color: "var(--bb-text-muted)",
};

const th: CSSProperties = {
  background: HEADER_BG,
  color: "var(--bb-text)",
  textAlign: "left",
  padding: "5px 8px",
  fontWeight: 600,
  position: "sticky",
  top: 0,
  zIndex: 1,
  height: "var(--bb-row-h)",
};
