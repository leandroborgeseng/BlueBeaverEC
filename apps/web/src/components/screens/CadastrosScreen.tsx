"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { pluralizar } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan } from "@/lib/session";
import { useWindowStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { gridMove, matchShortcut } from "@/store/workspace-logic.mjs";
import { ChipsBar } from "@/components/ws/tela";
import { tabKey } from "@/components/ws/route-meta";
import { Overlay, WinForm, fld } from "@/components/os/os-win-ui";
import { BbDialog } from "@/components/ws/BbDialog";
import { ConsolidarCadastroDialog } from "@/components/equipamentos/ConsolidarCadastroDialog";
import {
  FItem,
  FRow,
  ToolBtn,
  WinScreen,
  ZebraTable,
  td,
  winFld,
  zebraRow,
} from "@/components/equipamentos/eq-win-ui";

interface Named {
  id: string;
  nome: string;
  sigla?: string | null;
  setorAreaId?: string | null;
  setorArea?: { id: string; nome: string } | null;
  _count?: { equipamentos?: number; modelos?: number; localizacoes?: number };
  localizacoes?: Array<{ id: string; nome: string; _count?: { equipamentos?: number } }>;
}

interface Modelo extends Named {
  fabricanteId: string;
  fabricante: { id: string; nome: string };
}

interface Plano extends Named {
  criticidade: string;
  vidaUtilAnos: number;
  slaAtendimentoHoras?: number | null;
  slaConclusaoHoras?: number | null;
}

export type CadastroTab = "fabricantes" | "modelos" | "setores" | "localizacoes" | "planos" | "fornecedores";

const consultasFechadas = new Set<string>();
const consultasPedidas = new Set<string>();
const CONSULTA_STORAGE = "bbec.consulta.fechada";

function chaveConsulta(tab: string, id: string) {
  return `${tab}:${id}`;
}

function lerFechadas(): string[] {
  if (typeof sessionStorage === "undefined") return [];
  try {
    const raw = JSON.parse(sessionStorage.getItem(CONSULTA_STORAGE) || "[]") as unknown;
    return Array.isArray(raw) ? raw.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function hidratarFechadas() {
  for (const chave of lerFechadas()) consultasFechadas.add(chave);
}

function gravarFechadas() {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(CONSULTA_STORAGE, JSON.stringify([...consultasFechadas]));
}

hidratarFechadas();

/** O duplo clique pede o modal uma vez. Remontar a aba não deriva o modal da rota. */
export function pedirConsulta(tab: string, id: string) {
  hidratarFechadas();
  const chave = chaveConsulta(tab, id);
  consultasFechadas.delete(chave);
  consultasPedidas.add(chave);
  gravarFechadas();
}

/** Testes: simula outro carregamento do módulo, sem apagar o fechamento já gravado. */
export function esquecerConsultasNaMemoria() {
  consultasFechadas.clear();
  consultasPedidas.clear();
}

/** Testes: o modal Consultar fechado não pode reabrir ao remontar a aba. */
export function resetConsultasFechadas() {
  consultasFechadas.clear();
  consultasPedidas.clear();
  if (typeof sessionStorage !== "undefined") sessionStorage.removeItem(CONSULTA_STORAGE);
}
type DialogKind = "novo" | "alterar" | "consultar" | "consolidar-modelos" | "consolidar-fabricantes";
export const TAB_KEYS: CadastroTab[] = ["fabricantes", "modelos", "setores", "localizacoes", "planos", "fornecedores"];

const OWNER: Record<CadastroTab, string> = {
  fabricantes: "fabricante",
  modelos: "modelo",
  setores: "setor",
  localizacoes: "localizacao",
  planos: "plano-descricao",
  fornecedores: "fornecedor",
};

const TITULO: Record<CadastroTab, string> = {
  fabricantes: "Fabricantes",
  modelos: "Modelos",
  setores: "Setores",
  localizacoes: "Localizações",
  planos: "Plano de Descrições",
  fornecedores: "Fornecedores",
};
export function CadastrosScreen({
  tab,
  abaKey,
  registroId,
}: {
  tab: CadastroTab;
  abaKey: string;
  registroId?: string | null;
}) {
  const router = useRouter();
  const podeEditar = useCan("equipamentos", 2);
  const open = useWindowStore((s) => s.open);

  const [fabricantes, setFabricantes] = useState<Named[]>([]);
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [setores, setSetores] = useState<Named[]>([]);
  const [localizacoes, setLocalizacoes] = useState<Named[]>([]);
  const [planos, setPlanos] = useState<Plano[]>([]);
  const [fornecedores, setFornecedores] = useState<Named[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [q, setQ] = useState("");
  const [filtroCampo, setFiltroCampo] = useState("nome");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [treeOpen, setTreeOpen] = useState(true);

  async function reload() {
    setCarregando(true);
    try {
      const [f, m, s, loc, p, fo] = await Promise.all([
        api<Named[]>("/fabricantes"),
        api<Modelo[]>("/modelos"),
        api<Named[]>("/setor-areas"),
        api<Named[]>("/setores"),
        api<Plano[]>("/planos-descricao"),
        api<Named[]>("/fornecedores"),
      ]);
      setFabricantes(f);
      setModelos(m);
      setSetores(s);
      setLocalizacoes(loc);
      setPlanos(p);
      setFornecedores(fo);
      setErroCarga(null);
    } catch (e) {
      setErroCarga(e instanceof Error ? e.message : "Erro");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  const fecharDialogo = useCallback(() => {
    if (registroId) {
      const chave = chaveConsulta(tab, registroId);
      hidratarFechadas();
      consultasFechadas.add(chave);
      consultasPedidas.delete(chave);
      gravarFechadas();
    }
    setDialog(null);
  }, [registroId, tab]);

  const abrirDialogo = useCallback(
    (kind: DialogKind) => {
      if (kind === "consultar" && registroId) {
        const chave = chaveConsulta(tab, registroId);
        consultasFechadas.delete(chave);
        consultasPedidas.delete(chave);
        gravarFechadas();
      }
      setDialog(kind);
    },
    [registroId, tab],
  );

  useEffect(() => {
    setQ("");
    setMsg(null);
    if (!registroId) {
      setSelectedId(null);
      setDialog(null);
      return;
    }
    setSelectedId(registroId);
    const chave = chaveConsulta(tab, registroId);
    hidratarFechadas();
    setDialog(consultasPedidas.has(chave) ? "consultar" : null);
  }, [tab, registroId]);

  function abrirConsulta(id: string, nome: string) {
    pedirConsulta(tab, id);
    const q = new URLSearchParams();
    q.set("tab", tab);
    q.set("id", id);
    const href = tabKey("/cadastros", q.toString());
    useWindowStore.getState().openTab({
      key: href,
      title: `Consultar — ${nome}`,
      href,
      module: "Equipamentos",
    });
    router.push(href);
    if (registroId === id) setDialog("consultar");
  }

  const termo = q.trim().toLowerCase();
  const lista = useMemo(() => {
    const match = (nome: string, extra?: string) =>
      !termo || nome.toLowerCase().includes(termo) || (extra ?? "").toLowerCase().includes(termo);
    if (tab === "fabricantes") return fabricantes.filter((x) => match(x.nome));
    if (tab === "modelos") return modelos.filter((x) => match(x.nome, x.fabricante.nome));
    if (tab === "setores") return setores.filter((x) => match(x.nome, x.sigla ?? ""));
    if (tab === "localizacoes") {
      return localizacoes.filter((x) => match(x.nome, x.setorArea?.nome));
    }
    if (tab === "planos") return planos.filter((x) => match(x.nome, x.criticidade));
    return fornecedores.filter((x) => match(x.nome));
  }, [tab, termo, fabricantes, modelos, setores, localizacoes, planos, fornecedores]);

  const selectedPlano = planos.find((p) => p.id === selectedId) ?? null;
  const selecionado = (lista as Array<{ id: string; nome: string }>).find((x) => x.id === selectedId) ?? null;
  const podeAlterar = podeEditar && !!selectedId && (tab === "planos" || tab === "setores" || tab === "localizacoes");

  const abrirPainel = useCallback(
    (kind: "log" | "propriedades") => {
      if (!selectedId || !selecionado) return;
      open({
        kind,
        title: `${kind === "log" ? "Log" : "Propriedades"} · ${selecionado.nome}`,
        payload: { ownerKind: OWNER[tab], ownerId: selectedId },
        returnFocusId: `cad-row-${selectedId}`,
      });
    },
    [open, selectedId, selecionado, tab],
  );

  const onF2 = useCallback(() => {
    if (!selectedId) return;
    if (podeAlterar) setDialog("alterar");
    else abrirDialogo("consultar");
  }, [podeAlterar, selectedId, abrirDialogo]);
  useListF2(abaKey, onF2);

  async function createNamedFromForm(path: string, body: Record<string, unknown>, form: HTMLFormElement) {
    const fd = new FormData(form);
    const payload: Record<string, unknown> = { ...body };
    fd.forEach((v, k) => {
      if (k === "vidaUtilAnos" || k === "slaAtendimentoHoras" || k === "slaConclusaoHoras") {
        const n = Number(v);
        payload[k] = v === "" || Number.isNaN(n) || n <= 0 ? undefined : n;
      } else payload[k] = String(v);
    });
    await api(path, { method: "POST", body: JSON.stringify(payload) });
    form.reset();
    setMsg("Salvo com sucesso");
    setDialog(null);
    await reload();
  }

  async function createNamed(path: string, body: Record<string, unknown>, e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await createNamedFromForm(path, body, e.currentTarget);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    }
  }

  return (
    <div
      onKeyDown={(e) => {
        const target = e.target as HTMLElement;
        const inField = target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA";
        const action = matchShortcut({ key: e.key, alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, inField });
        if (action === "grade-baixo" || action === "grade-cima") {
          e.preventDefault();
          const next = gridMove(lista.findIndex((x) => x.id === selectedId), lista.length, action);
          if (next >= 0) setSelectedId(lista[next].id);
        } else if (action === "grade-alterar" && selectedId) {
          e.preventDefault();
          if (podeAlterar) setDialog("alterar");
          else abrirDialogo("consultar");
        } else if (action === "grade-consultar" && selectedId) {
          e.preventDefault();
          abrirDialogo("consultar");
        }
      }}
    >
      <WinScreen
        title={TITULO[tab]}
        error={erroCarga}
        carregando={carregando && lista.length === 0}
        onRetry={() => void reload()}
        onLimpar={q ? () => setQ("") : undefined}
        toolbar={
          <>
            {podeEditar && (
              <ToolBtn title="Novo (Insert)" onClick={() => { setMsg(null); setDialog("novo"); }}>
                {tab === "planos" ? "Nova Descrição" : "Novo"}
              </ToolBtn>
            )}
            {tab === "planos" && podeEditar && (
              <ToolBtn disabled={!selectedPlano} title={selectedPlano ? "Alterar Registro (F2)" : "Selecione um registro na grade"} onClick={() => selectedPlano && setDialog("alterar")}>
                Alterar
              </ToolBtn>
            )}
            {tab === "localizacoes" && podeEditar && (
              <ToolBtn disabled={!selectedId} title={selectedId ? "Alterar Registro (F2)" : "Selecione um registro na grade"} onClick={() => selectedId && setDialog("alterar")}>
                Alterar
              </ToolBtn>
            )}
            {tab === "setores" && podeEditar && (
              <ToolBtn disabled={!selectedId} title={selectedId ? "Alterar Registro (F2)" : "Selecione um registro na grade"} onClick={() => selectedId && setDialog("alterar")}>
                Alterar
              </ToolBtn>
            )}
            <ToolBtn disabled={!selectedId} title={selectedId ? "Consultar" : "Selecione um registro na grade"} onClick={() => selectedId && abrirDialogo("consultar")}>
              Consultar
            </ToolBtn>
            <ToolBtn disabled={!selectedId} title={selectedId ? "Log" : "Selecione um registro na grade"} onClick={() => abrirPainel("log")}>
              Log
            </ToolBtn>
            <ToolBtn disabled={!selectedId} title={selectedId ? "Propriedades" : "Selecione um registro na grade"} onClick={() => abrirPainel("propriedades")}>
              Propriedades
            </ToolBtn>
            {tab === "setores" && podeEditar && (
              <ToolBtn
                onClick={() => {
                  setMsg(null);
                  void api<{
                    localizacoesAtualizadas: number;
                    semSetor: Array<{ nome: string }>;
                  }>("/setor-areas/aplicar-mapeamento", { method: "POST", body: "{}" })
                    .then((r) => {
                      const sem = r.semSetor.length
                        ? ` Sem setor: ${r.semSetor.map((s) => s.nome).join(", ")}.`
                        : "";
                      setMsg(`${r.localizacoesAtualizadas} localização(ões) atualizada(s).${sem}`);
                      return reload();
                    })
                    .catch((e) => setMsg(e instanceof Error ? e.message : "Erro"));
                }}
              >
                Aplicar mapeamento
              </ToolBtn>
            )}
            {tab === "modelos" && podeEditar && (
              <>
                <ToolBtn onClick={() => { setMsg(null); setDialog("consolidar-modelos"); }}>
                  Consolidar modelos
                </ToolBtn>
                <ToolBtn onClick={() => { setMsg(null); setDialog("consolidar-fabricantes"); }}>
                  Consolidar fabricantes
                </ToolBtn>
              </>
            )}
            {tab === "fabricantes" && podeEditar && (
              <ToolBtn onClick={() => { setMsg(null); setDialog("consolidar-fabricantes"); }}>
                Consolidar
              </ToolBtn>
            )}
            <ToolBtn onClick={() => void reload().catch((e) => setMsg(e instanceof Error ? e.message : "Erro"))}>
              Atualizar
            </ToolBtn>
            {tab !== "planos" && tab !== "fabricantes" && tab !== "modelos" && (
              <>
                <span style={{ width: 12 }} />
                <ToolBtn onClick={() => router.replace("/cadastros?tab=setores")}>Setores</ToolBtn>
                <ToolBtn onClick={() => router.replace("/cadastros?tab=localizacoes")}>Localizações</ToolBtn>
                <ToolBtn onClick={() => router.replace("/cadastros?tab=fornecedores")}>Fornecedores</ToolBtn>
              </>
            )}
          </>
        }
        filters={
          tab === "planos" ? undefined : (
            <>
              <FRow>
                <FItem label="Pesquisar:" grow>
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Todo ou parte do nome"
                    aria-label="Procurar texto"
                    style={{ ...winFld, flex: 1 }}
                  />
                </FItem>
                <FItem label="No campo:" labelWidth={70}>
                  <select id="cad-campo" aria-label="No campo" value={filtroCampo} onChange={(e) => setFiltroCampo(e.target.value)} style={{ ...winFld, width: 140 }}>
                    <option value="nome">{tab === "fabricantes" ? "Razão Social" : "Nome"}</option>
                  </select>
                </FItem>
                <span style={{ fontSize: 12, color: "var(--bb-text-muted)" }}>Nos Registros Ativos</span>
              </FRow>
              <ChipsBar
                filtros={q.trim() ? { texto: q.trim() } : {}}
                onClear={() => setQ("")}
                onRemove={() => setQ("")}
              />
            </>
          )
        }
        footer={<span style={{ marginLeft: "auto" }}>Exibindo {pluralizar(lista.length, "registro")}</span>}
      >
        {msg && !/erro|fail/i.test(msg) && (
          <div style={{ padding: "8px 12px", fontSize: 12, color: "#2a7a2a", fontWeight: 600 }}>{msg}</div>
        )}
        {tab === "planos" ? (
          <PlanosTree
            planos={lista as Plano[]}
            q={q}
            setQ={setQ}
            selectedId={selectedId}
            setSelectedId={setSelectedId}
            treeOpen={treeOpen}
            setTreeOpen={setTreeOpen}
            onOpen={() => selectedId && podeEditar && setDialog("alterar")}
          />
        ) : tab === "fabricantes" ? (
          <ZebraTable
            columns={[
              { key: "cod", label: "Código", width: 80 },
              { key: "nome", label: "Razão Social" },
              { key: "mod", label: "Modelos", width: 90 },
              { key: "eq", label: "Equipamentos", width: 110 },
              { key: "ativo", label: "Ativo", width: 70 },
            ]}
          >
            {(lista as Named[]).map((f, i) => (
              <tr
                key={f.id}
                id={`cad-row-${f.id}`}
                className={f.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, f.id === selectedId)}
                onClick={() => setSelectedId(f.id)}
                onDoubleClick={() => abrirConsulta(f.id, f.nome)}
              >
                <td style={td}>{String(i + 1).padStart(4, "0")}</td>
                <td style={td}>{f.nome}</td>
                <td style={td}>{f._count?.modelos ?? ""}</td>
                <td style={td}>{f._count?.equipamentos ?? ""}</td>
                <td style={td}>SIM</td>
              </tr>
            ))}
          </ZebraTable>
        ) : tab === "modelos" ? (
          <ZebraTable
            columns={[
              { key: "cod", label: "Código", width: 80 },
              { key: "mod", label: "Modelo" },
              { key: "fab", label: "Fabricante" },
              { key: "eq", label: "Equipamentos", width: 110 },
              { key: "ativo", label: "Ativo", width: 70 },
            ]}
          >
            {(lista as Modelo[]).map((m, i) => (
              <tr
                key={m.id}
                id={`cad-row-${m.id}`}
                className={m.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, m.id === selectedId)}
                onClick={() => setSelectedId(m.id)}
                onDoubleClick={() => abrirDialogo("consultar")}
              >
                <td style={td}>{String(i + 1).padStart(4, "0")}</td>
                <td style={td}>{m.nome}</td>
                <td style={td}>{m.fabricante.nome}</td>
                <td style={td}>{m._count?.equipamentos ?? ""}</td>
                <td style={td}>SIM</td>
              </tr>
            ))}
          </ZebraTable>
        ) : tab === "setores" ? (
          <ZebraTable
            columns={[
              { key: "nome", label: "Setor" },
              { key: "sigla", label: "Sigla", width: 80 },
              { key: "loc", label: "Localizações", width: 120 },
            ]}
          >
            {(lista as Named[]).map((s, i) => (
              <tr
                key={s.id}
                id={`cad-row-${s.id}`}
                className={s.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, s.id === selectedId)}
                onClick={() => setSelectedId(s.id)}
                onDoubleClick={() => podeEditar && setDialog("alterar")}
              >
                <td style={td}>{s.nome}</td>
                <td style={td}>{s.sigla ?? "—"}</td>
                <td style={td}>{s._count?.localizacoes ?? s.localizacoes?.length ?? ""}</td>
              </tr>
            ))}
          </ZebraTable>
        ) : tab === "localizacoes" ? (
          <ZebraTable
            columns={[
              { key: "setor", label: "Setor", width: 220 },
              { key: "nome", label: "Localização" },
              { key: "eq", label: "Equipamentos", width: 110 },
            ]}
          >
            {(lista as Named[]).map((s, i) => (
              <tr
                key={s.id}
                id={`cad-row-${s.id}`}
                className={s.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, s.id === selectedId)}
                onClick={() => setSelectedId(s.id)}
                onDoubleClick={() => podeEditar && setDialog("alterar")}
              >
                <td style={td}>{s.setorArea?.nome || "—"}</td>
                <td style={td}>{s.nome}</td>
                <td style={td}>{s._count?.equipamentos ?? ""}</td>
              </tr>
            ))}
          </ZebraTable>
        ) : (
          <ZebraTable columns={[{ key: "nome", label: "Fornecedor" }]}>
            {(lista as Named[]).map((s, i) => (
              <tr
                key={s.id}
                id={`cad-row-${s.id}`}
                className={s.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, s.id === selectedId)}
                onClick={() => setSelectedId(s.id)}
                onDoubleClick={() => abrirDialogo("consultar")}
              >
                <td style={td}>
                  <Link href={`/fornecedores/${s.id}`} style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>
                    {s.nome}
                  </Link>
                </td>
              </tr>
            ))}
          </ZebraTable>
        )}
        {lista.length === 0 && tab !== "planos" && !carregando && (
          <div style={{ padding: 24, textAlign: "center", color: "var(--bb-text-muted)", fontSize: 13 }}>
            {q.trim() ? "Nenhum resultado para os filtros aplicados." : "Nenhum registro encontrado."}
          </div>
        )}
      </WinScreen>

      {dialog === "novo" && tab === "fabricantes" && (
        <BbDialog
          open
          title={`Novo — ${TITULO[tab]}`}
          onClose={() => setDialog(null)}
          confirmLabel="Adicionar fabricante"
          onConfirm={async () => {
            const form = document.getElementById("cad-novo-fab-form") as HTMLFormElement | null;
            if (!form) return;
            if (!form.reportValidity()) return;
            try {
              await createNamedFromForm("/fabricantes", {}, form);
            } catch (err) {
              setMsg(err instanceof Error ? err.message : "Erro");
            }
          }}
        >
          <form id="cad-novo-fab-form" onSubmit={(e) => e.preventDefault()}>
            <Campo nome="Nome" name="nome" placeholder="Fabricante" />
          </form>
        </BbDialog>
      )}

      {dialog === "novo" && tab !== "fabricantes" && (
        <Overlay onClose={() => setDialog(null)} fixed>
          <WinForm
            title={`Novo — ${TITULO[tab]}`}
            width="min(420px, 96vw)"
            onCancel={() => setDialog(null)}
            showContinuar={false}
            hideSubmit
          >
            {tab === "modelos" && (
              <form onSubmit={(e) => void createNamed("/modelos", {}, e)}>
                <label style={lab}>Fabricante</label>
                <select id="cad-novo-fab" name="fabricanteId" aria-label="Fabricante" style={{ ...fld, width: "100%", marginBottom: 10 }} required defaultValue="">
                  <option value="" disabled>
                    Selecione
                  </option>
                  {fabricantes.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                    </option>
                  ))}
                </select>
                <Campo nome="Modelo" name="nome" placeholder="Ex.: Infusomat Space" />
                <button type="submit" style={saveBtn}>Adicionar modelo</button>
              </form>
            )}
            {tab === "setores" && (
              <form onSubmit={(e) => void createNamed("/setor-areas", {}, e)}>
                <Campo nome="Setor" name="nome" placeholder="Centro Cirúrgico…" />
                <Campo nome="Sigla (TAG)" name="sigla" placeholder="CCI" required={false} />
                <button type="submit" style={saveBtn}>Adicionar setor</button>
              </form>
            )}
            {tab === "localizacoes" && (
              <form onSubmit={(e) => void createNamed("/setores", {}, e)}>
                <label style={lab}>Setor</label>
                <select id="cad-novo-setor" name="setorAreaId" aria-label="Setor" style={{ ...fld, width: "100%", marginBottom: 10 }} defaultValue="">
                  <option value="">Sem setor</option>
                  {setores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
                <Campo nome="Localização" name="nome" placeholder="Sala, quarto…" />
                <button type="submit" style={saveBtn}>Adicionar localização</button>
              </form>
            )}
            {tab === "planos" && (
              <form onSubmit={(e) => void createNamed("/planos-descricao", {}, e)}>
                <Campo nome="Tipo do ativo" name="nome" placeholder="Ventilador Pulmonar" />
                <label style={lab}>Criticidade</label>
                <select id="cad-novo-crit" name="criticidade" aria-label="Criticidade" style={{ ...fld, width: "100%", marginBottom: 10 }} defaultValue="MEDIA">
                  <option value="BAIXA">Baixa</option>
                  <option value="MEDIA">Média</option>
                  <option value="ALTA">Alta</option>
                </select>
                <Campo nome="Vida útil (anos)" name="vidaUtilAnos" type="number" defaultValue="10" />
                <Campo nome="SLA 1º atendimento (h úteis)" name="slaAtendimentoHoras" type="number" placeholder="ex.: 4" required={false} />
                <Campo nome="SLA conclusão (h úteis)" name="slaConclusaoHoras" type="number" placeholder="ex.: 24" required={false} />
                <p style={{ margin: "0 0 10px", fontSize: 12, color: "#555" }}>
                  Horas úteis seg–sex 8h–17h. Sem SLA no tipo, vale a prioridade da OS.
                </p>
                <button type="submit" style={saveBtn}>Adicionar plano</button>
              </form>
            )}
            {tab === "fornecedores" && (
              <form onSubmit={(e) => void createNamed("/fornecedores", {}, e)}>
                <Campo nome="Nome" name="nome" placeholder="Razão social" />
                <Campo nome="CNPJ" name="cnpj" placeholder="00.000.000/0000-00" required={false} />
                <button type="submit" style={saveBtn}>Adicionar fornecedor</button>
              </form>
            )}
          </WinForm>
        </Overlay>
      )}

      {dialog === "consolidar-modelos" && (
        <Overlay onClose={() => setDialog(null)} fixed>
          <ConsolidarCadastroDialog
            kind="modelos"
            onClose={() => setDialog(null)}
            onDone={(texto) => {
              setDialog(null);
              setMsg(texto);
              void reload().catch((e) => setMsg(e instanceof Error ? e.message : "Erro"));
            }}
          />
        </Overlay>
      )}

      {dialog === "consolidar-fabricantes" && (
        <Overlay onClose={() => setDialog(null)} fixed>
          <ConsolidarCadastroDialog
            kind="fabricantes"
            onClose={() => setDialog(null)}
            onDone={(texto) => {
              setDialog(null);
              setMsg(texto);
              void reload().catch((e) => setMsg(e instanceof Error ? e.message : "Erro"));
            }}
          />
        </Overlay>
      )}
      {dialog === "alterar" && selectedPlano && (
        <AlterarPlanoDialog
          plano={selectedPlano}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            void reload().catch((e) => setMsg(e instanceof Error ? e.message : "Erro"));
          }}
        />
      )}
      {dialog === "alterar" && tab === "setores" && selectedId && (
        <Overlay onClose={() => setDialog(null)} fixed>
          <WinForm
            title="Alterar sigla do setor"
            width="min(420px, 96vw)"
            onCancel={() => setDialog(null)}
            showContinuar={false}
            hideSubmit
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void api(`/setor-areas/${selectedId}`, {
                  method: "PATCH",
                  body: JSON.stringify({ sigla: String(fd.get("sigla") || "").trim() || null }),
                })
                  .then(() => {
                    setDialog(null);
                    setMsg("Sigla atualizada");
                    return reload();
                  })
                  .catch((err) => setMsg(err instanceof Error ? err.message : "Erro"));
              }}
            >
              <p style={{ fontSize: 13, margin: "0 0 10px" }}>
                {setores.find((s) => s.id === selectedId)?.nome}
              </p>
              <Campo
                nome="Sigla (TAG)"
                name="sigla"
                placeholder="CCI"
                required={false}
                defaultValue={setores.find((s) => s.id === selectedId)?.sigla ?? ""}
              />
              <button type="submit" style={saveBtn}>Salvar</button>
            </form>
          </WinForm>
        </Overlay>
      )}
      {dialog === "alterar" && tab === "localizacoes" && selectedId && (
        <Overlay onClose={() => setDialog(null)} fixed>
          <WinForm
            title="Alterar setor da localização"
            width="min(420px, 96vw)"
            onCancel={() => setDialog(null)}
            showContinuar={false}
            hideSubmit
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void api(`/setores/${selectedId}`, {
                  method: "PATCH",
                  body: JSON.stringify({ setorAreaId: String(fd.get("setorAreaId") || "") || null }),
                })
                  .then(() => {
                    setDialog(null);
                    setMsg("Setor atualizado");
                    return reload();
                  })
                  .catch((err) => setMsg(err instanceof Error ? err.message : "Erro"));
              }}
            >
              <p style={{ fontSize: 13, margin: "0 0 10px" }}>
                {localizacoes.find((l) => l.id === selectedId)?.nome}
              </p>
              <label style={lab}>Setor</label>
              <select
                id="cad-alt-setor"
                name="setorAreaId"
                aria-label="Setor"
                style={{ ...fld, width: "100%", marginBottom: 10 }}
                defaultValue={localizacoes.find((l) => l.id === selectedId)?.setorArea?.id ?? ""}
              >
                <option value="">Sem setor</option>
                {setores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
              <button type="submit" style={saveBtn}>Salvar</button>
            </form>
          </WinForm>
        </Overlay>
      )}
      {dialog === "consultar" && selectedId && (
        <Overlay onClose={fecharDialogo} fixed>
          <WinForm title={`Consultar — ${selecionado?.nome ?? "registro"}`} width="min(440px, 96vw)" onCancel={fecharDialogo} showContinuar={false} hideSubmit>
            <dl style={{ margin: 0, fontSize: 13 }}>
              {linhasConsulta(tab, {
                fabricantes,
                modelos,
                setores,
                localizacoes,
                planos,
                fornecedores,
                id: selectedId,
              }).map(([k, v]) => (
                <div key={k} style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: 8, padding: "4px 0" }}>
                  <dt style={{ color: "var(--bb-text-muted)" }}>{k}</dt>
                  <dd style={{ margin: 0 }}>{v}</dd>
                </div>
              ))}
            </dl>
          </WinForm>
        </Overlay>
      )}
    </div>
  );
}

