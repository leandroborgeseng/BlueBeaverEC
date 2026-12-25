"use client";

import type { CSSProperties, ReactNode } from "react";
import { labelStatus, tomStatus, type StatusTom } from "@aion/shared";

const TOM_STYLE: Record<StatusTom, { bg: string; color: string }> = {
  neutro: { bg: "var(--bb-neutral-bg)", color: "var(--bb-neutral-text)" },
  andamento: { bg: "var(--bb-info-bg)", color: "var(--bb-info-text)" },
  atencao: { bg: "var(--bb-warning-bg)", color: "var(--bb-warning-text)" },
  critico: { bg: "var(--bb-danger-bg)", color: "var(--bb-danger-text)" },
  concluido: { bg: "var(--bb-success-bg)", color: "var(--bb-success-text)" },
};

export function StatusPill({
  value,
  children,
  tom,
  className,
  style,
}: {
  /** Código interno (enum). Traduzido via dicionário único. */
  value?: string | null;
  /** Texto já traduzido; se omitido, usa `labelStatus(value)`. */
  children?: ReactNode;
  /** Sobrescreve o tom semântico do dicionário. */
  tom?: StatusTom;
  className?: string;
  style?: CSSProperties;
}) {
  const texto = children ?? labelStatus(value);
  const tomFinal = tom ?? tomStatus(value);
  const cores = TOM_STYLE[tomFinal] ?? TOM_STYLE.neutro;
  return (
    <span
      className={`bb-status-pill is-${tomFinal}${className ? ` ${className}` : ""}`}
      data-status={value ?? undefined}
      data-tom={tomFinal}
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "3px 9px",
        borderRadius: 5,
        fontSize: 12,
        fontWeight: 600,
        background: cores.bg,
        color: cores.color,
        letterSpacing: "0.01em",
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {texto}
    </span>
  );
}
