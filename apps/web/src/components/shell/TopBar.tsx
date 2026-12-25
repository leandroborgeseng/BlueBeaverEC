"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, clearToken, setToken } from "@/lib/api";
import { useWindowStore } from "@/store/windows";
import { destinoAposSessao, labelPerfil, useSession } from "@/lib/session";
import { groupAlerts, MENU_COMANDOS, filterPalette } from "@/store/workspace-logic.mjs";
import { limparRascunhosLocais, restaurarPreferencia } from "@/components/ws/WorkspaceRuntime";
import { BbDialog } from "@/components/ws/BbDialog";
import { ajudaParaRota } from "@/lib/ajuda-contextual";
import { ICONS, Icon } from "./icons";

interface Estab {
  id: string;
  nome: string;
  perfil: string;
}

interface BuscaResult {
  equipamentos: Array<{ tag: string; nome: string; situacao: string; setor?: { nome: string } }>;
  os: Array<{
    numero: number;
    codigo: string;
    status: string;
    prioridade: string;
    equipamento: { tag: string; nome: string };
  }>;
  contratos: Array<{ numero: string; descricao: string; fornecedor?: { nome: string } }>;
}

interface Notificacao {
  id: string;
  tipo?: string;
  titulo: string;
  detalhe: string;
  href: string;
  regra?: string;
  grupo?: string;
  severidade: "info" | "warning" | "danger";
}

interface AlvoPersonificacao {
  id: string;
  nome: string;
  email: string;
  perfil: string;
}

interface Recente {
  id: string;
  label: string;
  hint: string;
  kind: "os" | "equipamento";
  payload: Record<string, unknown>;
}

interface TopBarProps {
  nome?: string;
  estabelecimentoId?: string;
  estabelecimentoNome?: string;
  perfil?: string;
  estabelecimentos?: Estab[];
  onSwitched?: () => void;
}

function initials(nome?: string) {
  if (!nome) return "NX";
  const parts = nome.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "AI";
}

