"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { labelStatus, PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { podeProgramar } from "@/components/planos/programa";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { chipsFrom, gridMove, matchShortcut } from "@/store/workspace-logic.mjs";
import { BbDate } from "@/components/ws/BbDate";
import { BbFilterActions, BbFilterBar, BbFilterField } from "@/components/ws/BbFilterBar";
import { EstadoDados, estadoDe } from "@/components/ws/tela";
import { StatusPill } from "@/components/ws/StatusPill";
import {
  Btn,
  DataTable,
  Empty,
  Err,
  PageHeader,
  Panel,
  fieldStyle,
  td,
  th,
} from "@/components/ui/aion-ui";

type PlanoLinha = {
  id: string;
  codigo: number;
  descricao: string;
  oficina: string;
  abrangencia: string;
  status: string;
  periodicidade: string;
  itens: number;
  responsavel: string | null;
  vinculado: boolean;
};

type ItemCob = {
  id: string;
  codigo: string;
  nSerie: string;
  descricao: string;
  setorAtual: string;
  proximaData: string | null;
  procedimento?: { id: string; nome: string } | null;
  procedimentoId?: string | null;
  osAberta?: { numero: number; codigo: string | null; status: string } | null;
  situacao: string;
  legado?: { id: string; tipo: string; proximaData: string | null } | null;
};

type PlanoDetalhe = PlanoLinha & {
  parametroProxima: string;
  responsavel?: { nome?: string } | string | null;
  itens: ItemCob[];
};

const input = { ...fieldStyle, minWidth: 0, width: "100%" };

function nomeDe(v: unknown) {
  if (v && typeof v === "object" && "nome" in v) return String((v as { nome?: string }).nome ?? "Sem responsável");
  if (typeof v === "string" && v.trim()) return v;
  return "Sem responsável";
}

