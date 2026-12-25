"use client";

import type { ReactNode } from "react";
import { chipsFrom } from "@/store/workspace-logic.mjs";
import { EstadoVazio } from "@/components/ui/aion-ui";

import { BbPageHeader } from "@/components/ws/BbPageHeader";

/** Moldura de tela de menu: cabeçalho único (N13) e conteúdo. */
export function TelaWs({
  titulo,
  onAtualizar,
  acoes,
  primary,
  children,
}: {
  titulo: string;
  onAtualizar?: () => void;
  /** Ações secundárias (legado: tudo à direita do título). */
  acoes?: ReactNode;
  /** Única ação principal de criação. */
  primary?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bb-screen">
      <BbPageHeader
        title={titulo}
        onRefresh={onAtualizar}
        secondary={acoes}
        primary={primary}
      />
      {children}
    </div>
  );
}

export function TBtn({
  children,
  onClick,
  disabled,
  title,
  tone,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  tone?: "novo" | "alterar" | "excluir";
}) {
  const extra = tone === "novo" ? "is-novo" : tone === "alterar" ? "is-alterar" : tone === "excluir" ? "is-excluir" : "";
  return (
    <button type="button" className={`bb-tbtn ${extra}`.trim()} onClick={onClick} disabled={disabled} title={title} aria-disabled={disabled || undefined}>
      {children}
    </button>
  );
}

export function ChipsBar({
  filtros,
  onClear,
  onRemove,
}: {
  filtros: Record<string, string | false | null | undefined>;
  onClear: () => void;
  onRemove?: (key: string) => void;
}) {
  const chips = chipsFrom(filtros);
  if (!chips.length) return null;
  return (
    <div className="bb-chips" role="group" aria-label="Filtros aplicados">
      {chips.map((chip) => (
        <span key={chip.key} className="bb-chip">
          {chip.key}: {chip.value}
          {onRemove ? (
            <button type="button" aria-label={`Remover filtro ${chip.key}`} onClick={() => onRemove(chip.key)}>
              ×
            </button>
          ) : null}
        </span>
      ))}
      <button type="button" className="bb-btn" onClick={onClear}>
        Limpar todos
      </button>
    </div>
  );
}

export function GradeSkeleton({ linhas = 8 }: { linhas?: number }) {
  return (
    <div aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="bb-skel" style={{ margin: "6px 0" }} />
      ))}
    </div>
  );
}

export function ErroCarga({ texto, onRetry }: { texto: string; onRetry: () => void }) {
  return (
    <div role="alert">
      <span>{texto}</span>{" "}
      <button type="button" className="bb-btn" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  );
}

export type EstadoCarga = "loading" | "error" | "empty" | "ready";

/** Contadores só mostram número depois que a API respondeu; antes disso (ou em erro) é "—", nunca 0. */
export function contagemOuTraco(estado: EstadoCarga | "ok", n: number): number | "—" {
  return estado === "ready" || estado === "ok" || estado === "empty" ? n : "—";
}

export function estadoDe(carregando: boolean, erro: unknown, vazio: boolean): EstadoCarga {
  if (erro) return "error";
  if (carregando) return "loading";
  return vazio ? "empty" : "ready";
}

/**
 * "Nenhum registro" só aparece quando a API respondeu com sucesso e sem itens.
 * Em erro nunca mostra vazio/zero: mostra alerta com "Tentar de novo".
 */
export function EstadoDados({
  estado,
  erro,
  onRetry,
  textoVazio = "Nenhum registro encontrado.",
  textoErro = "Não foi possível carregar os dados.",
  linhas,
  acaoVazio,
  children,
}: {
  estado: EstadoCarga;
  erro?: string | null;
  onRetry: () => void;
  textoVazio?: string;
  textoErro?: string;
  linhas?: number;
  acaoVazio?: ReactNode;
  children?: ReactNode;
}) {
  if (estado === "loading") return <GradeSkeleton linhas={linhas} />;
  if (estado === "error") {
    const detalhe = erro && erro !== textoErro ? ` (${erro})` : "";
    return <ErroCarga texto={`${textoErro}${detalhe}`} onRetry={onRetry} />;
  }
  if (estado === "empty") return <EstadoVazio texto={textoVazio} acao={acaoVazio} />;
  return <>{children}</>;
}
