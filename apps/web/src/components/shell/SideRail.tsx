"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import type { ModuloPermissao, NivelPermissao } from "@aion/shared";
import { PERMISSAO_NIVEL, temPermissao } from "@aion/shared";
import { irParaMobile, useSession } from "@/lib/session";
import { useWorkspaceStore } from "@/store/windows";
import { ICONS, Icon, type IconKey } from "./icons";

type FlyItem = {
  label: string;
  href: string;
  icon: IconKey;
  group?: boolean;
  modulo?: ModuloPermissao;
  minNivel?: NivelPermissao;
  /** Pathnames adicionais que marcam o item como ativo. */
  match?: string[];
};

type RailItem = {
  key: string;
  label: string;
  icon: IconKey;
  href?: string;
  modulo?: ModuloPermissao;
  minNivel?: NivelPermissao;
  items?: FlyItem[];
};

/**
 * IA UX-1 — um dono por destino.
 * Operação · Gestão · Estratégia · Admin · personas Portal vs Campo.
 */
const RAIL: RailItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "dashboard", href: "/dashboard", modulo: "dashboard" },
  {
    key: "equip",
    label: "Equipamentos",
    icon: "equip",
    modulo: "equipamentos",
    items: [
      { label: "Equipamentos", href: "/equipamentos", icon: "equip", modulo: "equipamentos" },
      {
        label: "Plano de Descrições",
        href: "/cadastros?tab=planos",
        icon: "clipboard",
        modulo: "equipamentos",
      },
      { label: "Fabricantes", href: "/cadastros?tab=fabricantes", icon: "factory", modulo: "equipamentos" },
      { label: "Modelos", href: "/cadastros?tab=modelos", icon: "layers", modulo: "equipamentos" },
      {
        label: "Novos Modelos e Fabricantes",
        href: "/equipamentos/novos-modelos",
        icon: "plus",
        modulo: "equipamentos",
        minNivel: PERMISSAO_NIVEL.EDICAO,
      },
      {
        label: "Custo de Substituição",
        href: "/equipamentos/custo-substituicao",
        icon: "dollar",
        modulo: "financeiro",
      },
      {
        label: "Rastreabilidade dos Padrões",
        href: "/instrumentos",
        icon: "target",
        modulo: "laudos",
      },
      {
        label: "Padrões Preferenciais",
        href: "/equipamentos/padroes-preferenciais",
        icon: "star",
        modulo: "laudos",
      },
      {
        label: "Equipamentos Sem Data de Instalação",
        href: "/equipamentos/sem-instalacao",
        icon: "calendar",
        modulo: "equipamentos",
      },
      {
        label: "Relatórios",
        href: "/equipamentos/relatorios",
        icon: "clipboard",
        modulo: "equipamentos",
        group: true,
      },
      {
        label: "Transporte",
        href: "/equipamentos/transporte",
        icon: "truck",
        modulo: "equipamentos",
      },
      {
        label: "Obsolescência",
        href: "/equipamentos/obsolescencia",
        icon: "archive",
        modulo: "equipamentos",
      },
      {
        label: "Ficha Vida",
        href: "/equipamentos/ficha-vida",
        icon: "history",
        modulo: "equipamentos",
        minNivel: PERMISSAO_NIVEL.EDICAO_APROVACAO,
      },
      { label: "Laudos", href: "/laudos", icon: "clipboard", modulo: "laudos" },
      {
        label: "Certificados Aguardando Análise",
        href: "/laudos/analise",
        icon: "clipboard",
        modulo: "laudos",
        minNivel: PERMISSAO_NIVEL.EDICAO_APROVACAO,
      },
      { label: "Novo Laudo", href: "/laudos/novo", icon: "plus", modulo: "laudos" },
      { label: "Procedimentos de Manutenção", href: "/procedimentos-laudo", icon: "layers", modulo: "laudos" },
      {
        label: "Cadastros Básicos",
        href: "/cadastros?tab=setores",
        icon: "folder",
        group: true,
        modulo: "equipamentos",
        minNivel: PERMISSAO_NIVEL.EDICAO_APROVACAO,
      },
    ],
  },
  {
    key: "os",
    label: "Ordens de\nServiço",
    icon: "os",
    modulo: "os",
    items: [
      { label: "Ordens de Serviço", href: "/os", icon: "os", modulo: "os" },
      {
        label: "Área de trabalho",
        href: "/os/area",
        icon: "columns",
        modulo: "os",
        minNivel: PERMISSAO_NIVEL.EDICAO,
        match: ["/os/area", "/os/filas", "/os/quadro-processos", "/os/triagem-solicitacoes", "/os/nao-atribuidas"],
      },
      { label: "Cronograma de Manutenção", href: "/gestao/cronograma-manutencao", icon: "calendar", modulo: "os" },
      { label: "Nova OS", href: "/os/nova", icon: "plus", modulo: "os", minNivel: PERMISSAO_NIVEL.EDICAO },
      {
        label: "Domínios da OS",
        href: "/os/dominios",
        icon: "layers",
        modulo: "os",
        minNivel: PERMISSAO_NIVEL.EDICAO_APROVACAO,
      },
      {
        label: "Auditoria de OS",
        href: "/os/auditoria",
        icon: "users",
        modulo: "os",
        minNivel: PERMISSAO_NIVEL.EDICAO_APROVACAO,
      },
    ],
  },
  {
    key: "gestao",
    label: "Gestão da\nManutenção",
    icon: "gestao",
    modulo: "contratos",
    items: [
      { label: "Contratos", href: "/contratos", icon: "contratos", modulo: "contratos" },
      { label: "Fornecedores", href: "/fornecedores", icon: "users", modulo: "contratos" },
      { label: "Assistência externa", href: "/atendimentos-externos", icon: "flag", modulo: "os" },
      { label: "Colaboradores", href: "/pessoas", icon: "users", modulo: "pessoas" },
      { label: "Instrumentos e Padrões", href: "/instrumentos", icon: "target", modulo: "laudos" },
      { label: "Certificados", href: "/certificados", icon: "shield", modulo: "laudos" },
      { label: "Biblioteca de POPs", href: "/biblioteca-pops", icon: "folder", modulo: "laudos" },
      {
        label: "Docs, treinamentos e segurança",
        href: "/qualidade",
        icon: "shield",
        modulo: "auditorias",
        match: ["/qualidade", "/qualidade/documentos", "/qualidade/treinamentos", "/qualidade/ocorrencias", "/qualidade/alertas"],
      },
      {
        label: "Cronograma de Manutenção",
        href: "/gestao/cronograma-manutencao",
        icon: "calendar",
        modulo: "estrategico",
      },
      {
        label: "Planos de Manutenção",
        href: "/gestao/planos-manutencao",
        icon: "calendar",
        modulo: "os",
        match: [
          "/gestao/planos-manutencao",
          "/gestao/planos-manutencao/planejamento",
          "/gestao/planos-manutencao/previsto-realizado",
          "/gestao/planos-manutencao/previstas",
        ],
      },
    ],
  },
  {
    key: "evolucao",
    label: "Evolução\nEstratégica",
    icon: "evolucao",
    modulo: "estrategico",
    items: [
      { label: "Jornada de Evolução", href: "/gestao/jornada-evolucao", icon: "trend", modulo: "estrategico" },
      { label: "Painel Executivo", href: "/gestao/dashboard-executivo", icon: "compass", modulo: "estrategico" },
      { label: "Maturidade", href: "/gestao/avaliacao-maturidade", icon: "target", modulo: "estrategico" },
      { label: "Conformidade", href: "/gestao/conformidade", icon: "shield", modulo: "estrategico" },
      { label: "Indicadores", href: "/gestao/indicadores", icon: "trend", modulo: "estrategico" },
      { label: "Auditorias", href: "/auditorias", icon: "flag", modulo: "auditorias" },
      { label: "CAPEX", href: "/gestao/capex", icon: "dollar", modulo: "estrategico" },
      { label: "Relatórios", href: "/gestao/relatorios", icon: "clipboard", modulo: "estrategico" },
      { label: "Mapeamento de Planos", href: "/gestao/mapeamento-planos", icon: "layers", modulo: "estrategico" },
    ],
  },
  { key: "estoque", label: "Estoque", icon: "estoque", href: "/estoque", modulo: "estoque" },
  { key: "financeiro", label: "Financeiro", icon: "financeiro", href: "/financeiro", modulo: "financeiro" },
  {
    key: "portal",
    label: "Portal\nSolicitante",
    icon: "megaphone",
    modulo: "portal",
    items: [
      { label: "Abrir OS", href: "/portal/abrir-solicitacao", icon: "plus", modulo: "portal" },
      { label: "Minhas solicitações", href: "/portal/os-abertas", icon: "os", modulo: "portal" },
      { label: "Inventário do Setor", href: "/portal/inventario", icon: "equip", modulo: "portal" },
      { label: "Cronograma de Manutenção", href: "/portal/cronograma", icon: "calendar", modulo: "portal" },
      { label: "Relatórios de serviço", href: "/portal/documentos", icon: "clipboard", modulo: "portal" },
    ],
  },
  {
    key: "campo",
    label: "App\nCampo",
    icon: "pin",
    href: "/mobile",
    modulo: "os",
    minNivel: PERMISSAO_NIVEL.EDICAO,
  },
  { key: "config", label: "Config", icon: "settings", href: "/config", modulo: "config" },
];