export default function PlanosManutencaoScreen() {
  const me = useSession();
  const podeAdministrar = useCan("os", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const programa = podeProgramar(me?.perfil) && podeAdministrar;
  const [q, setQ] = useState("");
  const [em, setEm] = useState("descricao");
  const [tag, setTag] = useState("");
  const [patrimonio, setPatrimonio] = useState("");
  const [nSerie, setNSerie] = useState("");
  const [modelo, setModelo] = useState("");
  const [oficina, setOficina] = useState("");
  const [abrangencia, setAbrangencia] = useState("");
  const [exibir, setExibir] = useState("");
  const [situacao, setSituacao] = useState("");
  const [semResponsavel, setSemResponsavel] = useState(false);
  const [items, setItems] = useState<PlanoLinha[]>([]);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [carregouOk, setCarregouOk] = useState(false);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<PlanoDetalhe | null>(null);
  const [aba, setAba] = useState<"cobertura" | "modelo" | "ocorrencias" | "log">("cobertura");
  const [extra, setExtra] = useState<unknown>(null);
  const [aviso, setAviso] = useState("");
  const open = useWindowStore((s) => s.open);

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (em) p.set("em", em);
    if (tag) p.set("tag", tag);
    if (patrimonio) p.set("patrimonio", patrimonio);
    if (nSerie) p.set("nSerie", nSerie);
    if (modelo) p.set("modelo", modelo);
    if (oficina) p.set("oficina", oficina);
    if (abrangencia) p.set("abrangencia", abrangencia);
    if (exibir) p.set("exibir", exibir);
    if (situacao) p.set("situacao", situacao);
    if (semResponsavel) p.set("semResponsavel", "1");
    return p.toString();
  }, [q, em, tag, patrimonio, nSerie, modelo, oficina, abrangencia, exibir, situacao, semResponsavel]);

  useEffect(() => {
    const t = setTimeout(() => {
      setCarregando(true);
      setErroLista(null);
      api<{ items: PlanoLinha[] }>(`/planos-manutencao?${params}`)
        .then((r) => {
          setItems(r.items);
          setCarregouOk(true);
        })
        .catch((e: Error) => {
          setItems([]);
          setCarregouOk(false);
          setErroLista(e.message);
        })
        .finally(() => setCarregando(false));
    }, 200);
    return () => clearTimeout(t);
  }, [params, reload]);

  useEffect(() => {
    if (!sel) {
      setDetalhe(null);
      return;
    }
    api<PlanoDetalhe>(`/planos-manutencao/${sel}`)
      .then(setDetalhe)
      .catch((e: Error) => setErro(e.message));
  }, [sel]);

  useEffect(() => {
    if (!sel) return;
    const path =
      aba === "modelo"
        ? `/planos-manutencao/${sel}/cobertura-modelos`
        : aba === "ocorrencias"
          ? `/planos-manutencao/${sel}/ocorrencias`
          : aba === "log"
            ? `/planos-manutencao/${sel}/log`
            : "";
    if (!path) {
      setExtra(null);
      return;
    }
    api(path).then(setExtra).catch((e: Error) => setErro(e.message));
  }, [aba, sel]);

  const grupos = useMemo(() => {
    const map = new Map<string, PlanoLinha[]>();
    for (const p of items) {
      const k = p.oficina || "Sem oficina";
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return [...map.entries()];
  }, [items]);

  const estadoLista = estadoDe(!carregouOk, erroLista, items.length === 0);
  const selecionado = items.find((p) => p.id === sel) ?? null;
  const abrirPlano = useCallback(
    (plano: PlanoLinha, mode: "consultar" | "alterar") => {
      open({
        kind: "plano",
        title: `Plano ${plano.codigo}`,
        payload: { id: plano.id, codigo: plano.codigo },
        mode,
        returnFocusId: `plano-row-${plano.id}`,
      });
    },
    [open],
  );
  const onF2 = useCallback(() => {
    if (!selecionado) return;
    const st = useWorkspaceStore.getState();
    const existing = st.windows.find((w) => w.key === `plano:${selecionado.id}`);
    if (existing) st.toggleMode(existing.id);
    else abrirPlano(selecionado, "alterar");
  }, [selecionado, abrirPlano]);
  useListF2("/gestao/planos-manutencao", onF2);

  async function acao(path: string, body?: unknown, method = "POST") {
    setAviso("");
    try {
      await api(`/planos-manutencao/${sel}${path}`, { method, body: body ? JSON.stringify(body) : undefined });
      if (path === "" && method === "DELETE") {
        setSel(null);
      }
      const lista = await api<{ items: PlanoLinha[] }>(`/planos-manutencao?${params}`);
      setItems(lista.items);
      if (sel && method !== "DELETE") setDetalhe(await api<PlanoDetalhe>(`/planos-manutencao/${sel}`));
    } catch (e) {
      const err = e as Error & { body?: { message?: string; requerConfirmacao?: boolean } };
      if (err.body?.requerConfirmacao && path === "/status") {
        const ok = window.confirm(err.body.message ?? "Aplicar aos planos vinculados?");
        if (ok && body && typeof body === "object") {
          await acao(path, { ...body, aplicarVinculados: true }, method);
        }
        return;
      }
      setErro(err.message);
    }
  }

  return (
    <div className="bb-screen">
      <div className="bb-toolbar" role="toolbar" aria-label="Planos de Manutenção">
        {programa && (
          <button
            type="button"
            className="bb-tbtn is-novo"
            title="Novo"
            onClick={() =>
              open({
                kind: "plano",
                title: "Novo plano",
                key: "plano:novo",
                payload: { id: "novo" },
                mode: "alterar",
              })
            }
          >
            Novo
          </button>
        )}
        <button type="button" className="bb-tbtn is-alterar" disabled={!selecionado} title={selecionado ? "Alterar Registro (F2)" : "Selecione um plano na grade"} onClick={() => selecionado && abrirPlano(selecionado, "alterar")}>
          Alterar
        </button>
        <button type="button" className="bb-tbtn" disabled={!selecionado} title={selecionado ? "Consultar" : "Selecione um plano na grade"} onClick={() => selecionado && abrirPlano(selecionado, "consultar")}>
          Consultar
        </button>
        <button
          type="button"
          className="bb-tbtn"
          disabled={!selecionado}
          title={selecionado ? "Log" : "Selecione um plano na grade"}
          onClick={() =>
            selecionado &&
            open({
              kind: "log",
              title: `Log · Plano ${selecionado.codigo}`,
              payload: { ownerKind: "plano", ownerId: selecionado.id },
            })
          }
        >
          Log
        </button>
        <button
          type="button"
          className="bb-tbtn"
          disabled={!selecionado}
          title={selecionado ? "Propriedades" : "Selecione um plano na grade"}
          onClick={() =>
            selecionado &&
            open({
              kind: "propriedades",
              title: `Propriedades · Plano ${selecionado.codigo}`,
              payload: { ownerKind: "plano", ownerId: selecionado.id },
            })
          }
        >
          Propriedades
        </button>
      </div>
      <PageHeader
        title="Planos de Manutenção"
        subtitle="Preventivas, calibração e ronda. Os planos por equipamento do cronograma continuam onde estão."
        secondary={
          <>
            <Btn href="/gestao/planos-manutencao/planejamento" variant="secondary">Planejamento</Btn>
            <Btn href="/gestao/planos-manutencao/planejamento?aba=cronograma" variant="secondary">Cronograma</Btn>
            <Btn href="/gestao/planos-manutencao/previsto-realizado" variant="secondary">Previsto × realizado</Btn>
            <Btn href="/gestao/planos-manutencao/previstas" variant="ghost">Previstas</Btn>
          </>
        }
        primary={
          programa ? (
            <Btn
              onClick={() =>
                open({
                  kind: "plano",
                  title: "Novo plano",
                  key: "plano:novo",
                  payload: { id: "novo" },
                  mode: "alterar",
                })
              }
            >
              Novo plano
            </Btn>
          ) : undefined
        }
      />
      {erro && <Err>{erro}</Err>}
      {aviso && <p style={{ color: "var(--aion-warning)" }}>{aviso}</p>}
      <BbFilterBar aria-label="Filtros de planos de manutenção">
        <BbFilterField label="Buscar" htmlFor="pm-q" span={3}>
          <input id="pm-q" className="bb-field" value={q} onChange={(e) => setQ(e.target.value)} style={input} placeholder="Ex.: preventiva monitores" />
        </BbFilterField>
        <BbFilterField label="em" htmlFor="pm-em" span={2}>
          <select id="pm-em" className="bb-field" aria-label="Campo de busca" value={em} onChange={(e) => setEm(e.target.value)} style={input}>
            <option value="descricao">Descrição</option>
            <option value="oficina">Oficina</option>
            <option value="equipamento">Equipamento</option>
            <option value="setor">Setor</option>
            <option value="responsavel">Responsável</option>
          </select>
        </BbFilterField>
        <BbFilterField label="TAG" htmlFor="pm-tag" span={2}>
          <input id="pm-tag" className="bb-field" aria-label="TAG" value={tag} onChange={(e) => setTag(e.target.value)} style={input} placeholder="Ex.: ZZ-0001" />
        </BbFilterField>
        <BbFilterField label="Patrimônio" htmlFor="pm-pat" span={2}>
          <input id="pm-pat" className="bb-field" aria-label="Patrimônio" value={patrimonio} onChange={(e) => setPatrimonio(e.target.value)} style={input} placeholder="Ex.: 45021" />
        </BbFilterField>
        <BbFilterField label="Nº série" htmlFor="pm-serie" span={2}>
          <input id="pm-serie" className="bb-field" aria-label="Número de série" value={nSerie} onChange={(e) => setNSerie(e.target.value)} style={input} placeholder="Ex.: SN-1000" />
        </BbFilterField>
        <BbFilterField label="Modelo" htmlFor="pm-modelo" span={3}>
          <input id="pm-modelo" className="bb-field" aria-label="Modelo" value={modelo} onChange={(e) => setModelo(e.target.value)} style={input} placeholder="Ex.: Multiparamétrico" />
        </BbFilterField>
        <BbFilterField label="Oficina" htmlFor="pm-oficina" span={3}>
          <input id="pm-oficina" className="bb-field" aria-label="Oficina" value={oficina} onChange={(e) => setOficina(e.target.value)} style={input} placeholder="Ex.: Oficina Central" />
        </BbFilterField>
        <BbFilterField label="Abrangência" htmlFor="pm-abr" span={2}>
          <select id="pm-abr" className="bb-field" aria-label="Abrangência" value={abrangencia} onChange={(e) => setAbrangencia(e.target.value)} style={input}>
            <option value="">Todas</option>
            <option value="EQUIPAMENTOS">Equipamentos</option>
            <option value="SETORES">Setores</option>
            <option value="RONDA">Ronda</option>
          </select>
        </BbFilterField>
        <BbFilterField label="Exibir" htmlFor="pm-exibir" span={2}>
          <select id="pm-exibir" className="bb-field" aria-label="Exibir" value={exibir} onChange={(e) => setExibir(e.target.value)} style={input}>
            <option value="">Todos</option>
            <option value="vinculados">Vinculados</option>
            <option value="nao-vinculados">Não vinculados</option>
          </select>
        </BbFilterField>
        <BbFilterField label="Situação" htmlFor="pm-sit" span={2}>
          <select id="pm-sit" className="bb-field" aria-label="Situação" value={situacao} onChange={(e) => setSituacao(e.target.value)} style={input}>
            <option value="">Ativos e pausados</option>
            <option value="todos">Todos</option>
            <option value="inativos">Só inativos</option>
          </select>
        </BbFilterField>
        <label className="bb-span-2" style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, minHeight: "var(--bb-ctl-h)" }}>
          <input type="checkbox" checked={semResponsavel} onChange={(e) => setSemResponsavel(e.target.checked)} />
          Sem responsável
        </label>
        <BbFilterActions>
          <button type="button" className="bb-btn" onClick={() => setReload((n) => n + 1)}>
            Filtrar
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={() => {
              setQ("");
              setTag("");
              setPatrimonio("");
              setNSerie("");
              setModelo("");
              setOficina("");
              setAbrangencia("");
              setExibir("");
              setSituacao("");
              setSemResponsavel(false);
            }}
          >
            Limpar
          </button>
        </BbFilterActions>
      </BbFilterBar>
      <div className="bb-chips">
        {chipsFrom({ q, tag, patrimonio, nSerie, modelo, oficina, abrangencia, exibir, situacao, semResponsavel: semResponsavel ? "sim" : "" }).map((chip) => (
          <span key={chip.key} className="bb-chip">
            {chip.key}: {chip.value}
            <button
              type="button"
              aria-label={`Remover filtro ${chip.key}`}
              onClick={() => {
                if (chip.key === "q") setQ("");
                if (chip.key === "tag") setTag("");
                if (chip.key === "patrimonio") setPatrimonio("");
                if (chip.key === "nSerie") setNSerie("");
                if (chip.key === "modelo") setModelo("");
                if (chip.key === "oficina") setOficina("");
                if (chip.key === "abrangencia") setAbrangencia("");
                if (chip.key === "exibir") setExibir("");
                if (chip.key === "situacao") setSituacao("");
                if (chip.key === "semResponsavel") setSemResponsavel(false);
              }}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) minmax(320px, 1.3fr)", gap: 16 }}>
        <div
          onKeyDown={(e) => {
            if (e.defaultPrevented) return;
            const target = e.target as HTMLElement;
            const inField = target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA";
            const action = matchShortcut({ key: e.key, alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, inField });
            if (action === "grade-baixo" || action === "grade-cima") {
              e.preventDefault();
              const next = gridMove(items.findIndex((p) => p.id === sel), items.length, action);
              if (next >= 0) setSel(items[next].id);
            } else if (action === "grade-alterar" && selecionado) {
              e.preventDefault();
              abrirPlano(selecionado, "alterar");
            } else if (action === "grade-consultar" && selecionado) {
              e.preventDefault();
              abrirPlano(selecionado, "consultar");
            }
          }}
        >
          {estadoLista !== "ready" && (
            <EstadoDados
              estado={estadoLista}
              erro={erroLista}
              onRetry={() => setReload((n) => n + 1)}
              textoErro="Não foi possível carregar Planos de Manutenção."
              textoVazio="Nenhum plano com esses filtros."
            />
          )}
          {estadoLista === "ready" && grupos.map(([oficinaNome, planos]) => (
            <details key={oficinaNome} open style={{ marginBottom: 8 }}>
              <summary style={{ fontWeight: 700, cursor: "pointer" }}>{oficinaNome}</summary>
              <DataTable>
                <thead>
                  <tr>
                    <th style={th}>Código</th>
                    <th style={th}>Descrição</th>
                    <th style={th}>Per.</th>
                    <th style={th}>Itens</th>
                    <th style={th}>Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {planos.map((p) => (
                    <tr
                      key={p.id}
                      id={`plano-row-${p.id}`}
                      tabIndex={0}
                      className={sel === p.id ? "is-sel" : undefined}
                      onClick={() => setSel(p.id)}
                      onDoubleClick={() => abrirPlano(p, "alterar")}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          abrirPlano(p, "alterar");
                        }
                      }}
                      style={{ cursor: "pointer" }}
                    >
                      <td style={td}>{p.codigo}{p.vinculado ? " · vinc." : ""}</td>
                      <td style={td}>{p.descricao}</td>
                      <td style={td}>{p.periodicidade}</td>
                      <td style={td}>{p.itens}</td>
                      <td style={td}><StatusPill value={p.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            </details>
          ))}
        </div>

        <Panel title={detalhe ? `${detalhe.codigo} · ${detalhe.descricao}` : "Painel do plano"}>
          {!detalhe && <Empty text="Selecione um plano." />}
          {detalhe && (
            <div>
              <p style={{ marginTop: 0 }}>
                {detalhe.periodicidade} · {detalhe.parametroProxima} · {nomeDe(detalhe.responsavel)} · {labelStatus(detalhe.status)}
              </p>
              {programa && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
                  <Btn size="sm" variant="secondary" onClick={() => detalhe && abrirPlano(detalhe, "alterar")}>Alterar</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => void acao("/duplicar")}>Duplicar</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => void acao("/status", { status: detalhe.status === "PAUSADO" ? "ATIVO" : "PAUSADO" })}>
                    {detalhe.status === "PAUSADO" ? "Reativar" : "Pausar"}
                  </Btn>
                  <Btn size="sm" variant="ghost" onClick={() => void acao("/status", { status: detalhe.status === "INATIVO" ? "ATIVO" : "INATIVO" })}>
                    {detalhe.status === "INATIVO" ? "Ativar" : "Desativar"}
                  </Btn>
                  <Btn size="sm" variant="danger" onClick={() => window.confirm("Excluir este plano? Só é possível se ele nunca gerou OS.") && void acao("", undefined, "DELETE")}>Excluir</Btn>
                  <Btn size="sm" variant="ghost" onClick={() => setAba("log")}>Log</Btn>
                </div>
              )}
              <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                {(["cobertura", "modelo", "ocorrencias", "log"] as const).map((k) => (
                  <Btn key={k} size="sm" variant={aba === k ? "secondary" : "ghost"} onClick={() => setAba(k)}>
                    {k === "cobertura" ? "Cobertura" : k === "modelo" ? "Cobertura por modelo" : k === "ocorrencias" ? "Ocorrências" : "Log"}
                  </Btn>
                ))}
              </div>
              {aba === "cobertura" && (
                <DataTable>
                  <thead>
                    <tr>
                      <th style={th}>Código</th>
                      <th style={th}>Nº série</th>
                      <th style={th}>Descrição</th>
                      <th style={th}>Setor</th>
                      <th style={th}>Procedimento</th>
                      <th style={th}>Próxima data</th>
                      <th style={th}>OS</th>
                      <th style={th}>Situação</th>
                      {programa && <th style={th}></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {detalhe.itens.length === 0 && (
                      <tr><td style={td} colSpan={9}><Empty text="Nenhum item na cobertura." /></td></tr>
                    )}
                    {detalhe.itens.map((i) => (
                      <tr key={i.id}>
                        <td style={td}>{i.codigo}</td>
                        <td style={td}>{i.nSerie}</td>
                        <td style={td}>{i.descricao}</td>
                        <td style={td}>{i.setorAtual}</td>
                        <td style={td}>{i.procedimento?.nome ?? "—"}</td>
                        <td style={td}>
                          {programa ? (
                            <BbDate
                              aria-label={`Próxima data de ${i.codigo}`}
                              value={(i.proximaData ?? "").slice(0, 10)}
                              onChange={(iso) => {
                                const atual = (i.proximaData ?? "").slice(0, 10);
                                if (iso && iso !== atual) {
                                  void api(`/planos-manutencao/${detalhe.id}/itens/${i.id}`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ proximaData: iso }),
                                  }).then(() => setSel(detalhe.id));
                                }
                              }}
                            />
                          ) : (
                            i.proximaData ?? "—"
                          )}
                        </td>
                        <td style={td}>{i.osAberta ? <a href={`/os?abrir=${i.osAberta.numero}`}>{i.osAberta.codigo ?? i.osAberta.numero}</a> : "—"}</td>
                        <td style={td}><StatusPill value={i.situacao} /></td>
                        {programa && (
                          <td style={td}>
                            <Btn size="sm" variant="ghost" onClick={() => void api(`/planos-manutencao/${detalhe.id}/itens/${i.id}/antecipar`, { method: "POST" }).then(() => setSel(detalhe.id)).catch((e: Error) => setErro(e.message))}>Antecipar</Btn>
                            {i.legado && (
                              <Btn size="sm" variant="secondary" onClick={() => void api(`/planos-manutencao/${detalhe.id}/itens/${i.id}/vincular-legado`, { method: "POST" }).then(() => setSel(detalhe.id))}>Vincular plano legado</Btn>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
              {aba !== "cobertura" && (
                <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{JSON.stringify(extra, null, 2)}</pre>
              )}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
