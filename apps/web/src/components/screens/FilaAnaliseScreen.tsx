"use client";

import { useCallback, useEffect, useState } from "react";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";

const MSG_D9 = "Quem executou ou finalizou o laudo não pode aprová-lo.";

type Item = {
  id: string;
  numero: string;
  tipo: string;
  equipamentoTag: string;
  equipamentoNome: string;
  enviadoAnaliseEm?: string | null;
  situacao: string;
  tecnicoUsuarioId?: string | null;
  finalizadoPorId?: string | null;
  finalizadoPorNome?: string | null;
  revisaoNumero?: number | null;
};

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
  const [selId, setSelId] = useState<string | null>(null);
  const [parecer, setParecer] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const rows = await api<Item[]>("/laudos/aguardando-analise");
    setItens(rows);
  }, []);

  useEffect(() => {
    void carregar().catch((e: Error) => setErro(e.message));
  }, [carregar]);

  const sel = itens.find((i) => i.id === selId) ?? null;
  const proprio = Boolean(sel && me && (sel.tecnicoUsuarioId === me.id || sel.finalizadoPorId === me.id));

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
      </div>
      <h1 className="bb-screen-title">Certificados aguardando análise</h1>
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
              <th>Número</th>
              <th>Equipamento</th>
              <th>Enviado</th>
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {itens.length === 0 && (
              <tr>
                <td colSpan={4}>Nenhum laudo aguardando análise.</td>
              </tr>
            )}
            {itens.map((item) => (
              <tr key={item.id} style={{ background: item.id === selId ? "var(--bb-row-hover)" : undefined }}>
                <td>
                  <button type="button" className="bb-btn" onClick={() => setSelId(item.id)} aria-pressed={item.id === selId}>
                    {item.numero}
                  </button>
                </td>
                <td>{item.equipamentoTag} {item.equipamentoNome}</td>
                <td>{quando(item.enviadoAnaliseEm)}</td>
                <td>{item.situacao}{item.revisaoNumero ? ` · rev. ${item.revisaoNumero}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
        </form>
      )}
    </div>
  );
}