function flyItemActive(item: FlyItem, pathname: string, search: string) {
  if (item.match?.includes(pathname)) return true;
  const [path, qs] = item.href.split("?");
  if (pathname !== (path ?? item.href)) return false;
  if (!qs) return true;
  const want = new URLSearchParams(qs);
  const have = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  for (const [k, v] of want) {
    if (have.get(k) !== v) return false;
  }
  return true;
}

export function SideRail() {
  return (
    <Suspense fallback={null}>
      <SideRailInner />
    </Suspense>
  );
}

function SideRailInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const router = useRouter();
  const me = useSession();
  const [openRail, setOpenRail] = useState<string | null>(null);

  const mapa = me?.permissoesModulos;
  const can = (modulo?: ModuloPermissao, minNivel: NivelPermissao = PERMISSAO_NIVEL.LEITURA) => {
    if (!modulo) return true;
    return temPermissao(mapa, modulo, minNivel);
  };

  const visibleRail = useMemo(
    () =>
      RAIL.map((r) => ({
        ...r,
        items: r.items?.filter((i) => can(i.modulo, i.minNivel ?? PERMISSAO_NIVEL.LEITURA)),
      })).filter((r) => {
        if (r.key === "campo") return can("os", PERMISSAO_NIVEL.EDICAO) || can("portal", PERMISSAO_NIVEL.EDICAO);
        if (r.href) return can(r.modulo, r.minNivel ?? PERMISSAO_NIVEL.LEITURA);
        return (r.items?.length ?? 0) > 0;
      }),
    [mapa],
  );

  const activeCat = useMemo(() => {
    if (pathname.startsWith("/dashboard")) return "dashboard";
    if (pathname.startsWith("/config")) return "config";
    if (pathname.startsWith("/mobile")) return "campo";
    if (pathname.startsWith("/portal")) return "portal";
    if (
      pathname.startsWith("/equipamentos") ||
      pathname.startsWith("/cadastros") ||
      pathname.startsWith("/procedimentos") ||
      pathname.startsWith("/laudos") ||
      pathname.startsWith("/instrumentos")
    ) {
      return "equip";
    }
    if (pathname.startsWith("/os")) return "os";
    if (
      pathname.startsWith("/contratos") ||
      pathname.startsWith("/fornecedores") ||
      pathname.startsWith("/atendimentos-externos") ||
      pathname.startsWith("/pessoas") ||
      pathname.startsWith("/certificados") ||
      pathname.startsWith("/biblioteca-pops") ||
      pathname.startsWith("/qualidade") ||
      pathname.startsWith("/gestao/cronograma-manutencao") ||
      pathname.startsWith("/gestao/planos-manutencao")
    ) {
      return "gestao";
    }
    if (pathname.startsWith("/gestao") || pathname.startsWith("/auditorias")) return "evolucao";
    if (pathname.startsWith("/estoque")) return "estoque";
    if (pathname.startsWith("/financeiro")) return "financeiro";
    return null;
  }, [pathname]);

  return (
    <div className="bb-rail-slot">
      <aside className="bb-rail" aria-label="Menu" data-bb-region="menu" tabIndex={-1}>
        <div className="bb-rail-mark" />
        <div className="bb-rail-logo" title="Aion Engenharia Clínica" />

        {visibleRail.map((r) => {
          const active = openRail === r.key || activeCat === r.key;
          const expanded = openRail === r.key && Boolean(r.items?.length);
          return (
            <button
              key={r.key}
              type="button"
              aria-expanded={r.items ? expanded : undefined}
              aria-controls={r.items ? `flyout-${r.key}` : undefined}
              title={r.label.replace(/\n/g, " ")}
              className={`bb-rail-item${active ? " is-active" : ""}`}
              onClick={() => {
                if (r.key === "campo") {
                  setOpenRail(null);
                  irParaMobile();
                  return;
                }
                if (r.href) {
                  setOpenRail(null);
                  useWorkspaceStore.getState().openTab({
                    key: r.href,
                    title: r.label.replace(/\n/g, " "),
                    href: r.href,
                    module: r.label.replace(/\n/g, " "),
                  });
                  router.push(r.href);
                  return;
                }
                setOpenRail((v) => (v === r.key ? null : r.key));
              }}
            >
              <Icon d={ICONS[r.icon]} size={19} />
              <span>
                {r.label}
              </span>
            </button>
          );
        })}
      </aside>

      {openRail && (
        <>
          <div onClick={() => setOpenRail(null)} style={{ position: "fixed", inset: 0, zIndex: 28 }} />
          <div
            id={`flyout-${openRail}`}
            role="navigation"
            aria-label={visibleRail.find((x) => x.key === openRail)?.label.replace("\n", " ")}
            style={{
              position: "fixed",
              top: 0,
              left: "var(--bb-rail-w)",
              bottom: 0,
              width: 288,
              background: "white",
              boxShadow: "4px 0 24px rgba(16,24,40,0.1)",
              borderRight: "1px solid oklch(0.91 0.006 255)",
              zIndex: 29,
              overflowY: "auto",
              padding: "8px 0",
            }}
          >
            {(visibleRail.find((x) => x.key === openRail)?.items ?? []).map((f) => {
              const selected = flyItemActive(f, pathname, search);
              return (
                <Link
                  key={`${f.href}-${f.label}`}
                  href={f.href}
                  onClick={() => {
                    setOpenRail(null);
                    useWorkspaceStore.getState().openTab({
                      key: f.href,
                      title: f.label,
                      href: f.href,
                      module: visibleRail.find((x) => x.key === openRail)?.label.replace(/\n/g, " "),
                    });
                  }}
                  aria-current={selected ? "page" : undefined}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = "oklch(0.95 0.025 255)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = "transparent";
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 11,
                    padding: "10px 20px",
                    cursor: "pointer",
                    color: selected
                      ? "oklch(0.55 0.16 255)"
                      : f.group
                        ? "oklch(0.45 0.02 250)"
                        : "oklch(0.3 0.02 250)",
                    fontWeight: selected || f.group ? 700 : 500,
                    fontSize: 13,
                    background: "transparent",
                    textDecoration: "none",
                  }}
                >
                  <Icon d={ICONS[f.icon]} size={16} />
                  <span>{f.label}</span>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
