"use client";

import { useEffect, useId, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { BbDate } from "@/components/ws/BbDate";

export type OsDialogCtx = {
  numero: number;
  codigo: string;
  statusLabel: string;
  alocacao: "INTERNA" | "EXTERNA";
  abertura?: string | null;
  setorNome: string;
  setorCodigo?: string;
  responsavelId?: string;
};

export const ORANGE = "var(--aion-primary)";
export const YELLOW = "var(--bb-required)";
export const GRAY = "var(--bb-surface-alt)";
export const BLUE = "var(--bb-link)";

export function Overlay({ onClose, children, fixed }: { onClose: () => void; children: ReactNode; fixed?: boolean }) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="presentation"
      style={{ ...overlay, position: fixed ? "fixed" : "absolute", zIndex: fixed ? 80 : overlay.zIndex }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>
  );
}

export function WinForm({
  title,
  children,
  onSubmit,
  onCancel,
  busy,
  continuar,
  setContinuar,
  erro,
  showContinuar = true,
  extraLeft,
  extraRight,
  submitLabel = "Salvar",
  cancelLabel = "Cancelar",
  onSubmitAndClose,
  submitAndCloseLabel = "Salvar e Fechar",
  hideSubmit,
  hideCancel,
  width,
  workspace,
}: {
  title: string;
  children: ReactNode;
  onSubmit?: (e: FormEvent) => void;
  onCancel: () => void;
  busy?: boolean;
  continuar?: boolean;
  setContinuar?: (v: boolean) => void;
  erro?: string | null;
  showContinuar?: boolean;
  extraLeft?: ReactNode;
  extraRight?: ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  onSubmitAndClose?: () => void;
  submitAndCloseLabel?: string;
  hideSubmit?: boolean;
  hideCancel?: boolean;
  width?: string;
  /** Moldura do workspace. Os demais diálogos de OS permanecem no visual anterior. */
  workspace?: boolean;
}) {
  const inner = (
    <>
      <div style={workspace ? titleBarWs : titleBar}>
        <span className={workspace ? "bb-screen-title" : undefined} style={workspace ? undefined : { color: ORANGE, fontWeight: 800, fontSize: 13 }}>{title}</span>
        <button type="button" onClick={onCancel} style={xBtn}>
          ×
        </button>
      </div>
      <div style={{ padding: "10px 14px 8px", background: workspace ? "var(--bb-surface)" : GRAY, flex: 1, overflow: "auto", minHeight: 0 }}>
        {erro && <div style={{ color: "#a00", fontSize: 12, marginBottom: 8 }}>{erro}</div>}
        {children}
      </div>
      <div style={workspace ? footerWs : footer}>
        {extraLeft}
        {showContinuar && setContinuar && (
          <label style={{ fontSize: 12, display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={Boolean(continuar)} onChange={(e) => setContinuar(e.target.checked)} />
            Continuar Incluindo
          </label>
        )}
        <div style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {extraRight}
          {!hideCancel && (
            <button type="button" className="bb-btn" onClick={onCancel} style={cancelBtn}>
              {cancelLabel}
            </button>
          )}
          {onSubmitAndClose && (
            <button type="button" className="bb-btn" disabled={busy} style={saveBtn} onClick={onSubmitAndClose}>
              {busy ? "Salvando…" : submitAndCloseLabel}
            </button>
          )}
          {!hideSubmit && onSubmit && (
            <button type="submit" className="bb-btn is-primary" disabled={busy} style={primaryBtn}>
              {busy ? "Salvando…" : submitLabel}
            </button>
          )}
        </div>
      </div>
    </>
  );

  const caixa = workspace ? { ...dialog, ...dialogWs, width: width ?? dialog.width } : { ...dialog, width: width ?? dialog.width };
  const cls = workspace ? "bb-screen bb-eq-window" : undefined;
  if (onSubmit) {
    return (
      <form className={cls} noValidate onSubmit={onSubmit} style={caixa} onMouseDown={(e) => e.stopPropagation()}>
        {inner}
      </form>
    );
  }
  return (
    <div className={cls} style={caixa} onMouseDown={(e) => e.stopPropagation()}>
      {inner}
    </div>
  );
}

export function Cabecalho({ ctx, numeroLabel = "Número da OS:" }: { ctx: OsDialogCtx; numeroLabel?: string }) {
  const status = `OS ${ctx.statusLabel} - ${ctx.alocacao === "EXTERNA" ? "Externa" : "Interna"}`;
  const { data, hora } = splitAbertura(ctx.abertura);
  return (
    <div style={{ marginBottom: 10, fontSize: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <span style={lab}>{numeroLabel}</span>
        <strong>{ctx.codigo.replace(/^OS-/, "")}</strong>
        <span style={{ color: "#1a5fb4", fontWeight: 700, marginLeft: 8 }}>{status}</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8, alignItems: "baseline" }}>
          Data/Hora de Abertura:
          <strong>{data}</strong>
          <strong>{hora}</strong>
        </span>
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 6, alignItems: "center" }}>
        <span style={lab}>Setor/Cliente:</span>
        <span style={{ width: 44, background: YELLOW, border: "1px solid #ccc", padding: "2px 6px", minHeight: 22 }}>
          {ctx.setorCodigo || ""}
        </span>
        <span style={{ flex: 1, background: "#d9d9d9", border: "1px solid #ccc", padding: "2px 8px" }}>{ctx.setorNome}</span>
      </div>
    </div>
  );
}

