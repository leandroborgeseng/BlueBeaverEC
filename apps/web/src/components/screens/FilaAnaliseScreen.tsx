"use client";

import { useCallback, useEffect, useState } from "react";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { botao, campo, rotulo } from "@/components/procedimentos/estilos";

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
      <h1 style={{ fontSize: 18, margin: "12px 0" }}>Certificados aguardando análise</h1>
      {alerta && (
        <p role="alert" style={{ padding: 12, border: "1px solid var(--aion-danger, #b42318)", background: "oklch(0.97 0.02 25)", color: "oklch(0.32 0.12 25)" }}>
          {alerta}
        </p>
      )}
      {msg && <p>{msg}</p>}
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
            <tr key={item.id} style={{ background: item.id === selId ? "oklch(0.95 0.02 250)" : undefined }}>
              <td>
                <button type="button" className="bb-tbtn" onClick={() => setSelId(item.id)} aria-pressed={item.id === selId}>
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
      {sel && podeAprovar && (
        <form
          style={{ display: "grid", gap: 8, maxWidth: 560, marginTop: 12 }}
          onSubmit={(e) => e.preventDefault()}
        >
          <div>
            <label htmlFor="parecer-analise" style={rotulo}>Parecer</label>
            <textarea id="parecer-analise" value={parecer} onChange={(e) => setParecer(e.target.value)} style={{ ...campo, minHeight: 72 }} />
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={botao("primario")} onClick={() => void agir("aprovar", { parecer }, "Laudo aprovado")}>
              Aprovar
            </button>
            <button type="button" style={botao("perigo")} onClick={() => void agir("reprovar", { parecer }, "Laudo reprovado")}>
              Reprovar
            </button>
          </div>
          <div>
            <label htmlFor="motivo-devolver" style={rotulo}>Motivo da devolução</label>
            <textarea id="motivo-devolver" value={motivo} onChange={(e) => setMotivo(e.target.value)} style={{ ...campo, minHeight: 72 }} />
          </div>
          <button type="button" style={botao("secundario")} onClick={() => void agir("devolver", { motivo }, "Laudo devolvido")}>
            Devolver
          </button>
        </form>
      )}
    </div>
  );
}
