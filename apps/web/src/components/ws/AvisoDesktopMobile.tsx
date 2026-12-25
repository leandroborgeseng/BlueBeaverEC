"use client";

import { useRouter } from "next/navigation";
import { liberarRotaDesktop } from "@/lib/destino-mobile";

/** Aviso quando a rota desktop não tem equivalente mobile (N18). */
export function AvisoDesktopMobile({ pathname }: { pathname: string }) {
  const router = useRouter();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-mobile-aviso-title"
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "var(--bb-bg-desktop, #e6eaf0)",
      }}
    >
      <div
        style={{
          maxWidth: 420,
          width: "100%",
          background: "var(--bb-surface, #fff)",
          border: "1px solid var(--bb-border, #d9dee5)",
          borderRadius: 8,
          padding: "24px 20px",
          boxShadow: "0 8px 24px rgba(16,24,40,0.12)",
        }}
      >
        <h1 id="bb-mobile-aviso-title" style={{ fontSize: 18, margin: "0 0 8px" }}>
          Esta tela funciona melhor no computador
        </h1>
        <p style={{ margin: "0 0 16px", fontSize: 14, color: "var(--bb-text-muted, #52606d)" }}>
          Você pode abrir assim mesmo nesta sessão ou ir ao início do app mobile.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button
            type="button"
            className="bb-btn is-primary"
            onClick={() => {
              liberarRotaDesktop(pathname);
              window.location.reload();
            }}
          >
            Abrir assim mesmo
          </button>
          <button type="button" className="bb-btn" onClick={() => router.replace("/mobile")}>
            Ir ao início do app mobile
          </button>
        </div>
      </div>
    </div>
  );
}