export function Linha({
  label,
  children,
  align,
  labelWidth,
}: {
  label: string;
  children: ReactNode;
  align?: "start";
  labelWidth?: number;
}) {
  return (
    <div style={{ display: "flex", gap: 8, alignItems: align === "start" ? "flex-start" : "center", marginBottom: 6 }}>
      <span style={{ ...lab, width: labelWidth ?? lab.width, paddingTop: align === "start" ? 4 : 0 }}>{label}</span>
      {children}
    </div>
  );
}

export function Combo({
  value,
  onChange,
  options,
  yellow,
  width,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  yellow?: boolean;
  width?: number | string;
}) {
  const id = useId();
  return (
    <div style={{ display: "flex", flex: width ? undefined : 1, width, minWidth: 0 }}>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={id}
        style={{ ...fld, flex: 1, background: yellow ? YELLOW : "white", borderRight: "none" }}
      />
      <button type="button" tabIndex={-1} style={comboBtn} title="Lista">
        ▼
      </button>
      <datalist id={id}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
    </div>
  );
}

export function DateHora({
  date,
  time,
  onDate,
  onTime,
  yellow,
}: {
  date: string;
  time: string;
  onDate: (v: string) => void;
  onTime: (v: string) => void;
  yellow?: boolean;
}) {
  const bg = yellow ? YELLOW : "white";
  return (
    <>
      <BbDate value={date} onChange={onDate} aria-label="Data" aria-required={yellow || undefined} />
      <input type="time" value={time} onChange={(e) => onTime(e.target.value)} style={{ ...fld, width: 78, background: bg, marginLeft: 4 }} />
    </>
  );
}

export function Historico({ titulo, count, children }: { titulo: string; count: number; children: ReactNode }) {
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
        <span>{titulo}</span>
        <span>Exibindo {String(count).padStart(4, "0")} registros</span>
      </div>
      <div style={{ background: "white", border: "1px solid #bbb", minHeight: 88, maxHeight: 160, overflow: "auto" }}>{children}</div>
    </div>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div style={{ fontSize: 12, fontWeight: 600, color: "var(--bb-text)", margin: "8px 0 6px" }}>{children}</div>
  );
}

