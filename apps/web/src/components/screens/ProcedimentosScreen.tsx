"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { PERMISSAO_NIVEL, temPermissaoEspecial } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { ArvoreProcedimentos, acharProcedimento, type NoProcedimento } from "@/components/laudos/ArvoreProcedimentos";
import { ajuda, botao, campo, grade, rotulo } from "@/components/procedimentos/estilos";

const TIPOS = [
  ["CALIBRACAO", "Calibração"],
  ["PREVENTIVA", "Preventiva"],
  ["TSE", "TSE"],
  ["RECEBIMENTO", "Recebimento"],
  ["QUALIFICACAO", "Qualificação"],
];

export default function ProcedimentosScreen() {
  const sessao = useSession();
  const podeEditar = useCan("laudos", PERMISSAO_NIVEL.EDICAO);
  const podeAprovar = useCan("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const podePublicar = temPermissaoEspecial(sessao?.permissoesEspeciais, "procedimento.publicar");
  const open = useWindowStore((s) => s.open);
  const [nos, setNos] = useState<NoProcedimento[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [somente, setSomente] = useState(false);
  const [situacao, setSituacao] = useState("ATIVO");
  const [novo, setNovo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (somente) p.set("somenteNaoPublicados", "1");
    if (situacao) p.set("situacao", situacao);
    const r = await api<{ procedimentos: NoProcedimento[] }>(`/procedimentos-laudo/arvore?${p.toString()}`);
    setNos(r.procedimentos);
  }, [q, somente, situacao]);

  useEffect(() => {
    const t = setTimeout(() => {
      void carregar().catch((e: Error) => setMsg(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [carregar]);

  const atual = sel ? acharProcedimento(nos, sel) : null;

  const abrir = useCallback(
    (id: string, mode: "consultar" | "alterar", titulo: string) => {
      open({
        kind: "procedimento",
        title: titulo,
        payload: { id },
        mode,
        returnFocusId: `proc-row-${id}`,
      });
    },
    [open],
  );

  const onF2 = useCallback(() => {
    if (!atual) return;
    const st = useWorkspaceStore.getState();
    const existing = st.windows.find((w) => w.key === `procedimento:${atual.id}`);
    if (existing) st.toggleMode(existing.id);
    else abrir(atual.id, podeEditar ? "alterar" : "consultar", atual.codigo ?? atual.nome);
  }, [atual, abrir, podeEditar]);
  useListF2("/procedimentos-laudo", onF2);

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    try {
      const r = await api<{ id: string; codigo: string }>("/procedimentos-laudo", {
        method: "POST",
        body: JSON.stringify({
          codigo: String(fd.get("codigo") ?? "").trim(),
          tituloLaudo: String(fd.get("tituloLaudo") ?? "").trim(),
          tipo: String(fd.get("tipo")),
          validadeMeses: Number(fd.get("validadeMeses") || 12),
          tipoDocumento: String(fd.get("tipoDocumento") || "") || undefined,
        }),
      });
      setNovo(false);
      setMsg(null);
      await carregar();
      setSel(r.id);
      abrir(r.id, "alterar", r.codigo);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    }
  }

  async function duplicar() {
    if (!atual) return;
    const codigo = window.prompt("Código do procedimento novo");
    if (!codigo?.trim()) return;
    try {
      const r = await api<{ id: string; codigo: string }>(`/procedimentos-laudo/${atual.id}/duplicar`, {
        method: "POST",
        body: JSON.stringify({ codigo: codigo.trim() }),
      });
      await carregar();
      abrir(r.id, "alterar", r.codigo);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Erro");
    }
  }

  return (
    <div className="bb-screen">
      <div className="bb-toolbar" role="toolbar" aria-label="Procedimentos de Manutenção">
        {podeEditar && (
          <button type="button" className="bb-tbtn is-novo" onClick={() => setNovo((v) => !v)}>
            Novo
          </button>
        )}
        <button type="button" className="bb-tbtn is-alterar" disabled={!atual || !podeEditar} title="Alterar Registro (F2)" onClick={() => atual && abrir(atual.id, "alterar", atual.codigo ?? atual.nome)}>
          Alterar
        </button>
        <button type="button" className="bb-tbtn" disabled={!atual} onClick={() => atual && abrir(atual.id, "consultar", atual.codigo ?? atual.nome)}>
          Consultar
        </button>
        <button type="button" className="bb-tbtn" disabled={!atual || !podeEditar} onClick={() => void duplicar()}>
          Duplicar
        </button>
        <button
          type="button"
          className="bb-tbtn"
          disabled={!atual}
          onClick={() =>
            atual &&
            open({
              kind: "log",
              title: `Log · ${atual.codigo ?? atual.nome}`,
              payload: { ownerKind: "procedimento", ownerId: atual.id },
            })
          }
        >
          Log
        </button>
        <button
          type="button"
          className="bb-tbtn"
          disabled={!atual}
          onClick={() =>
            atual &&
            open({
              kind: "propriedades",
              title: `Propriedades · ${atual.codigo ?? atual.nome}`,
              payload: { ownerKind: "procedimento", ownerId: atual.id },
            })
          }
        >
          Propriedades
        </button>
        {podeAprovar && atual?.ativo && (
          <button
            type="button"
            className="bb-tbtn"
            onClick={() => {
              if (!atual || !window.confirm(`Inativar ${atual.codigo ?? atual.nome}?`)) return;
              void api(`/procedimentos-laudo/${atual.id}/inativar`, { method: "POST" }).then(carregar).catch((e: Error) => setMsg(e.message));
            }}
          >
            Inativar
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "8px 12px", flexWrap: "wrap" }}>
        <h1 style={{ margin: 0, fontSize: 16 }}>Procedimentos de Manutenção</h1>
        <label style={{ fontSize: 13 }}>
          Pesquisar{" "}
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar procedimento" style={{ ...campo, width: 220 }} />
        </label>
        <label style={{ fontSize: 13, display: "inline-flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={somente} onChange={(e) => setSomente(e.target.checked)} />
          Exibir apenas os não publicados
        </label>
        <label style={{ fontSize: 13 }}>
          Situação{" "}
          <select value={situacao} onChange={(e) => setSituacao(e.target.value)} aria-label="Situação">
            <option value="ATIVO">Ativos</option>
            <option value="DESATIVADO">Inativos</option>
            <option value="AMBOS">Ambos</option>
          </select>
        </label>
        {!podePublicar && <span style={ajuda}>Publicar exige a permissão especial.</span>}
      </div>
      {msg && (
        <p role="alert" style={{ margin: "0 12px" }}>
          {msg}
        </p>
      )}
      {novo && podeEditar && (
        <form onSubmit={onCreate} aria-label="Novo procedimento" style={{ padding: 12, display: "grid", gap: 8 }}>
          <div style={grade}>
            <div>
              <label htmlFor="np-cod" style={rotulo}>Código*</label>
              <input id="np-cod" name="codigo" required style={campo} />
            </div>
            <div>
              <label htmlFor="np-tit" style={rotulo}>Título*</label>
              <input id="np-tit" name="tituloLaudo" required minLength={2} style={campo} />
            </div>
            <div>
              <label htmlFor="np-tipo" style={rotulo}>Tipo*</label>
              <select id="np-tipo" name="tipo" style={campo}>
                {TIPOS.map(([k, r]) => (
                  <option key={k} value={k}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="np-val" style={rotulo}>Validade (meses)</label>
              <input id="np-val" name="validadeMeses" type="number" min={1} defaultValue={12} style={campo} />
            </div>
          </div>
          <div>
            <label style={{ marginRight: 12 }}>
              <input type="radio" name="tipoDocumento" value="LAUDO" defaultChecked /> Laudo
            </label>
            <label>
              <input type="radio" name="tipoDocumento" value="CERTIFICADO" /> Certificado
            </label>
          </div>
          <button type="submit" style={botao("primario")}>Criar rascunho</button>
        </form>
      )}
      <ArvoreProcedimentos nos={nos} selecionado={sel} onSelect={setSel} />
    </div>
  );
}
