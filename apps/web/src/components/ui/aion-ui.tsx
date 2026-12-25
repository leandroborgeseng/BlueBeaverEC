"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BbEmptyState } from "@/components/ws/BbEmptyState";
import { BbPageHeader } from "@/components/ws/BbPageHeader";
import { StatusPill } from "@/components/ws/StatusPill";

export { BbEmptyState } from "@/components/ws/BbEmptyState";

/** Cabeçalho único (N13) — delega a BbPageHeader. */
export function PageHeader({
  title,
  subtitle,
  actions,
  onRefresh,
  secondary,
  primary,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  onRefresh?: () => void;
  secondary?: ReactNode;
  primary?: ReactNode;
}) {
  return (
    <BbPageHeader
      title={title}
      subtitle={subtitle}
      actions={actions}
      onRefresh={onRefresh}
      secondary={secondary}
      primary={primary}
    />
  );
}

export function Surface({
  children,
  style,
  padded = true,
}: {
  children: ReactNode;
  style?: CSSProperties;
  padded?: boolean;
}) {
  return (
    <div
      style={{
        background: "white",
        border: "1px solid oklch(0.91 0.006 255)",
        borderRadius: 10,
        boxShadow: "0 1px 2px rgba(16,24,40,0.04)",
        padding: padded ? "16px 18px" : 0,
        overflow: "hidden",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Surface style={{ padding: 20 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <strong style={{ fontSize: 14, fontWeight: 600, color: "var(--bb-text)" }}>{title}</strong>
        {action}
      </div>
      {children}
    </Surface>
  );
}

const TONE_RING: Record<string, string> = {
  neutral: "oklch(0.82 0.02 250)",
  danger: "oklch(0.58 0.19 25)",
  success: "oklch(0.55 0.14 150)",
  warning: "oklch(0.65 0.15 85)",
  info: "oklch(0.55 0.16 255)",
};

export function KpiCard({
  label,
  value,
  hint,
  tone = "neutral",
  ringPct,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "neutral" | "danger" | "success" | "warning" | "info";
  /** Só exibe anel quando for métrica real 0–100 (sem default decorativo). */
  ringPct?: number;
}) {
  const ringColor = TONE_RING[tone] ?? TONE_RING.neutral;
  const showRing = typeof ringPct === "number" && Number.isFinite(ringPct);
  const pct = showRing ? Math.max(0, Math.min(100, ringPct)) : 0;
  return (
    <Surface
      style={{
        padding: "18px 20px",
        display: "flex",
        gap: 16,
        alignItems: "center",
      }}
    >
      {showRing && (
        <div
          style={{
            width: 52,
            height: 52,
            borderRadius: "50%",
            flexShrink: 0,
            background: `conic-gradient(${ringColor} ${pct * 3.6}deg, oklch(0.94 0.003 255) 0deg)`,
            display: "grid",
            placeItems: "center",
          }}
          aria-hidden
        >
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              background: "white",
              fontSize: 12,
              fontWeight: 700,
              display: "grid",
              placeItems: "center",
              color: ringColor,
            }}
          >
            {Math.round(pct)}%
          </div>
        </div>
      )}
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: "oklch(0.5 0.02 250)", marginBottom: 2 }}>{label}</div>
        <div
          style={{
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "-0.02em",
            lineHeight: 1.1,
            color: "oklch(0.2 0.02 250)",
          }}
        >
          {value}
        </div>
        {hint != null && (
          <div
            style={{
              marginTop: 4,
              fontSize: 12,
              fontWeight: 600,
              color:
                tone === "danger"
                  ? "oklch(0.5 0.17 25)"
                  : tone === "success"
                    ? "oklch(0.45 0.13 150)"
                    : "oklch(0.5 0.02 250)",
            }}
          >
            {hint}
          </div>
        )}
      </div>
    </Surface>
  );
}

/**
 * Badge de status (N11): usa StatusPill + dicionário único.
 * Prefira `tone` com o código enum; o texto visível sai do dicionário (ou de `children`).
 */
export function Badge({ children, tone }: { children: ReactNode; tone?: string }) {
  if (tone) {
    return <StatusPill value={tone}>{children}</StatusPill>;
  }
  if (typeof children === "string") {
    return <StatusPill value={children} />;
  }
  return <StatusPill>{children}</StatusPill>;
}

export function PriorityBar({ prioridade }: { prioridade: string }) {
  const p = prioridade.toUpperCase();
  const color =
    p === "ALTA" || p === "URGENTE"
      ? "oklch(0.55 0.18 25)"
      : p === "MEDIA"
        ? "oklch(0.75 0.14 85)"
        : "oklch(0.75 0.01 250)";
  return (
    <span
      style={{
        display: "inline-block",
        width: 4,
        height: 28,
        borderRadius: 2,
        background: color,
        marginRight: 8,
        verticalAlign: "middle",
      }}
    />
  );
}