export function BlueBtn({ children, onClick, type = "button" }: { children: ReactNode; onClick?: () => void; type?: "button" | "submit" }) {
  return (
    <button
      type={type}
      onClick={onClick}
      style={{
        background: BLUE,
        color: "white",
        border: "none",
        borderRadius: 3,
        padding: "4px 12px",
        fontSize: 12,
        fontWeight: 600,
        cursor: "pointer",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </button>
  );
}

export function isoDate() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function isoTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function fmt(v?: string | null) {
  if (!v) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const [y, m, d] = v.split("-");
    return `${d}/${m}/${y}`;
  }
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function splitAbertura(v?: string | null) {
  if (!v) return { data: "", hora: "" };
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return { data: fmt(v), hora: "" };
  return {
    data: d.toLocaleDateString("pt-BR"),
    hora: d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
  };
}

const overlay: CSSProperties = {
  position: "absolute",
  inset: 0,
  background: "rgba(40,40,40,0.25)",
  zIndex: 30,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  /* Área útil entre barra superior e inferior (N08). */
  padding: "max(12px, calc(var(--bb-topbar-h, 44px) * 0.25)) 12px max(12px, calc(var(--bb-winbar-h, 34px) + 8px))",
  boxSizing: "border-box",
};

const dialog: CSSProperties = {
  width: "min(1040px, 100%)",
  maxHeight: "min(92vh, calc(100vh - var(--bb-topbar-h, 44px) - var(--bb-winbar-h, 34px) - 24px))",
  background: GRAY,
  border: "1px solid #999",
  boxShadow: "4px 6px 18px rgba(0,0,0,0.25)",
  display: "flex",
  flexDirection: "column",
  minHeight: 0,
};

const titleBar: CSSProperties = {
  display: "flex",
  alignItems: "center",
  padding: "6px 10px",
  background: "linear-gradient(#f7f7f7,#e4e4e4)",
  borderBottom: "1px solid #ccc",
};

const titleBarWs: CSSProperties = {
  display: "flex",
  alignItems: "center",
  padding: "6px 10px",
  background: "var(--bb-header)",
  borderBottom: "1px solid var(--bb-border)",
};

const xBtn: CSSProperties = {
  marginLeft: "auto",
  width: 22,
  height: 22,
  border: "1px solid #bbb",
  background: "white",
  cursor: "pointer",
};

const footer: CSSProperties = {
  display: "flex",
  alignItems: "center",
  padding: "8px 12px",
  borderTop: "1px solid #ccc",
  background: "var(--bb-surface-alt)",
  gap: 10,
};

const footerWs: CSSProperties = {
  ...footer,
  borderTop: "1px solid var(--bb-border)",
  background: "var(--bb-surface-alt)",
};

const dialogWs: CSSProperties = {
  background: "var(--bb-surface)",
  border: "1px solid var(--bb-border)",
  /* Altura estável ao trocar abas Geral/Observação (N08). */
  height: "min(720px, calc(100vh - var(--bb-topbar-h, 44px) - var(--bb-winbar-h, 34px) - 32px))",
  maxHeight: "calc(100vh - var(--bb-topbar-h, 44px) - var(--bb-winbar-h, 34px) - 24px)",
};

export const lab: CSSProperties = { width: 168, textAlign: "right", fontSize: 12, flexShrink: 0 };
/** Espelho inline de `.bb-field` (U-POL-1/2). Preferir `className="bb-field"`. */
export const fld: CSSProperties = {
  height: "var(--bb-ctl-h)",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius-s)",
  fontSize: "var(--bb-fs-base)",
  fontFamily: "var(--bb-font)",
  lineHeight: 1.35,
  padding: "0 var(--bb-pad-x)",
  backgroundColor: "var(--bb-surface)",
  color: "var(--bb-text)",
  boxSizing: "border-box",
};
const comboBtn: CSSProperties = {
  width: "var(--bb-ctl-h)",
  height: "var(--bb-ctl-h)",
  border: "1px solid var(--bb-border-control)",
  backgroundColor: "var(--bb-surface)",
  fontSize: 12,
  cursor: "default",
  flexShrink: 0,
};
export const radio: CSSProperties = { display: "flex", gap: 4, alignItems: "center", fontSize: 12, marginLeft: 10 };
export const table: CSSProperties = { width: "100%", borderCollapse: "collapse", fontSize: 12 };
export const th: CSSProperties = {
  background: "var(--bb-header)",
  color: "var(--bb-text)",
  textAlign: "left",
  padding: "4px 6px",
  fontWeight: 600,
};
export const td: CSSProperties = { padding: "4px 6px", borderBottom: "1px solid #eee" };
export const saveBtn: CSSProperties = {
  height: "var(--bb-ctl-h)",
  padding: "0 12px",
  borderRadius: "var(--bb-radius)",
  border: "1px solid var(--bb-border-control)",
  backgroundColor: "var(--bb-surface)",
  color: "var(--bb-text)",
  fontWeight: 600,
  fontSize: "var(--bb-fs-base)",
  fontFamily: "var(--bb-font)",
  cursor: "pointer",
  boxSizing: "border-box",
};
export const primaryBtn: CSSProperties = {
  ...saveBtn,
  backgroundColor: "var(--bb-primary)",
  borderColor: "var(--bb-primary)",
  color: "#fff",
};
export const cancelBtn: CSSProperties = { ...saveBtn };
export const disabledFld: CSSProperties = {
  ...fld,
  backgroundColor: "var(--bb-surface-sunken)",
  color: "var(--bb-text-disabled)",
};