function linhasConsulta(
  tab: CadastroTab,
  src: {
    id: string;
    fabricantes: Named[];
    modelos: Modelo[];
    setores: Named[];
    localizacoes: Named[];
    planos: Plano[];
    fornecedores: Named[];
  },
): Array<[string, string]> {
  if (tab === "fabricantes") {
    const f = src.fabricantes.find((x) => x.id === src.id);
    return f ? [["Nome", f.nome], ["Modelos", String(f._count?.modelos ?? "—")], ["Equipamentos", String(f._count?.equipamentos ?? "—")]] : [];
  }
  if (tab === "modelos") {
    const m = src.modelos.find((x) => x.id === src.id);
    return m ? [["Modelo", m.nome], ["Fabricante", m.fabricante.nome], ["Equipamentos", String(m._count?.equipamentos ?? "—")]] : [];
  }
  if (tab === "setores") {
    const s = src.setores.find((x) => x.id === src.id);
    return s ? [["Setor", s.nome], ["Sigla", s.sigla ?? "—"], ["Localizações", String(s._count?.localizacoes ?? s.localizacoes?.length ?? "—")]] : [];
  }
  if (tab === "localizacoes") {
    const l = src.localizacoes.find((x) => x.id === src.id);
    return l ? [["Localização", l.nome], ["Setor", l.setorArea?.nome ?? "—"], ["Equipamentos", String(l._count?.equipamentos ?? "—")]] : [];
  }
  if (tab === "planos") {
    const p = src.planos.find((x) => x.id === src.id);
    return p
      ? [
          ["Tipo", p.nome],
          ["Criticidade", p.criticidade],
          ["Vida útil (anos)", String(p.vidaUtilAnos)],
          ["SLA atendimento (h)", p.slaAtendimentoHoras != null ? String(p.slaAtendimentoHoras) : "—"],
          ["SLA conclusão (h)", p.slaConclusaoHoras != null ? String(p.slaConclusaoHoras) : "—"],
        ]
      : [];
  }
  const fo = src.fornecedores.find((x) => x.id === src.id);
  return fo ? [["Fornecedor", fo.nome]] : [];
}