export function Btn({
  children,
  variant = "primary",
  href,
  onClick,
  type = "button",
  disabled,
  style,
  size = "md",
  title,
  id,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  style?: CSSProperties;
  size?: "md" | "sm";
  title?: string;
  id?: string;
}) {
  const base: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: "var(--bb-ctl-h)",
    boxSizing: "border-box",
    borderRadius: "var(--bb-radius)",
    padding: size === "sm" ? "0 8px" : "0 12px",
    fontSize: "var(--bb-fs-base)",
    fontFamily: "var(--bb-font)",
    fontWeight: 600,
    lineHeight: 1,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.6 : 1,
    textDecoration: "none",
    border: "1px solid transparent",
    width: "fit-content",
    minWidth: "var(--bb-btn-min-w)",
    justifySelf: "start",
    alignSelf: "start",
    ...style,
  };
  const variants: Record<string, CSSProperties> = {
    primary: { background: "var(--aion-primary)", color: "white", borderColor: "var(--aion-primary)" },
    secondary: {
      background: "white",
      color: "var(--aion-primary)",
      borderColor: "var(--aion-primary)",
    },
    ghost: {
      background: "var(--bb-surface)",
      color: "var(--bb-text)",
      borderColor: "var(--bb-border-control)",
    },
    danger: { background: "oklch(0.45 0.15 25)", color: "white", borderColor: "oklch(0.45 0.15 25)" },
  };
  const s = { ...base, ...variants[variant] };
  const cls =
    variant === "primary"
      ? "bb-btn is-primary"
      : variant === "danger"
        ? "bb-btn is-danger"
        : variant === "ghost"
          ? "bb-btn is-ghost"
          : "bb-btn";
  if (href) {
    return (
      <Link href={href} id={id} className={cls} style={s}>
        {children}
      </Link>
    );
  }
  return (
    <button id={id} type={type} className={cls} onClick={onClick} disabled={disabled} title={title} style={s}>
      {children}
    </button>
  );
}

export const fieldStyle: CSSProperties = {
  width: "100%",
  height: "var(--bb-ctl-h)",
  boxSizing: "border-box",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius-s)",
  padding: "0 var(--bb-pad-x)",
  fontSize: "var(--bb-fs-base)",
  fontFamily: "var(--bb-font)",
  lineHeight: 1.35,
  backgroundColor: "var(--bb-surface)",
  color: "var(--bb-text)",
};

/** Campos de formulário de página — mesmo padrão de `.bb-field`. */
export const formFieldStyle: CSSProperties = { ...fieldStyle };

export function FieldLabel({
  htmlFor,
  children,
  required,
}: {
  htmlFor?: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label htmlFor={htmlFor} className={required ? "bb-label bb-req-label" : "bb-label"}>
      {children}
    </label>
  );
}

export function EstadoVazio({ texto, acao }: { texto: string; acao?: ReactNode }) {
  return <BbEmptyState title={texto} action={acao} />;
}

export function FilterBar({ children }: { children: ReactNode }) {
  return (
    <Surface
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
        gap: 12,
        marginBottom: 16,
        alignItems: "end",
        padding: "16px 18px",
      }}
    >
      {children}
    </Surface>
  );
}

export function DataTable({ children }: { children: ReactNode }) {
  return (
    <Surface padded={false}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>{children}</table>
    </Surface>
  );
}

export const th: CSSProperties = {
  padding: "4px 8px",
  fontSize: 12,
  fontWeight: 600,
  color: "var(--bb-text)",
  letterSpacing: 0,
  textTransform: "none",
  background: "var(--bb-header)",
  borderBottom: "1px solid var(--bb-border)",
  textAlign: "left",
};

export const td: CSSProperties = {
  padding: "0 8px",
  height: "var(--bb-row-h)",
  borderBottom: "1px solid var(--bb-border)",
  verticalAlign: "middle",
};

export function Empty({ text = "Nenhum registro encontrado." }: { text?: string }) {
  return (
    <div style={{ padding: "28px 12px", textAlign: "center", color: "oklch(0.55 0.02 250)", fontSize: 13 }}>
      {text}
    </div>
  );
}

export function Loading({ text = "Carregando…" }: { text?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        padding: "36px 12px",
        textAlign: "center",
        color: "oklch(0.5 0.02 250)",
        fontSize: 13,
        fontWeight: 600,
      }}
    >
      {text}
    </div>
  );
}

export function Err({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <div
      id={id}
      role="alert"
      style={{
        marginBottom: 12,
        padding: "10px 12px",
        borderRadius: 8,
        background: "oklch(0.96 0.03 25)",
        color: "oklch(0.45 0.15 25)",
        fontSize: 13,
        fontWeight: 600,
      }}
    >
      {children}
    </div>
  );
}

export function ResultCount({ n }: { n: number }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 600, color: "oklch(0.5 0.02 250)", margin: "0 0 10px" }}>
      {n} resultado(s)
    </div>
  );
}