export function TopBar({
  nome,
  estabelecimentoId,
  estabelecimentoNome,
  perfil,
  estabelecimentos = [],
  onSwitched,
}: TopBarProps) {
  const pathname = usePathname();
  const openWindow = useWindowStore((s) => s.open);
  const [panel, setPanel] = useState<"perfil" | "notif" | "busca" | "recentes" | "favoritos" | "atalhos" | null>(null);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [notifExpandido, setNotifExpandido] = useState<string | null>(null);
  const [restaurar, setRestaurar] = useState(true);
  const ajuda = ajudaParaRota(pathname);
  const [paletaIdx, setPaletaIdx] = useState(0);
  const [confortavel, setConfortavel] = useState(false);
  const [q, setQ] = useState("");
  const [busca, setBusca] = useState<BuscaResult | null>(null);
  const [buscaLoading, setBuscaLoading] = useState(false);
  const [notifs, setNotifs] = useState<{ items: Notificacao[]; unread: number } | null>(null);
  const [recentes, setRecentes] = useState<Recente[]>([]);
  const [favoritos, setFavoritos] = useState<Array<{ id: string; label: string; href: string }>>([]);
  const [alvos, setAlvos] = useState<AlvoPersonificacao[] | null>(null);
  const [filtroAlvo, setFiltroAlvo] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const me = useSession();

  useEffect(() => {
    setRestaurar(localStorage.getItem("bbec.ws.restaurar") !== "nao");
    const onPanel = (ev: Event) => {
      const detail = (ev as CustomEvent<typeof panel>).detail;
      setPanel(detail);
    };
    window.addEventListener("bb-open-panel", onPanel);
    return () => window.removeEventListener("bb-open-panel", onPanel);
  }, []);

  useEffect(() => {
    setConfortavel(document.body.classList.contains("densidade-confortavel"));
    const sync = () => setConfortavel(document.body.classList.contains("densidade-confortavel"));
    window.addEventListener("bb-densidade", sync);
    return () => window.removeEventListener("bb-densidade", sync);
  }, []);

  const fetchBusca = useCallback(async (term: string) => {
    if (term.trim().length < 2) {
      setBusca(null);
      return;
    }
    setBuscaLoading(true);
    try {
      const res = await api<BuscaResult>(`/nav/busca?q=${encodeURIComponent(term.trim())}`);
      setBusca(res);
    } catch {
      setBusca({ equipamentos: [], os: [], contratos: [] });
    } finally {
      setBuscaLoading(false);
    }
  }, []);

  useEffect(() => {
    void api<{ items: Notificacao[]; unread: number }>("/notificacoes")
      .then(setNotifs)
      .catch(() => setNotifs({ items: [], unread: 0 }));
  }, []);

  useEffect(() => {
    if (panel !== "busca") return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => void fetchBusca(q), 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [q, panel, fetchBusca]);

  useEffect(() => {
    if (panel === "notif") {
      void api<{ items: Notificacao[]; unread: number }>("/notificacoes")
        .then(setNotifs)
        .catch(() => setNotifs({ items: [], unread: 0 }));
    }
    if (panel === "recentes" && recentes.length === 0) {
      void api<Recente[]>("/nav/recentes")
        .then(setRecentes)
        .catch(() => setRecentes([]));
    }
    if (panel === "perfil" && me?.podePersonificar && alvos == null) {
      void api<AlvoPersonificacao[]>("/auth/impersonation-targets")
        .then(setAlvos)
        .catch(() => setAlvos([]));
    }
    if (panel === "favoritos" && favoritos.length === 0) {
      void api<Array<{ id: string; label: string; href: string }>>("/nav/favoritos")
        .then((defaults) => {
          try {
            const raw = localStorage.getItem("aion_favoritos");
            const saved = raw ? (JSON.parse(raw) as Array<{ id: string; label: string; href: string }>) : [];
            setFavoritos(Array.isArray(saved) && saved.length > 0 ? saved : defaults);
          } catch {
            setFavoritos(defaults);
          }
        })
        .catch(() => setFavoritos([]));
    }
  }, [panel, recentes.length, favoritos.length, me?.podePersonificar, alvos]);

  function salvarFavoritoAtual() {
    const href = pathname || "/dashboard";
    const label = href.replace(/^\//, "").replace(/\//g, " · ") || "Dashboard";
    const next = [
      { id: href, label, href },
      ...favoritos.filter((f) => f.href !== href),
    ].slice(0, 12);
    setFavoritos(next);
    localStorage.setItem("aion_favoritos", JSON.stringify(next));
  }
  async function personificar(alvo: AlvoPersonificacao) {
    const res = await api<{ accessToken: string; user: { perfil: string } }>("/auth/impersonate", {
      method: "POST",
      body: JSON.stringify({ usuarioId: alvo.id }),
    });
    setToken(res.accessToken);
    window.location.href = destinoAposSessao(res.user.perfil);
  }

  async function trocar(id: string) {
    if (!id || id === estabelecimentoId) return;
    const res = await api<{ accessToken: string }>("/auth/switch-estabelecimento", {
      method: "POST",
      body: JSON.stringify({ estabelecimentoId: id }),
    });
    setToken(res.accessToken);
    onSwitched?.();
    window.location.reload();
  }

  function logout() {
    void api("/auth/logout", { method: "POST" })
      .catch(() => undefined)
      .finally(() => {
        if (me?.id) limparRascunhosLocais(me.id);
        clearToken();
        window.location.href = "/login";
      });
  }

  function abrirOs(o: BuscaResult["os"][0]) {
    openWindow({
      kind: "os",
      title: `${o.codigo} — ${o.equipamento.nome} · ${o.equipamento.tag}`,
      payload: { numero: o.numero, codigo: o.codigo },
    });
    setPanel(null);
  }

  function abrirEquip(e: BuscaResult["equipamentos"][0]) {
    openWindow({
      kind: "equipamento",
      title: `${e.tag} — ${e.nome}`,
      payload: { tag: e.tag },
    });
    setPanel(null);
  }

  function abrirRecente(r: Recente) {
    if (r.kind === "os") {
      openWindow({
        kind: "os",
        title: String(r.label),
        payload: r.payload,
      });
    } else {
      openWindow({
        kind: "equipamento",
        title: `${r.payload.tag} — ${r.hint}`,
        payload: r.payload,
      });
    }
    setPanel(null);
  }

  const iconBtn: React.CSSProperties = {
    width: 32,
    height: 32,
    border: "none",
    background: "transparent",
    borderRadius: 6,
    cursor: "pointer",
    color: "oklch(0.5 0.05 255)",
    display: "grid",
    placeItems: "center",
    position: "relative",
    padding: 0,
  };

  const panelWidth =
    panel === "busca" ? 360 : panel === "perfil" ? 300 : panel === "favoritos" ? 260 : 320;

  return (
    <header
      className="bb-topbar"
      style={{
        height: 58,
        flexShrink: 0,
        borderBottom: "1px solid oklch(0.91 0.006 255)",
        background: "white",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: "0 22px",
        position: "relative",
        zIndex: 20,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
        <img src="/bluebeaver-logo.png" alt="" style={{ height: 26, borderRadius: 5 }} />
        <div style={{ width: 1, height: 18, background: "oklch(0.91 0.006 255)", flexShrink: 0 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0, color: "oklch(0.32 0.015 255)" }}>
          <Icon d={ICONS.building} size={15} />
          {estabelecimentos.length > 1 ? (
            <select
              value={estabelecimentoId}
              onChange={(e) => void trocar(e.target.value)}
              style={{
                border: "none",
                background: "transparent",
                fontSize: 14,
                fontWeight: 600,
                color: "oklch(0.32 0.015 255)",
                maxWidth: 320,
                cursor: "pointer",
              }}
              aria-label="Estabelecimento"
            >
              {estabelecimentos.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nome}
                </option>
              ))}
            </select>
          ) : (
            <span style={{ fontSize: 14, fontWeight: 600 }}>{estabelecimentoNome ?? "Estabelecimento"}</span>
          )}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          type="button"
          className="bb-cmdk"
          title="Busca global (Ctrl+K)"
          aria-keyshortcuts="Control+K"
          onClick={() => setPanel((p) => (p === "busca" ? null : "busca"))}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            width: 280,
            height: 32,
            border: "1px solid var(--bb-border-control)",
            borderRadius: 6,
            background: "var(--bb-surface-alt)",
            color: "var(--bb-text-muted)",
            padding: "0 10px",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          <Icon d={ICONS.search} size={16} />
          Pesquisar… Ctrl K
        </button>
        <button
          type="button"
          title="Favoritos"
          style={iconBtn}
          onClick={() => setPanel((p) => (p === "favoritos" ? null : "favoritos"))}
        >
          <Icon d={ICONS.star} size={18} />
        </button>
        <button
          type="button"
          title="Recentes"
          style={iconBtn}
          onClick={() => setPanel((p) => (p === "recentes" ? null : "recentes"))}
        >
          <Icon d={ICONS.clock} size={18} />
        </button>
        <button
          type="button"
          title="Ajuda"
          aria-label="Ajuda"
          style={iconBtn}
          onClick={() => {
            setPanel(null);
            setAjudaAberta(true);
          }}
        >
          <Icon d={ICONS.help} size={18} />
        </button>
        <button
          type="button"
          title="Notificações"
          style={{ ...iconBtn, marginRight: 8 }}
          onClick={() => setPanel((p) => (p === "notif" ? null : "notif"))}
        >
          <Icon d={ICONS.bell} size={18} />
          {(notifs?.unread ?? 0) > 0 && (
            <span
              style={{
                position: "absolute",
                top: 2,
                right: 0,
                minWidth: 16,
                height: 16,
                borderRadius: 99,
                background: "var(--bb-primary, #D24100)",
                color: "white",
                fontSize: 12,
                fontWeight: 700,
                display: "grid",
                placeItems: "center",
                padding: "0 3px",
              }}
            >
              {notifs?.unread}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setPanel((p) => (p === "perfil" ? null : "perfil"))}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            border: "1px solid oklch(0.88 0.008 255)",
            background: "white",
            cursor: "pointer",
            padding: "4px 9px",
            borderRadius: 6,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600, color: "oklch(0.35 0.02 250)" }}>
            {labelPerfil(perfil)}
          </span>
          <span style={{ fontSize: 12, color: "oklch(0.55 0.02 250)" }}>▾</span>
          <span
            style={{
              width: 32,
              height: 32,
              borderRadius: 999,
              background: "oklch(0.55 0.16 255)",
              color: "white",
              display: "grid",
              placeItems: "center",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {initials(nome)}
          </span>
        </button>
      </div>

      {panel && (
        <>
          <div onClick={() => setPanel(null)} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
          <div
            className={panel === "busca" ? "bb-palette" : panel === "notif" ? "bb-bell" : undefined}
            role={panel === "busca" || panel === "notif" ? "dialog" : undefined}
            aria-label={panel === "busca" ? "Busca global" : panel === "notif" ? "Alertas" : undefined}
            style={
              panel === "busca" || panel === "notif"
                ? undefined
                : {
                    position: "absolute",
                    top: 54,
                    right: 12,
                    width: panelWidth,
                    maxHeight: 420,
                    overflowY: "auto",
                    background: "white",
                    border: "1px solid oklch(0.91 0.006 255)",
                    borderRadius: 10,
                    boxShadow: "0 18px 40px -20px rgba(16,24,40,0.35)",
                    zIndex: 41,
                    padding: 8,
                  }
            }
          >
            {panel === "busca" ? (
              <>
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => {
                    setQ(e.target.value);
                    setPaletaIdx(0);
                  }}
                  onKeyDown={(e) => {
                    const menus = filterPalette(MENU_COMANDOS, q);
                    const total = menus.length + (busca?.os.length ?? 0) + (busca?.equipamentos.length ?? 0);
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setPaletaIdx((i) => Math.min(Math.max(total - 1, 0), i + 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setPaletaIdx((i) => Math.max(0, i - 1));
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      const os0 = busca?.os[0];
                      const eq0 = busca?.equipamentos[0];
                      if (os0) abrirOs(os0);
                      else if (eq0) abrirEquip(eq0);
                      else if (menus[0]) {
                        setPanel(null);
                        window.location.href = menus[0].href;
                      }
                    }
                  }}
                  placeholder="Buscar equipamentos, OS, contratos…"
                  aria-activedescendant={paletaIdx >= 0 ? `paleta-${paletaIdx}` : undefined}
                  style={{
                    width: "100%",
                    border: "1px solid oklch(0.87 0.008 255)",
                    borderRadius: 7,
                    padding: "9px 10px",
                    fontSize: 13,
                    marginBottom: 8,
                  }}
                />
                {buscaLoading && (
                  <div style={{ padding: "8px 10px", fontSize: 13, color: "oklch(0.5 0.02 250)" }}>Buscando…</div>
                )}
                {q.trim().length >= 2 && filterPalette(MENU_COMANDOS, q).length > 0 && (
                  <Section title="Menu">
                    {filterPalette(MENU_COMANDOS, q).map((item) => (
                      <Link key={item.href} href={item.href} onClick={() => setPanel(null)} style={resultLink}>
                        <strong>{item.label}</strong>
                        <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>{item.hint}</div>
                      </Link>
                    ))}
                  </Section>
                )}
                {!buscaLoading && q.trim().length >= 2 && busca && (
                  <div style={{ display: "grid", gap: 4 }}>
                    {busca.equipamentos.length > 0 && (
                      <Section title="Equipamentos">
                        {busca.equipamentos.map((e) => (
                          <ResultBtn key={e.tag} onClick={() => abrirEquip(e)}>
                            <strong>{e.tag}</strong> — {e.nome}
                            <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>{e.setor?.nome}</div>
                          </ResultBtn>
                        ))}
                      </Section>
                    )}
                    {busca.os.length > 0 && (
                      <Section title="Ordens de Serviço">
                        {busca.os.map((o) => (
                          <ResultBtn key={o.numero} onClick={() => abrirOs(o)}>
                            <strong>{o.codigo}</strong> — {o.equipamento.tag}
                          </ResultBtn>
                        ))}
                      </Section>
                    )}
                    {busca.contratos.length > 0 && (
                      <Section title="Contratos">
                        {busca.contratos.map((c) => (
                          <Link
                            key={c.numero}
                            href="/contratos"
                            onClick={() => setPanel(null)}
                            style={resultLink}
                          >
                            <strong>{c.numero}</strong> — {c.descricao}
                          </Link>
                        ))}
                      </Section>
                    )}
                    {busca.equipamentos.length === 0 &&
                      busca.os.length === 0 &&
                      busca.contratos.length === 0 && (
                        <div style={{ padding: "8px 10px", fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
                          Nenhum resultado.
                        </div>
                      )}
                  </div>
                )}
                {q.trim().length < 2 && (
                  <div style={{ padding: "8px 10px", fontSize: 12, color: "oklch(0.5 0.02 250)" }}>
                    Digite ao menos 2 caracteres.
                  </div>
                )}
              </>
            ) : panel === "perfil" ? (
              <>
                <div style={{ padding: "10px 12px", borderBottom: "1px solid oklch(0.93 0.005 255)" }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{nome}</div>
                  <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 2 }}>{labelPerfil(perfil)}</div>
                </div>
                {me?.impersonadoPor && (
                  <button
                    type="button"
                    onClick={() => {
                      void api<{ accessToken: string }>("/auth/stop-impersonation", { method: "POST" }).then((res) => {
                        setToken(res.accessToken);
                        window.location.href = "/dashboard";
                      });
                    }}
                    style={{
                      width: "100%",
                      textAlign: "left",
                      border: "none",
                      background: "oklch(0.96 0.04 55)",
                      padding: "10px 12px",
                      borderRadius: 7,
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: 700,
                      color: "oklch(0.45 0.14 38)",
                      marginBottom: 4,
                    }}
                  >
                    Voltar para {me.impersonadoPor.nome}
                  </button>
                )}
                {me?.podePersonificar && (
                  <div style={{ padding: "8px 4px 4px", borderBottom: "1px solid oklch(0.93 0.005 255)", marginBottom: 4 }}>
                    <div
                      style={{
                        padding: "4px 8px 8px",
                        fontSize: 12,
                        fontWeight: 800,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        color: "oklch(0.5 0.02 250)",
                      }}
                    >
                      Personificar perfil
                    </div>
                    <input
                      value={filtroAlvo}
                      onChange={(e) => setFiltroAlvo(e.target.value)}
                      placeholder="Buscar nome, e-mail ou perfil…"
                      style={{
                        width: "100%",
                        border: "1px solid oklch(0.87 0.008 255)",
                        borderRadius: 7,
                        padding: "7px 9px",
                        fontSize: 13,
                        marginBottom: 6,
                      }}
                    />
                    {alvos == null ? (
                      <div style={{ padding: "8px 10px", fontSize: 12, color: "oklch(0.5 0.02 250)" }}>Carregando…</div>
                    ) : (
                      (alvos.filter((a) => {
                        const s = filtroAlvo.trim().toLowerCase();
                        if (!s) return true;
                        return (
                          a.nome.toLowerCase().includes(s) ||
                          a.email.toLowerCase().includes(s) ||
                          labelPerfil(a.perfil).toLowerCase().includes(s) ||
                          a.perfil.toLowerCase().includes(s)
                        );
                      })).map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => void personificar(a)}
                          style={{
                            width: "100%",
                            textAlign: "left",
                            border: "none",
                            background: "transparent",
                            padding: "8px 10px",
                            borderRadius: 7,
                            cursor: "pointer",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "oklch(0.97 0.01 250)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 700 }}>{a.nome}</div>
                          <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 1 }}>
                            {labelPerfil(a.perfil)} · {a.email}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const on = document.body.classList.toggle("densidade-confortavel");
                    window.localStorage.setItem("bbec.ws.densidade", on ? "confortavel" : "compacta");
                    setConfortavel(on);
                    window.dispatchEvent(new Event("bb-densidade"));
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    border: "none",
                    background: "transparent",
                    padding: "10px 12px",
                    borderRadius: 7,
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  Densidade: {confortavel ? "Confortável" : "Compacta"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = !restaurar;
                    setRestaurar(next);
                    restaurarPreferencia(next);
                  }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    border: "none",
                    background: "transparent",
                    padding: "10px 12px",
                    borderRadius: 7,
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  Restaurar janelas ao entrar: {restaurar ? "sim" : "não"}
                </button>
                <button
                  type="button"
                  onClick={logout}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    border: "none",
                    background: "transparent",
                    padding: "10px 12px",
                    borderRadius: 7,
                    cursor: "pointer",
                    fontSize: 13,
                    fontWeight: 600,
                    color: "oklch(0.45 0.15 25)",
                  }}
                >
                  Sair
                </button>
              </>
            ) : panel === "favoritos" ? (
              <>
                <button type="button" onClick={salvarFavoritoAtual} style={{ ...resultLink, fontWeight: 700 } as React.CSSProperties}>
                  + Favoritar página atual
                </button>
                {favoritos.length === 0 ? (
                  <div style={{ padding: "12px 14px", fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
                    Nenhum favorito configurado.
                  </div>
                ) : (
                  favoritos.map((f) => (
                    <Link key={f.id} href={f.href} onClick={() => setPanel(null)} style={resultLink}>
                      {f.label}
                    </Link>
                  ))
                )}
              </>
            ) : panel === "recentes" ? (
              recentes.length === 0 ? (
                <div style={{ padding: "12px 14px", fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
                  Nenhum item recente.
                </div>
              ) : (
                recentes.map((r) => (
                  <ResultBtn key={r.id} onClick={() => abrirRecente(r)}>
                    <strong>{r.label}</strong>
                    <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>{r.hint}</div>
                  </ResultBtn>
                ))
              )
            ) : panel === "atalhos" ? (
              <div style={{ padding: "12px 14px", fontSize: 13, lineHeight: 1.55 }}>
                <strong style={{ display: "block", marginBottom: 8 }}>Atalhos do workspace</strong>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>
                    <kbd>Ctrl</kbd>+<kbd>Tab</kbd> — próxima janela/aba
                  </li>
                  <li>
                    <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Tab</kbd> — anterior
                  </li>
                  <li>
                    <kbd>Alt</kbd>+<kbd>PageDown</kbd> / <kbd>PageUp</kbd> — ciclar abas/janelas
                  </li>
                  <li>
                    <kbd>F2</kbd> — Alternar Consultar / Alterar
                  </li>
                  <li>
                    <kbd>Ctrl</kbd>+<kbd>S</kbd> — Salvar
                  </li>
                  <li>
                    <kbd>Ctrl</kbd>+<kbd>/</kbd> — esta lista de atalhos
                  </li>
                  <li>
                    <kbd>Ctrl</kbd>+<kbd>K</kbd> — busca global
                  </li>
                  <li>
                    <kbd>Alt</kbd>+<kbd>W</kbd> — fechar
                  </li>
                </ul>
              </div>
            ) : (
              <>
                {notifs && notifs.items.length === 0 && (
                  <div style={{ padding: "12px 14px", fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
                    Nenhum alerta no momento.
                  </div>
                )}
                {groupAlerts(notifs?.items ?? []).groups.map((grupo) => (
                  <section key={grupo.grupo}>
                    <div style={{ padding: "8px 4px 4px", fontSize: 12, fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase" }}>
                      {grupo.grupo}
                    </div>
                    {grupo.items.map((n) => {
                      const count = Number((n as { count?: number }).count ?? 1);
                      const consolidado = Boolean((n as { consolidado?: boolean }).consolidado);
                      const membros = ((n as { membros?: Notificacao[] }).membros ?? []) as Notificacao[];
                      const expandido = notifExpandido === String(n.id);
                      const hrefBase = String(n.href || "/");
                      const href = `${hrefBase}${hrefBase.includes("?") ? "&" : "?"}alerta=${encodeURIComponent(String(n.tipo ?? n.id))}`;
                      return (
                        <div key={String(n.id)}>
                          <Link
                            href={href}
                            onClick={() => setPanel(null)}
                            style={{ ...resultLink, display: "grid", gridTemplateColumns: "auto 1fr", gap: 8, alignItems: "start" }}
                          >
                            <span className="bb-chip" style={{ fontWeight: 800 }}>{count}</span>
                            <span>
                              <span style={{ fontWeight: 700, fontSize: 13 }}>{String(n.titulo)}</span>
                              <span style={{ display: "block", fontSize: 12, color: "var(--bb-text-muted)", marginTop: 2 }}>{String(n.regra)}</span>
                            </span>
                          </Link>
                          {consolidado && membros.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setNotifExpandido(expandido ? null : String(n.id))}
                              style={{
                                border: "none",
                                background: "transparent",
                                color: "oklch(0.45 0.14 255)",
                                fontSize: 12,
                                fontWeight: 700,
                                cursor: "pointer",
                                padding: "0 14px 8px",
                              }}
                            >
                              {expandido ? "Ocultar detalhes" : "Ver detalhes"}
                            </button>
                          )}
                          {expandido &&
                            membros.map((m) => (
                              <Link
                                key={String(m.id)}
                                href={`${String(m.href)}${String(m.href).includes("?") ? "&" : "?"}alerta=${encodeURIComponent(String(m.tipo ?? m.id))}`}
                                onClick={() => setPanel(null)}
                                style={{ ...resultLink, paddingLeft: 28, fontSize: 12 }}
                              >
                                {String(m.titulo)}
                              </Link>
                            ))}
                        </div>
                      );
                    })}
                  </section>
                ))}
              </>
            )}
          </div>
        </>
      )}

      <BbDialog
        open={ajudaAberta}
        title={ajuda.titulo}
        onClose={() => setAjudaAberta(false)}
        cancelLabel="Fechar"
        width="min(560px, 96vw)"
      >
        <div style={{ display: "grid", gap: 14, fontSize: 13, lineHeight: 1.5 }}>
          <section>
            <strong style={{ display: "block", marginBottom: 6 }}>O que fazer nesta tela</strong>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {ajuda.oQueFazer.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
          <section>
            <strong style={{ display: "block", marginBottom: 6 }}>Onde encontrar as ações</strong>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {ajuda.ondeAcoes.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
          <section>
            <strong style={{ display: "block", marginBottom: 6 }}>Atalhos</strong>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {ajuda.atalhos.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </section>
        </div>
      </BbDialog>
    </header>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div
        style={{
          padding: "6px 10px",
          fontSize: 12,
          fontWeight: 700,
          color: "oklch(0.5 0.02 250)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

function ResultBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: "100%",
        textAlign: "left",
        border: "none",
        background: "transparent",
        padding: "8px 10px",
        borderRadius: 7,
        cursor: "pointer",
        fontSize: 13,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "oklch(0.97 0.01 250)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "transparent";
      }}
    >
      {children}
    </button>
  );
}

const resultLink: React.CSSProperties = {
  display: "block",
  padding: "8px 10px",
  borderRadius: 7,
  fontSize: 13,
  color: "oklch(0.3 0.02 250)",
  textDecoration: "none",
};
