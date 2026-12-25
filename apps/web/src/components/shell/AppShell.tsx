"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PERMISSAO_NIVEL, temPermissao, type NivelPermissao } from "@aion/shared";
import { api, getToken } from "@/lib/api";
import {
  SessionProvider,
  destinoDesktop,
  preferMobileShell,
  perfilVaiParaMobile,
  type SessionMe,
} from "@/lib/session";
import { resolverDestinoMobile, rotaDesktopLiberada } from "@/lib/destino-mobile";
import { Loading } from "@/components/ui/aion-ui";
import { AvisoDesktopMobile } from "@/components/ws/AvisoDesktopMobile";
import { SideRail } from "./SideRail";
import { TopBar } from "./TopBar";
import { FloatingWindowLayer } from "./FloatingWindow";
import { ImpersonationBanner } from "./ImpersonationBanner";
import { KeepAlive } from "@/components/ws/KeepAlive";
import { TabBar } from "@/components/ws/TabBar";
import { WindowBar } from "@/components/ws/WindowBar";
import { moduleForPath, tabKey, titleForPath } from "@/components/ws/route-meta";
import { useWorkspaceStore } from "@/store/windows";
import { WorkspaceRuntime } from "@/components/ws/WorkspaceRuntime";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [me, setMe] = useState<SessionMe | null>(null);
  const [avisoDesktop, setAvisoDesktop] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    api<SessionMe>("/session/me")
      .then(setMe)
      .catch(() => router.replace("/login"));
  }, [router]);

  useEffect(() => {
    const saved = window.localStorage.getItem("bbec.ws.densidade");
    if (saved === "confortavel") document.body.classList.add("densidade-confortavel");
    window.dispatchEvent(new Event("bb-densidade"));
  }, []);

  useEffect(() => {
    if (!me) return;
    if (pathname.startsWith("/mobile")) {
      setAvisoDesktop(false);
      return;
    }
    if (!(perfilVaiParaMobile(me.perfil) && preferMobileShell())) {
      setAvisoDesktop(false);
      return;
    }
    if (rotaDesktopLiberada(pathname)) {
      setAvisoDesktop(false);
      return;
    }
    const search = window.location.search;
    const dest = resolverDestinoMobile(pathname, search);
    if (dest.tipo === "mobile") {
      setAvisoDesktop(false);
      router.replace(dest.href);
      return;
    }
    setAvisoDesktop(true);
  }, [me, pathname, router]);

  useEffect(() => {
    if (!me) return;
    const mapa = me.permissoesModulos;
    const home = destinoDesktop(me.perfil);
    const L = PERMISSAO_NIVEL.LEITURA;
    const A = PERMISSAO_NIVEL.EDICAO_APROVACAO;
    const deny = (modulo: Parameters<typeof temPermissao>[1], minimo: NivelPermissao = L) =>
      !temPermissao(mapa, modulo, minimo);

    if (pathname.startsWith("/gestao/cronograma-manutencao")) {
      if (deny("os") && deny("estrategico")) router.replace(home);
      return;
    }
    if (pathname.startsWith("/gestao/planos-manutencao")) {
      if (deny("os")) router.replace(home);
      return;
    }
    if (pathname.startsWith("/config/feriados")) {
      if (deny("os")) router.replace(home);
      return;
    }
    if (pathname.startsWith("/cadastros") && deny("equipamentos", A)) {
      router.replace(home);
      return;
    }

    const guards: Array<[string, Parameters<typeof temPermissao>[1]]> = [
      ["/os", "os"],
      ["/config", "config"],
      ["/equipamentos", "equipamentos"],
      ["/laudos", "laudos"],
      ["/procedimentos-laudo", "laudos"],
      ["/instrumentos", "laudos"],
      ["/certificados", "laudos"],
      ["/biblioteca-pops", "laudos"],
      ["/estoque", "estoque"],
      ["/financeiro", "financeiro"],
      ["/contratos", "contratos"],
      ["/pessoas", "pessoas"],
      ["/auditorias", "auditorias"],
      ["/qualidade", "auditorias"],
      ["/gestao", "estrategico"],
      ["/dashboard", "dashboard"],
      ["/portal", "portal"],
    ];
    for (const [prefix, modulo] of guards) {
      if (pathname.startsWith(prefix) && deny(modulo)) {
        router.replace(home);
        return;
      }
    }
  }, [me, pathname, router]);

  if (!me) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <Loading text="Carregando sessão…" />
      </div>
    );
  }

  if (avisoDesktop) {
    return (
      <SessionProvider value={me}>
        <AvisoDesktopMobile pathname={pathname} />
      </SessionProvider>
    );
  }

  return (
    <SessionProvider value={me}>
      <div className="bb-shell">
        <WorkspaceRuntime />
        <div className="bb-banner">
          <ImpersonationBanner />
        </div>
        <TopBar
          nome={me.nome}
          estabelecimentoId={me.estabelecimentoId}
          estabelecimentoNome={me.estabelecimentoNome}
          perfil={me.perfil}
          estabelecimentos={me.estabelecimentos}
        />
        <SideRail />
        <main className="bb-main">
          <Suspense fallback={null}>
            <TabBar />
          </Suspense>
          <WorkspaceArea>{children}</WorkspaceArea>
        </main>
        <WindowBar />
      </div>
    </SessionProvider>
  );
}

function WorkspaceArea({ children }: { children: React.ReactNode }) {
  const setArea = useWorkspaceStore((s) => s.setArea);
  const pending = useWorkspaceStore((s) => s.pending);
  const confirmPending = useWorkspaceStore((s) => s.confirmPending);
  const cancelPending = useWorkspaceStore((s) => s.cancelPending);

  useEffect(() => {
    const el = document.querySelector(".bb-workspace");
    if (!el) return;
    const apply = () => {
      const rect = el.getBoundingClientRect();
      setArea({ width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) });
    };
    apply();
    const obs = new ResizeObserver(apply);
    obs.observe(el);
    return () => obs.disconnect();
  }, [setArea]);

  return (
    <div className="bb-workspace" data-bb-region="conteudo" tabIndex={-1}>
      <Suspense fallback={null}>
        <RouteSync />
        <AliveHost>{children}</AliveHost>
      </Suspense>
      <FloatingWindowLayer />
      {pending && (
        <div className="bb-dialog-veil" role="dialog" aria-modal="true" aria-labelledby="bb-limit-title">
          <div className="bb-dialog">
            <h2 id="bb-limit-title">Você tem 20 janelas abertas.</h2>
            <p>
              {pending.closableTitle
                ? `Fechar ‘${pending.closableTitle}’ e abrir ‘${pending.input.title}’?`
                : "Não há janela sem alterações para fechar. Feche uma janela manualmente."}
            </p>
            <div className="bb-dialog-actions">
              <button type="button" className="bb-btn" onClick={() => cancelPending()}>
                Cancelar
              </button>
              {pending.closableId && (
                <button type="button" className="bb-btn is-primary" onClick={() => confirmPending()}>
                  Fechar e abrir
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RouteSync() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const openTab = useWorkspaceStore((s) => s.openTab);
  useEffect(() => {
    const key = tabKey(pathname, search);
    openTab({
      key,
      title: titleForPath(pathname, search),
      href: key,
      module: moduleForPath(pathname, search),
    });
  }, [pathname, search, openTab]);
  return null;
}

function AliveHost({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  return <KeepAlive tabKey={tabKey(pathname, search)}>{children}</KeepAlive>;
}
