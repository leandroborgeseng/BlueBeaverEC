"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, type ReactNode } from "react";
import { useCampoCache } from "@/lib/mobile-cache";
import { useOfflineQueue } from "@/lib/offline-queue";
import { useMobilePersona } from "@/lib/session";
import { IconBox, IconCloud, IconGear, IconHome, IconList, IconPlus, IconQr } from "./icons";
import { ImpersonationBanner } from "@/components/shell/ImpersonationBanner";
import { M } from "./ui";

type NavItem = {
  href: string;
  label: string;
  icon: (p: { color: string; stroke: number }) => ReactNode;
  match?: (path: string) => boolean;
};

export function MobileFrame({
  title,
  children,
  online,
  pending,
  onSync,
  badgeOs,
}: {
  title: string;
  children: ReactNode;
  online: boolean;
  pending: number;
  onSync?: () => void | Promise<void>;
  badgeOs?: number;
}) {
  const pathname = usePathname();
  const { lastSyncMsg, clearSyncMsg, hydrate } = useOfflineQueue();
  const { lastPullMsg, clearPullMsg, hydrate: hydrateCache, offlineMode } = useCampoCache();
  const { canInventario, isEnfermeiro, isTecnico } = useMobilePersona();
  const efetivoOnline = online && !offlineMode;

  useEffect(() => {
    void hydrate();
    void hydrateCache();
  }, [hydrate, hydrateCache]);

  useEffect(() => {
    if (!lastSyncMsg && !lastPullMsg) return;
    const t = setTimeout(() => {
      clearSyncMsg();
      clearPullMsg();
    }, 4000);
    return () => clearTimeout(t);
  }, [lastSyncMsg, lastPullMsg, clearSyncMsg, clearPullMsg]);

  const nav = useMemo(() => {
    const items: NavItem[] = [{ href: "/mobile", label: "Início", icon: (p) => <IconHome {...p} /> }];
    if (isTecnico) {
      items.push({
        href: "/mobile/os",
        label: "OS",
        icon: (p) => <IconList {...p} />,
        match: (p) => p === "/mobile/os" || p.startsWith("/mobile/os/"),
      });
      if (canInventario) {
        items.push({
          href: "/mobile/inventario",
          label: "Inventário",
          icon: (p) => <IconBox {...p} />,
          match: (p) => p.startsWith("/mobile/inventario") || p.startsWith("/mobile/equipamento"),
        });
      }
      items.push({ href: "/mobile/qr", label: "QR", icon: (p) => <IconQr {...p} /> });
      items.push({
        href: "/mobile/sync",
        label: "Sync",
        icon: (p) => <IconCloud {...p} />,
      });
    }
    if (isEnfermeiro) {
      items.push({
        href: "/mobile/abrir",
        label: "Abrir",
        icon: (p) => <IconPlus {...p} />,
        match: (p) => p === "/mobile/abrir" || p.startsWith("/mobile/solicitar") || p.startsWith("/mobile/qr"),
      });
      items.push({
        href: "/mobile/pedidos",
        label: "Chamados",
        icon: (p) => <IconList {...p} />,
      });
      items.push({
        href: "/mobile/inventario-setor",
        label: "Inventário",
        icon: (p) => <IconBox {...p} />,
        match: (p) => p.startsWith("/mobile/inventario") || p.startsWith("/mobile/equipamento"),
      });
      items.push({
        href: "/mobile/sync",
        label: "Sync",
        icon: (p) => <IconCloud {...p} />,
      });
    }
    return items;
  }, [canInventario, isEnfermeiro, isTecnico]);

  const flash = lastPullMsg || lastSyncMsg;

  return (
    <div
      style={{
        minHeight: "100vh",
        maxWidth: 480,
        margin: "0 auto",
        background: "var(--aion-bg-mobile)",
        fontFamily: "var(--aion-font-mobile)",
        padding: "max(12px, env(safe-area-inset-top)) 14px calc(118px + env(safe-area-inset-bottom))",
        boxSizing: "border-box",
        color: "oklch(0.22 0.02 250)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 800, minWidth: 0 }}>{title}</div>
        <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
          <Link
            href="/mobile/sync"
            aria-label="Sincronização"
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              display: "grid",
              placeItems: "center",
              position: "relative",
              color: "oklch(0.4 0.08 255)",
            }}
          >
            <IconCloud size={20} color="oklch(0.4 0.08 255)" />
            {pending > 0 && (
              <span
                style={{
                  position: "absolute",
                  top: 6,
                  right: 6,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  background: "oklch(0.55 0.18 25)",
                }}
              />
            )}
          </Link>
          <Link
            href="/mobile/config"
            aria-label="Configurações"
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              display: "grid",
              placeItems: "center",
              color: "oklch(0.4 0.08 255)",
            }}
          >
            <IconGear size={20} color="oklch(0.4 0.08 255)" />
          </Link>
        </div>
      </div>

      {!efetivoOnline && (
        <button
          type="button"
          onClick={() => onSync && void onSync()}
          style={{
            width: "100%",
            border: "none",
            flexShrink: 0,
            background: "oklch(0.55 0.16 38)",
            color: "white",
            padding: "8px 14px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 11.5,
            fontWeight: 600,
            borderRadius: 10,
            marginBottom: 10,
            cursor: onSync ? "pointer" : "default",
            fontFamily: "inherit",
          }}
        >
          <div
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              background: "white",
              flexShrink: 0,
            }}
          />
          {offlineMode ? "Modo offline" : "Sem conexão"} · {pending > 0 ? `${pending} na fila` : "fila vazia"}
        </button>
      )}
      {efetivoOnline && pending > 0 && (
        <div
          style={{
            background: "oklch(0.93 0.09 150)",
            color: "oklch(0.4 0.13 150)",
            padding: "7px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 7,
            fontSize: 11.5,
            fontWeight: 600,
            borderRadius: 10,
            marginBottom: 10,
          }}
        >
          <span>{pending} item(ns) prontos para sincronizar</span>
          {onSync && (
            <button
              type="button"
              onClick={() => void onSync()}
              style={{
                border: "none",
                background: M.primary,
                color: "white",
                borderRadius: 7,
                padding: "5px 10px",
                fontSize: 11,
                fontWeight: 700,
              }}
            >
              Enviar
            </button>
          )}
        </div>
      )}

      {flash && (
        <div
          style={{
            marginBottom: 12,
            padding: "10px 12px",
            borderRadius: 10,
            background: "oklch(0.93 0.05 145)",
            color: "oklch(0.35 0.1 145)",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {flash}
        </div>
      )}

      <span className="sr-only">{title}</span>
      <ImpersonationBanner />
      {children}

      <nav
        style={{
          position: "fixed",
          left: "50%",
          transform: "translateX(-50%)",
          bottom: "max(10px, env(safe-area-inset-bottom))",
          width: "min(448px, calc(100% - 24px))",
          background: "white",
          border: `1px solid ${M.border}`,
          borderRadius: 18,
          display: "grid",
          gridTemplateColumns: `repeat(${Math.max(nav.length, 1)}, 1fr)`,
          padding: 6,
          zIndex: 30,
        }}
      >
        {nav.map((item) => {
          const active = item.match
            ? item.match(pathname)
            : item.href === "/mobile"
              ? pathname === "/mobile"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const color = active ? M.primary : "oklch(0.55 0.02 250)";
          const showBadge = item.href === "/mobile/os" && (badgeOs ?? 0) > 0;
          const showPending = item.href === "/mobile/sync" && pending > 0;
          return (
            <Link
              key={item.href}
              href={item.href}
              style={{
                textAlign: "center",
                fontSize: 10.5,
                fontWeight: 700,
                padding: "7px 2px 6px",
                borderRadius: 12,
                color,
                background: active ? "oklch(0.96 0.03 55)" : "transparent",
                textDecoration: "none",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 3,
                position: "relative",
              }}
            >
              <span style={{ position: "relative", display: "inline-flex" }}>
                {item.icon({ color, stroke: active ? 2.3 : 1.8 })}
                {(showBadge || showPending) && (
                  <span
                    style={{
                      position: "absolute",
                      top: -4,
                      right: -8,
                      minWidth: 14,
                      height: 14,
                      borderRadius: 7,
                      background: "oklch(0.55 0.18 25)",
                      color: "white",
                      fontSize: 9,
                      fontWeight: 800,
                      display: "grid",
                      placeItems: "center",
                      padding: "0 3px",
                    }}
                  >
                    {showPending ? (pending > 9 ? "9+" : pending) : badgeOs! > 9 ? "9+" : badgeOs}
                  </span>
                )}
              </span>
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
