"use client";

import type { CSSProperties, MouseEvent, ReactNode } from "react";
import Link from "next/link";

/**
 * Links padronizados de TAG e número de OS (N34):
 * sempre texto link, nunca caixa/botão.
 */
const linkStyle: CSSProperties = {
  color: "var(--bb-link, oklch(0.45 0.12 255))",
  textDecoration: "underline",
  textUnderlineOffset: 2,
  fontWeight: 600,
  background: "none",
  border: "none",
  padding: 0,
  cursor: "pointer",
  font: "inherit",
  whiteSpace: "nowrap",
};

export function BbTagLink({
  tag,
  href,
  onClick,
  children,
  title,
}: {
  tag: string;
  href?: string;
  onClick?: (e: MouseEvent) => void;
  children?: ReactNode;
  title?: string;
}) {
  const label = children ?? tag;
  const tip = title ?? `Abrir equipamento ${tag}`;
  if (onClick) {
    return (
      <button type="button" className="bb-entity-link" style={linkStyle} title={tip} aria-label={tip} onClick={onClick}>
        {label}
      </button>
    );
  }
  return (
    <Link
      href={href ?? `/equipamentos/${encodeURIComponent(tag)}`}
      className="bb-entity-link"
      style={linkStyle}
      title={tip}
      aria-label={tip}
    >
      {label}
    </Link>
  );
}

export function BbOsLink({
  codigo,
  href,
  onClick,
  children,
  title,
}: {
  codigo: string | number;
  href?: string;
  onClick?: (e: MouseEvent) => void;
  children?: ReactNode;
  title?: string;
}) {
  const texto = String(codigo);
  const label = children ?? texto;
  const tip = title ?? `Abrir OS ${texto}`;
  if (onClick) {
    return (
      <button type="button" className="bb-entity-link" style={linkStyle} title={tip} aria-label={tip} onClick={onClick}>
        {label}
      </button>
    );
  }
  return (
    <Link
      href={href ?? `/os?q=${encodeURIComponent(texto)}`}
      className="bb-entity-link"
      style={linkStyle}
      title={tip}
      aria-label={tip}
    >
      {label}
    </Link>
  );
}