function PlanosTree({
  planos,
  q,
  setQ,
  selectedId,
  setSelectedId,
  treeOpen,
  setTreeOpen,
  onOpen,
}: {
  planos: Plano[];
  q: string;
  setQ: (v: string) => void;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  treeOpen: boolean;
  setTreeOpen: (v: boolean) => void;
  onOpen: () => void;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr", minHeight: 420 }}>
      <div style={{ borderRight: "1px solid #ccc", padding: 12, background: "#e8e8e8" }}>
        <div style={{ fontSize: 12, marginBottom: 4 }}>Procurar texto:</div>
        <input value={q} onChange={(e) => setQ(e.target.value)} style={{ ...winFld, width: "100%", marginBottom: 8 }} />
        <div style={{ fontSize: 12, marginBottom: 4 }}>No campo:</div>
        <select aria-label="No campo" style={{ ...winFld, width: "100%", marginBottom: 8 }} defaultValue="descricao">
          <option value="descricao">Descrição</option>
        </select>
        <div style={{ fontSize: 12, marginBottom: 4 }}>Filtro:</div>
        <select aria-label="Filtro" style={{ ...winFld, width: "100%", marginBottom: 10 }} defaultValue="todos">
          <option value="todos">Todos</option>
        </select>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" style={saveBtn} onClick={() => undefined}>
            Filtrar
          </button>
          <button type="button" style={saveBtn} onClick={() => setQ("")}>
            Limpar
          </button>
        </div>
      </div>
      <div style={{ padding: "10px 14px", overflow: "auto", background: "white", fontSize: 13 }}>
        <button
          type="button"
          onClick={() => setTreeOpen(!treeOpen)}
          style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 700, fontSize: 13 }}
        >
          {treeOpen ? "▾" : "▸"} PLANO DE DESCRIÇÕES
        </button>
        {treeOpen &&
          planos.map((p, i) => (
            <div
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              onDoubleClick={onOpen}
              style={{
                padding: "4px 8px 4px 22px",
                cursor: "pointer",
                background: p.id === selectedId ? "#cfe8ff" : "transparent",
                display: "flex",
                gap: 8,
              }}
            >
              <span style={{ color: "var(--bb-text-muted)" }} aria-hidden="true">▤</span>
              <span>
                {i + 1} — {p.nome}
                <span style={{ color: "var(--bb-text-muted)", marginLeft: 8, fontSize: 12 }}>
                  {p.criticidade}
                  {p._count?.equipamentos != null ? ` · ${p._count.equipamentos} eq.` : ""}
                </span>
              </span>
            </div>
          ))}
        {planos.length === 0 && (
          <div style={{ padding: 16, color: "#777" }}>Nenhum tipo cadastrado.</div>
        )}
      </div>
    </div>
  );
}

