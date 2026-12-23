"use client";

import { useCallback, useEffect, useState } from "react";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api, openBlobAutenticado } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { BbDate } from "@/components/ws/BbDate";

const MSG_D9 = "Quem executou ou finalizou o laudo não pode aprová-lo.";

type Item = {
  id: string;
  numero: string;
  tipo: string;
  osNumero?: number | null;
  procedimentoNome?: string;
  equipamentoTag: string;
  equipamentoNome: string;
  enviadoAnaliseEm?: string | null;
  situacao: string;
  tecnicoUsuarioId?: string | null;
  tecnicoNome?: string | null;
  finalizadoPorId?: string | null;
  finalizadoPorNome?: string | null;
  revisaoNumero?: number | null;
  resultado?: string | null;
};

type FilaResp = { total: number; items: Item[] };

function quando(v?: string | null) {
  if (!v) return "—";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("pt-BR");
}

export default function FilaAnaliseScreen() {
  const me = useSession();
  const podeAprovar = useCan("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const open = useWindowStore((s) => s.open);
  const [itens, setItens] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [selId, setSelId] = useState<string | null>(null);
  const [parecer, setParecer] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tipo, setTipo] = useState("Todos");
  const [procedimento, setProcedimento] = useState("");
  const [tecnico, setTecnico] = useState("Todos");
  const [oficina, setOficina] = useState("Engenharia Clínica");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");

  const carregar = useCallback(async () => {
    const qs = new URLSearchParams();
    if (tipo && tipo !== "Todos") qs.set("tipo", tipo);
    if (procedimento.trim()) qs.set("procedimento", procedimento.trim());
    if (tecnico && tecnico !== "Todos") qs.set("tecnico", tecnico);
    if (oficina.trim()) qs.set("oficina", oficina.trim());
    if (de) qs.set("de", de);
    if (ate) qs.set("ate", ate);
    const data = await api<FilaResp | Item[]>(`/laudos/aguardando-analise?${qs.toString()}`);
    if (Array.isArray(data)) {
      setItens(data);
      setTotal(data.length);
    } else {
      setItens(data.items);
      setTotal(data.total);
    }
  }, [ate, de, oficina, procedimento, tecnico, tipo]);

  useEffect(() => {
    void carregar().catch((e: Error) => setErro(e.message));
  }, [carregar]);

  const sel = itens.find((i) => i.id === selId) ?? null;
  const proprio = Boolean(sel && me && (sel.tecnicoUsuarioId === me.id || sel.finalizadoPorId === me.id));
  const tecnicos = Array.from(
    new Set(itens.map((i) => i.tecnicoNome || i.finalizadoPorNome).filter(Boolean) as string[]),
  ).sort();

  const abrir = useCallback(
    (item: Item, mode: "consultar" | "alterar") => {
      open({
        kind: "laudo",
        title: `Laudo ${item.numero}`,
        payload: { id: item.id },
        mode,
      });
    },
    [open],
  );

  const onF2 = useCallback(() => {
    if (!sel) return;
    const st = useWorkspaceStore.getState();
    const existing = st.windows.find((w) => w.key === `laudo:${sel.id}`);
    if (existing) st.toggleMode(existing.id);
    else abrir(sel, "consultar");
  }, [sel, abrir]);
  useListF2("/laudos/analise", onF2);

  async function agir(path: string, body: unknown, ok: string) {
    if (!sel) return;
    setErro(null);
    setMsg(null);
    try {
      await api(`/laudos/${sel.id}/${path}`, { method: "POST", body: JSON.stringify(body) });
      setMsg(ok);
      setParecer("");
      setMotivo("");
      setSelId(null);
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
    }
  }

  const alerta = erro ?? (proprio ? MSG_D9 : null);

  return (
    <div className="bb-screen">
      <div className="bb-toolbar" role="toolbar" aria-label="Certificados aguardando análise">
        <button type="button" className="bb-tbtn" onClick={() => void carregar().catch((e: Error) => setErro(e.message))}>
          Atualizar
        </button>
        <button type="button" className="bb-tbtn" disabled={!sel} onClick={() => sel && abrir(sel, "consultar")}>
          Consultar
        </button>
        <button type="button" className="bb-tbtn is-alterar" disabled={!sel} title="Alterar Registro (F2)" onClick={() => sel && abrir(sel, "alterar")}>
          Alterar
        </button>
        <span
          style={{
            marginLeft: "auto",
            padding: "4px 10px",
            borderRadius: 3,
            background: "var(--bb-warn-bg, #fef7c3)",
            color: "var(--bb-warn-text, #854d0e)",
            fontSize: 12,
            fontWeight: 600,
          }}
          aria-live="polite"
        >
          {total} aguardando análise
        </span>
      </div>
      <h1 className="bb-screen-title">Certificados aguardando análise</h1>

      <form
        className="bb-filter-bar"
        style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "end", marginBottom: 10 }}
        onSubmit={(e) => {
          e.preventDefault();
          void carregar().catch((err: Error) => setErro(err.message));
        }}
      >
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-tipo">Tipo</label>
          <select id="fila-tipo" className="bb-field" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="Todos">Todos</option>
            <option value="CALIBRACAO">Calibração</option>
            <option value="TSE">TSE</option>
            <option value="PREVENTIVA">Preventiva</option>
            <option value="QUALIFICACAO">Qualificação</option>
            <option value="RECEBIMENTO">Recebimento</option>
          </select>
        </div>
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-proc">Procedimento</label>
          <input id="fila-proc" className="bb-field" value={procedimento} onChange={(e) => setProcedimento(e.target.value)} />
        </div>
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-tec">Técnico</label>
          <select id="fila-tec" className="bb-field" value={tecnico} onChange={(e) => setTecnico(e.target.value)}>
            <option value="Todos">Todos</option>
            {tecnicos.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-oficina">Oficina</label>
          <select id="fila-oficina" className="bb-field" value={oficina} onChange={(e) => setOficina(e.target.value)}>
            <option value="Engenharia Clínica">Engenharia Clínica</option>
            <option value="Todos">Todos</option>
          </select>
        </div>
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-de">Período de</label>
          <BbDate id="fila-de" className="bb-field" value={de} onChange={setDe} />
        </div>
        <div className="bb-field-stack">
          <label className="bb-label" htmlFor="fila-ate">até</label>
          <BbDate id="fila-ate" className="bb-field" value={ate} onChange={setAte} />
        </div>
        <button type="submit" className="bb-btn is-primary">Procurar</button>
      </form>

      {alerta && (
        <p
          role="alert"
          style={{
            margin: "8px 0",
            padding: "8px 10px",
            border: "1px solid var(--bb-danger)",
            background: "var(--bb-danger-bg)",
            color: "var(--bb-danger-text)",
          }}
        >
          {alerta}
        </p>
      )}
      {msg && <p style={{ color: "var(--bb-text)" }}>{msg}</p>}
      <div style={{ overflowX: "auto", maxWidth: "100%" }}>
        <table className="bb-grid-log">
          <thead>
            <tr>
              <th>OS</th>
              <th>Certificado</th>
              <th>Tipo</th>
              <th>Procedimento</th>
              <th>TAG</th>
              <th>Equipamento</th>
              <th>Técnico</th>
              <th>Enviado em</th>
              <th>Resultado calculado</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {itens.length === 0 && (
              <tr>
                <td colSpan={10}>Nenhum laudo aguardando análise.</td>
              </tr>
            )}
            {itens.map((item) => (
              <tr key={item.id} style={{ background: item.id === selId ? "var(--bb-row-hover)" : undefined }}>
                <td>{item.osNumero ?? "—"}</td>
                <td>
                  <button type="button" className="bb-btn" onClick={() => setSelId(item.id)} aria-pressed={item.id === selId}>
                    {item.numero}
                  </button>
                </td>
                <td>{item.tipo}</td>
                <td>{item.procedimentoNome || "—"}</td>
                <td>{item.equipamentoTag}</td>
                <td>{item.equipamentoNome}</td>
                <td>{item.tecnicoNome || item.finalizadoPorNome || "—"}</td>
                <td>{quando(item.enviadoAnaliseEm)}</td>
                <td>
                  <span style={{ color: item.resultado === "REPROVADO" ? "var(--bb-danger-text)" : "var(--bb-success-text)" }}>
                    ● {item.resultado ?? "—"}
                  </span>
                </td>
                <td>{item.situacao}{item.revisaoNumero ? ` · rev. ${item.revisaoNumero}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ fontSize: 12, color: "var(--bb-text-muted)" }}>Exibindo {itens.length} registro{itens.length === 1 ? "" : "s"}</p>
      {sel && podeAprovar && (
        <form
          style={{ display: "grid", gap: 8, maxWidth: 560, marginTop: 12 }}
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="bb-field-stack">
            <label className="bb-label" htmlFor="parecer-analise">Parecer</label>
            <textarea id="parecer-analise" className="bb-field" value={parecer} onChange={(e) => setParecer(e.target.value)} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className="bb-btn is-primary" onClick={() => void agir("aprovar", { parecer }, "Laudo aprovado")}>
              Aprovar
            </button>
            <button type="button" className="bb-btn is-danger" onClick={() => void agir("reprovar", { parecer }, "Laudo reprovado")}>
              Reprovar
            </button>
          </div>
          <div className="bb-field-stack">
            <label className="bb-label" htmlFor="motivo-devolver">Motivo da devolução</label>
            <textarea id="motivo-devolver" className="bb-field" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          </div>
          <button type="button" className="bb-btn" onClick={() => void agir("devolver", { motivo }, "Laudo devolvido")}>
            Devolver
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={() =>
              void openBlobAutenticado(`/laudos/${sel.id}/certificado.pdf?calculos=1`).catch((err) =>
                setErro(err instanceof Error ? err.message : "Erro ao abrir PDF"),
              )
            }
          >
            Abrir prévia do PDF
          </button>
        </form>
      )}
    </div>
  );
}
