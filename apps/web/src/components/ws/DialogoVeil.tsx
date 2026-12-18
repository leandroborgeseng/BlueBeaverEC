"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Diálogo fora do contêiner rolável da janela. position:fixed dentro de .bb-win (overflow:hidden) continua cortado. */
export function DialogoVeil({ labelledBy, children }: { labelledBy: string; children: ReactNode }) {
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const veil = (
    <div className="bb-dialog-veil is-fixed" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      {children}
    </div>
  );
  if (!montado || typeof document === "undefined") return null;
  return createPortal(veil, document.body);
}
