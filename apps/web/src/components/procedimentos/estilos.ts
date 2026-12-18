import type { CSSProperties } from "react";

/** Tokens T-AA: --aion-border-control (≥ 3:1), --aion-primary (texto branco 4,67:1), --aion-focus-ring. */
export const BORDA_FORTE = "var(--aion-border-control)";
export const TEXTO = "var(--aion-text, oklch(0.25 0.02 250))";
export const TEXTO_SUAVE = "oklch(0.42 0.02 250)";
export const FOCO = "var(--aion-focus-ring)";

export const alvo44: CSSProperties = { minWidth: 44, minHeight: 44 };

export const campo: CSSProperties = {
  width: "100%",
  height: "var(--bb-ctl-h)",
  boxSizing: "border-box",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius-s)",
  padding: "0 var(--bb-pad-x)",
  fontSize: "var(--bb-fs-base)",
  fontFamily: "var(--bb-font)",
  color: "var(--bb-text)",
  backgroundColor: "var(--bb-surface)",
};

export const botao = (tipo: "primario" | "secundario" | "perigo" = "secundario", desabilitado = false): CSSProperties => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  height: "var(--bb-ctl-h)",
  boxSizing: "border-box",
  padding: "0 12px",
  borderRadius: "var(--bb-radius)",
  fontSize: "var(--bb-fs-base)",
  fontWeight: 600,
  cursor: desabilitado ? "not-allowed" : "pointer",
  opacity: desabilitado ? 0.65 : 1,
  backgroundColor: tipo === "primario" ? "var(--bb-primary)" : tipo === "perigo" ? "var(--bb-danger)" : "var(--bb-surface)",
  color: tipo === "secundario" ? "var(--bb-text)" : "white",
  border: `1px solid ${tipo === "secundario" ? "var(--bb-border-control)" : "transparent"}`,
});

export const rotulo: CSSProperties = { display: "block", fontSize: 13, fontWeight: 600, color: TEXTO, marginBottom: 4 };
export const ajuda: CSSProperties = { fontSize: 12, color: TEXTO_SUAVE, marginTop: 4 };
export const grade: CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 12 };
