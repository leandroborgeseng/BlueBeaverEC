"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { SlaChip } from "@/components/os/SlaChip";
import { labelStatus, labelTipoOS } from "@aion/shared";
import { BbOsLink, BbTagLink } from "@/components/ws/BbEntityLink";
import { useCan, useSession } from "@/lib/session";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { chipsFrom, formatDataBr, gridMove, matchShortcut, parseDataBr, withoutChip } from "@/store/workspace-logic.mjs";
import { BbDate } from "@/components/ws/BbDate";
import { BbFilterActions, BbFilterBar, BbFilterField } from "@/components/ws/BbFilterBar";
import { EstadoDados, contagemOuTraco, type EstadoCarga } from "@/components/ws/tela";
import {
  Badge,
  Btn,
  DataTable,
  Empty,
  Err,
  PageHeader,
  PriorityBar,
  td,
  th,
} from "@/components/ui/aion-ui";

function paraIso(v: string) {
  const t = v.trim();
  if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
  return parseDataBr(t)?.iso ?? "";
}

interface OsRow {
  id: string;
  numero: number;
  codigo: string;
  status: string;
  prioridade: string;
  atrasada: boolean;
  slaLimite?: string | null;
  slaEstourado?: boolean;
  slaMinutosRestantes?: number;
  tipo?: string;
  equipamento?: { tag: string; nome: string } | null;
  responsavel?: { nome: string } | null;
}

interface OsListResponse {
  items: OsRow[];
  total: number;
  page: number;
  pageSize: number;
}