function AlterarPlanoDialog({
  plano,
  onClose,
  onSaved,
}: {
  plano: Plano;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [slaAtendimento, setSlaAtendimento] = useState(plano.slaAtendimentoHoras != null ? String(plano.slaAtendimentoHoras) : "");
  const [slaConclusao, setSlaConclusao] = useState(plano.slaConclusaoHoras != null ? String(plano.slaConclusaoHoras) : "");
  const [criticidade, setCriticidade] = useState(plano.criticidade);
  const [vida, setVida] = useState(String(plano.vidaUtilAnos));
  const [nome, setNome] = useState(plano.nome);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    setBusy(true);
    setErro(null);
    try {
      const atend = Number(slaAtendimento);
      const concl = Number(slaConclusao);
      await api(`/planos-descricao/${plano.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          nome,
          criticidade,
          vidaUtilAnos: Number(vida) || undefined,
          slaAtendimentoHoras: slaAtendimento.trim() && atend > 0 ? atend : null,
          slaConclusaoHoras: slaConclusao.trim() && concl > 0 ? concl : null,
        }),
      });
      onSaved();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Overlay onClose={onClose} fixed>
      <WinForm
        title="Alterar descrição"
        width="min(440px, 96vw)"
        onCancel={onClose}
        busy={busy}
        erro={erro}
        showContinuar={false}
        hideSubmit
        extraRight={
          <button type="button" disabled={busy} style={saveBtn} onClick={() => void salvar()}>
            {busy ? "Salvando…" : "Salvar"}
          </button>
        }
      >
        <label style={lab}>Tipo do ativo</label>
        <input value={nome} onChange={(e) => setNome(e.target.value)} style={{ ...fld, width: "100%", marginBottom: 10 }} />
        <label style={lab}>Criticidade</label>
        <select id="cad-alt-crit" aria-label="Criticidade" value={criticidade} onChange={(e) => setCriticidade(e.target.value)} style={{ ...fld, width: "100%", marginBottom: 10 }}>
          <option value="BAIXA">Baixa</option>
          <option value="MEDIA">Média</option>
          <option value="ALTA">Alta</option>
        </select>
        <label style={lab}>Vida útil (anos)</label>
        <input type="number" min={1} value={vida} onChange={(e) => setVida(e.target.value)} style={{ ...fld, width: "100%", marginBottom: 10 }} />
        <label style={lab}>SLA 1º atendimento (h úteis)</label>
        <input type="number" min={1} value={slaAtendimento} onChange={(e) => setSlaAtendimento(e.target.value)} style={{ ...fld, width: "100%", marginBottom: 10 }} />
        <label style={lab}>SLA conclusão (h úteis)</label>
        <input type="number" min={1} value={slaConclusao} onChange={(e) => setSlaConclusao(e.target.value)} style={{ ...fld, width: "100%", marginBottom: 10 }} />
      </WinForm>
    </Overlay>
  );
}

function Campo({
  nome,
  name,
  placeholder,
  type = "text",
  defaultValue,
  required = true,
}: {
  nome: string;
  name: string;
  placeholder?: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
}) {
  return (
    <>
      <label style={lab}>{nome}</label>
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        defaultValue={defaultValue}
        required={required}
        style={{ ...fld, width: "100%", marginBottom: 10 }}
      />
    </>
  );
}

const lab = { display: "block", fontSize: 12, marginBottom: 4 } as const;
const saveBtn = {
  height: "var(--bb-ctl-h)",
  backgroundColor: "var(--bb-surface)",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius)",
  padding: "0 12px",
  fontSize: "var(--bb-fs-base)",
  fontWeight: 600,
  cursor: "pointer" as const,
  boxSizing: "border-box" as const,
};