export default function OsListaScreen() {
  const me = useSession();
  const podeAbrirOs = useCan("os", 3);
  const [memOk, setMemOk] = useState(false);
  const [items, setItems] = useState<OsRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [erro, setErro] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [qStatus, setQStatus] = useState("Todas");
  const [qPrio, setQPrio] = useState("Todas");
  const [apenasAtrasadas, setApenasAtrasadas] = useState(false);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [dataErro, setDataErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregouOk, setCarregouOk] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [origemAlerta, setOrigemAlerta] = useState<string | null>(null);
  const open = useWindowStore((s) => s.open);
  const selected = items.find((o) => o.id === selectedId) ?? null;

  const abrir = useCallback(
    (os: OsRow, mode: "consultar" | "alterar") => {
      open({
        kind: "os",
        title: `OS - ${os.codigo}`,
        payload: { numero: os.numero, codigo: os.codigo },
        mode,
        returnFocusId: `os-row-${os.numero}`,
      });
    },
    [open],
  );

  const onF2 = useCallback(() => {
    if (!selected) return;
    const st = useWorkspaceStore.getState();
    const existing = st.windows.find((w) => w.key === `os:${selected.numero}`);
    if (existing) st.toggleMode(existing.id);
    else abrir(selected, "alterar");
  }, [selected, abrir]);
  useListF2("/os", onF2);

  useEffect(() => {
    const numero = Number(new URLSearchParams(window.location.search).get("abrir") ?? "");
    if (!Number.isFinite(numero) || numero <= 0) return;
    open({
      kind: "os",
      title: `OS ${numero}`,
      payload: { numero, codigo: `OS-${String(numero).padStart(5, "0")}` },
    });
  }, [open]);

  const load = useCallback(async (pageOverride?: number) => {
    const currentPage = pageOverride ?? page;
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (qPrio !== "Todas") params.set("prioridade", qPrio);
    if (qStatus === "ATRASADA" || apenasAtrasadas) params.set("atrasada", "1");
    else if (qStatus !== "Todas") params.set("situacao", qStatus);
    const ini = de.trim() ? paraIso(de) : "";
    const fim = ate.trim() ? paraIso(ate) : "";
    if ((de.trim() && !ini) || (ate.trim() && !fim)) {
      setDataErro("Data final anterior à inicial ou fora de DD/MM/AAAA");
      setCarregando(false);
      return;
    }
    if (ini && fim && ini > fim) {
      setDataErro("Data final anterior à inicial");
      setCarregando(false);
      return;
    }
    setDataErro(null);
    if (ini) params.set("de", ini);
    if (fim) params.set("ate", fim);
    params.set("page", String(currentPage));
    params.set("pageSize", String(pageSize));

    setCarregando(true);
    setErro(null);
    try {
      const data = await api<OsListResponse>(`/os?${params.toString()}`);
      setItems(data.items);
      setTotal(data.total);
      setErro(null);
      setCarregouOk(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
      setCarregouOk(false);
      setItems([]);
    } finally {
      setCarregando(false);
    }
  }, [q, qStatus, qPrio, apenasAtrasadas, page, pageSize, de, ate]);

  useEffect(() => {
    if (!me) return;
    const raw = localStorage.getItem(`bbec.lista.v1.${me.id}.${me.estabelecimentoId}.os`);
    if (raw) {
      try {
        const m = JSON.parse(raw) as Record<string, unknown>;
        if (typeof m.q === "string") setQ(m.q);
        if (typeof m.qStatus === "string") setQStatus(m.qStatus);
        if (typeof m.qPrio === "string") setQPrio(m.qPrio);
        if (typeof m.apenasAtrasadas === "boolean") setApenasAtrasadas(m.apenasAtrasadas);
        if (typeof m.de === "string") setDe(paraIso(m.de));
        if (typeof m.ate === "string") setAte(paraIso(m.ate));
        if (typeof m.page === "number") setPage(m.page);
      } catch {
        /* memória ilegível não impede a lista */
      }
    }
    setMemOk(true);
  }, [me]);

  useEffect(() => {
    if (!me || !memOk) return;
    localStorage.setItem(
      `bbec.lista.v1.${me.id}.${me.estabelecimentoId}.os`,
      JSON.stringify({ q, qStatus, qPrio, apenasAtrasadas, de, ate, page }),
    );
  }, [me, memOk, q, qStatus, qPrio, apenasAtrasadas, de, ate, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const alerta = sp.get("alerta");
    if (alerta) setOrigemAlerta(alerta);
    if (sp.get("atrasada") === "1" || sp.get("atrasada") === "true" || alerta === "OS_ATRASADA") {
      setApenasAtrasadas(true);
    }
    const onRefresh = () => void load();
    window.addEventListener("bb-os-atualizada", onRefresh);
    return () => window.removeEventListener("bb-os-atualizada", onRefresh);
  }, [load]);

  function limparFiltros() {
    setQ("");
    setQStatus("Todas");
    setQPrio("Todas");
    setApenasAtrasadas(false);
    setDe("");
    setAte("");
    setOrigemAlerta(null);
    setPage(1);
  }

  function abrirNova() {
    open({
      kind: "os",
      title: "Nova OS",
      key: "os:novo",
      payload: { novo: true },
      mode: "alterar",
    });
  }

  const filtrosAtivos = {
    ...(q.trim() ? { q: q.trim() } : {}),
    ...(qStatus !== "Todas" ? { situacao: qStatus } : {}),
    ...(qPrio !== "Todas" ? { prioridade: qPrio } : {}),
    ...(apenasAtrasadas ? { atrasadas: "sim" } : {}),
    ...(de ? { de: formatDataBr(de) || de } : {}),
    ...(ate ? { ate: formatDataBr(ate) || ate } : {}),
    ...(origemAlerta ? { origem: origemAlerta } : {}),
  };

  function aplicarFiltros() {
    setPage(1);
    void load(1);
  }

  const abertas = items.filter((o) => o.status !== "CONCLUIDA" && o.status !== "CANCELADA").length;
  const atrasadas = items.filter((o) => o.atrasada).length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const estado: EstadoCarga = erro ? "error" : !carregouOk ? "loading" : items.length ? "ready" : "empty";

  return (
    <div className="bb-screen" data-bb-region="conteudo" onKeyDown={(e) => {
      const target = e.target as HTMLElement;
      const inField = target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA";
      if ((e.key === "Enter" || (e.ctrlKey && e.key === "Enter")) && inField) {
        e.preventDefault();
        e.stopPropagation();
        aplicarFiltros();
        return;
      }
      const action = matchShortcut({ key: e.key, alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, inField });
      if (action === "grade-baixo" || action === "grade-cima") {
        e.preventDefault();
        const next = gridMove(items.findIndex((o) => o.id === selectedId), items.length, action);
        if (next >= 0) setSelectedId(items[next].id);
      } else if (action === "grade-alterar" && selected) {
        e.preventDefault();
        abrir(selected, "alterar");
      } else if (action === "grade-consultar" && selected) {
        e.preventDefault();
        abrir(selected, "consultar");
      }
    }}>
      <PageHeader
        title="Ordens de Serviço"
        subtitle={
          <span>
            <strong>{contagemOuTraco(estado, total)}</strong> registro(s) · SLA em horas úteis (seg–sex 8h–17h) ·{" "}
            <strong>{contagemOuTraco(estado, abertas)}</strong> abertas nesta página ·{" "}
            <span style={{ color: atrasadas ? "oklch(0.5 0.17 25)" : undefined, fontWeight: 700 }}>
              {contagemOuTraco(estado, atrasadas)} atrasadas
            </span>
          </span>
        }
        onRefresh={() => void load()}
        secondary={
          podeAbrirOs ? (
            <Btn href="/os/rapida" variant="secondary">
              OS Rápida
            </Btn>
          ) : undefined
        }
        primary={
          podeAbrirOs ? (
            <Btn variant="primary" onClick={abrirNova}>
              Novo
            </Btn>
          ) : undefined
        }
      />
      <div className="bb-toolbar" role="toolbar" aria-label="Ações do registro">
        <button type="button" className="bb-tbtn is-alterar" disabled={!selected} title={selected ? "Alterar Registro (F2)" : "Selecione uma OS na grade"} onClick={() => selected && abrir(selected, "alterar")}>
          Alterar
        </button>
        <button type="button" className="bb-tbtn" disabled={!selected} title={selected ? "Consultar" : "Selecione uma OS na grade"} onClick={() => selected && abrir(selected, "consultar")}>
          Consultar
        </button>
        <button type="button" className="bb-tbtn" disabled={!selected} title={selected ? "Log" : "Selecione uma OS na grade"} onClick={() => selected && open({ kind: "log", title: `Log · ${selected.codigo}`, payload: { ownerKind: "os", ownerId: String(selected.numero) } })}>
          Log
        </button>
        <button type="button" className="bb-tbtn" disabled={!selected} title={selected ? "Propriedades" : "Selecione uma OS na grade"} onClick={() => selected && open({ kind: "propriedades", title: `Propriedades · ${selected.codigo}`, payload: { ownerKind: "os", ownerId: String(selected.numero) } })}>
          Propriedades
        </button>
      </div>

      {dataErro && <Err>{dataErro}</Err>}

      <BbFilterBar aria-label="Filtros de ordens de serviço">
        <BbFilterField label="Busca (nº OS ou equipamento)" htmlFor="os-q" span={3}>
          <input
            id="os-q"
            className="bb-field"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()}
            placeholder="Ex: ZZTESTE, OS, equipamento…"
          />
        </BbFilterField>
        <BbFilterField label="Prioridade" htmlFor="os-prio" span={2}>
          <select id="os-prio" className="bb-field" aria-label="Prioridade" value={qPrio} onChange={(e) => setQPrio(e.target.value)}>
            <option>Todas</option>
            <option value="URGENTE">{labelStatus("URGENTE")}</option>
            <option value="ALTA">{labelStatus("ALTA")}</option>
            <option value="MEDIA">{labelStatus("MEDIA")}</option>
            <option value="BAIXA">{labelStatus("BAIXA")}</option>
          </select>
        </BbFilterField>
        <BbFilterField label="Situação" htmlFor="os-sit" span={2}>
          <select id="os-sit" className="bb-field" aria-label="Situação" value={qStatus} onChange={(e) => setQStatus(e.target.value)}>
            <option>Todas</option>
            <option value="NAO_ATRIBUIDA">{labelStatus("NAO_ATRIBUIDA")}</option>
            <option value="ABERTA">{labelStatus("ABERTA")}</option>
            <option value="EM_ANDAMENTO">{labelStatus("EM_ANDAMENTO")}</option>
            <option value="AGUARDANDO">{labelStatus("AGUARDANDO")}</option>
            <option value="ATRASADA">{labelStatus("ATRASADA")}</option>
            <option value="CONCLUIDA">{labelStatus("CONCLUIDA")}</option>
          </select>
        </BbFilterField>
        <BbFilterField label="Só atrasadas" htmlFor="os-atrasadas" span={2}>
          <label htmlFor="os-atrasadas" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, height: "var(--bb-ctl-h)" }}>
            <input
              id="os-atrasadas"
              type="checkbox"
              checked={apenasAtrasadas}
              onChange={(e) => setApenasAtrasadas(e.target.checked)}
            />
            Só atrasadas
          </label>
        </BbFilterField>
        <BbFilterField label="Abertura de" htmlFor="os-de" span={2}>
          <BbDate id="os-de" aria-label="Abertura de" value={de} onChange={setDe} style={{ width: "100%" }} />
        </BbFilterField>
        <BbFilterField label="até" htmlFor="os-ate" span={2}>
          <BbDate id="os-ate" aria-label="Abertura até" value={ate} onChange={setAte} style={{ width: "100%" }} />
        </BbFilterField>
        <BbFilterActions>
          <button type="button" className="bb-btn is-primary" onClick={aplicarFiltros}>
            Filtrar
          </button>
          <button type="button" className="bb-btn" onClick={limparFiltros}>
            Limpar
          </button>
        </BbFilterActions>
      </BbFilterBar>
      <div className="bb-chips" role="group" aria-label="Filtros aplicados">
        {chipsFrom(filtrosAtivos).map((chip) => (
          <span key={chip.key} className="bb-chip">
            {chip.key === "origem" ? `Origem: alerta ${chip.value}` : `${chip.key}: ${chip.value}`}
            <button
              type="button"
              aria-label={`Remover filtro ${chip.key}`}
              onClick={() => {
                const next = withoutChip(filtrosAtivos, chip.key);
                if (!("q" in next)) setQ("");
                if (!("situacao" in next)) setQStatus("Todas");
                if (!("prioridade" in next)) setQPrio("Todas");
                if (!("atrasadas" in next)) setApenasAtrasadas(false);
                if (!("de" in next)) setDe("");
                if (!("ate" in next)) setAte("");
                if (!("origem" in next)) setOrigemAlerta(null);
              }}
            >
              ×
            </button>
          </span>
        ))}
        {chipsFrom(filtrosAtivos).length > 0 && (
          <button type="button" className="bb-btn" onClick={limparFiltros}>Limpar</button>
        )}
      </div>

      <div style={{ fontSize: 13, fontWeight: 600, color: "oklch(0.5 0.02 250)", margin: "0 0 10px" }}>
        {contagemOuTraco(estado, total)} resultado(s) · página {page} de {estado === "ready" || estado === "empty" ? totalPages : "—"}
      </div>

      {estado === "loading" || estado === "error" ? (
        <EstadoDados estado={estado} erro={erro} onRetry={() => void load()} textoErro="Não foi possível carregar as OS." linhas={8} />
      ) : (
      <DataTable>
        <thead>
          <tr>
            <th style={th}>OS</th>
            <th style={th}>Tipo</th>
            <th style={th}>Equipamento</th>
            <th style={th}>Prioridade</th>
            <th style={th}>SLA</th>
            <th style={th}>Situação</th>
            <th style={th}>Responsável</th>
          </tr>
        </thead>
        <tbody>
          {items.map((os) => (
            <tr
              key={os.id}
              id={`os-row-${os.numero}`}
              tabIndex={0}
              className={selectedId === os.id ? "is-sel" : undefined}
              onClick={() => setSelectedId(os.id)}
              onDoubleClick={() => abrir(os, "alterar")}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  abrir(os, "alterar");
                }
              }}
              style={{ cursor: "pointer" }}
            >
              <td style={{ ...td, whiteSpace: "nowrap" }}>
                <PriorityBar prioridade={os.prioridade} />
                <BbOsLink
                  codigo={os.codigo}
                  onClick={(e) => {
                    e.stopPropagation();
                    abrir(os, "alterar");
                  }}
                />
              </td>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{labelTipoOS(os.tipo)}</td>
              <td style={td}>
                <div style={{ fontWeight: 600 }}>{os.equipamento?.nome ?? "Chamado do setor"}</div>
                <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>
                  {os.equipamento?.tag ? (
                    <BbTagLink
                      tag={os.equipamento.tag}
                      onClick={(e) => {
                        e.stopPropagation();
                        open({ kind: "equipamento", title: os.equipamento!.tag, payload: { tag: os.equipamento!.tag } });
                      }}
                    />
                  ) : (
                    "—"
                  )}
                </div>
              </td>
              <td style={td}>
                <Badge tone={os.prioridade}>{labelStatus(os.prioridade)}</Badge>
              </td>
              <td style={td}>
                <SlaChip slaLimite={os.slaLimite} slaEstourado={os.slaEstourado} status={os.status} />
              </td>
              <td style={td}>
                <Badge tone={os.atrasada ? "ATRASADA" : os.status}>
                    {os.atrasada ? labelStatus("ATRASADA") : labelStatus(os.status)}
                </Badge>
              </td>
              <td style={td}>{os.responsavel?.nome ?? "—"}</td>
            </tr>
          ))}
          {estado === "empty" && (
            <tr>
              <td colSpan={7}>
                <Empty text={q || qStatus !== "Todas" || qPrio !== "Todas" || apenasAtrasadas ? "Nenhum resultado para os filtros aplicados." : "Nenhum registro encontrado."} />
              </td>
            </tr>
          )}
        </tbody>
      </DataTable>
      )}

      {totalPages > 1 && carregouOk && (
        <div style={{ display: "flex", gap: 8, marginTop: 12, alignItems: "center" }}>
          <Btn variant="ghost" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Anterior
          </Btn>
          <span style={{ fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
            Página {page} / {totalPages}
          </span>
          <Btn variant="ghost" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Próxima
          </Btn>
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 18,
          marginTop: 12,
          fontSize: 12,
          color: "oklch(0.5 0.02 250)",
        }}
      >
        <span>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "oklch(0.55 0.18 25)", marginRight: 6 }} />
          Alta — atendimento imediato
        </span>
        <span>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "oklch(0.75 0.14 85)", marginRight: 6 }} />
          Média — atendimento padrão
        </span>
        <span>
          <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, background: "oklch(0.75 0.01 250)", marginRight: 6 }} />
          Baixa — sem urgência
        </span>
      </div>
    </div>
  );
}
