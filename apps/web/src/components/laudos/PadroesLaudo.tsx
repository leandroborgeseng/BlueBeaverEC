"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

type Inst = { id: string; nome: string; nSerie: string; selecionavel?: boolean };
type Linha = {
  id: string;
  instrumentoId: string;
  papel: string;
  nome: string;
  nSerie: string;
  certificadoNumero?: string | null;
  statusNaData?: string | null;
};

type Lista = { versaoRegistro: number; fluxoAnalise: boolean; statusDocumento: string; padroes: Linha[] };

export function PadroesLaudo({
  laudoId,
  windowId,
  somenteLeitura,
  onSaved,
}: {
  laudoId: string;
  windowId?: string;
  somenteLeitura?: boolean;
  onSaved?: () => void;
}) {
  const [insts, setInsts] = useState<Inst[]>([]);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [versao, setVersao] = useState<number | null>(null);
  const [instrumentoId, setInstrumentoId] = useState("");
  const [papel, setPapel] = useState<"MEDICAO" | "AMBIENTAL">("MEDICAO");
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    const [lista, todos] = await Promise.all([
      api<Lista>(`/laudos/${laudoId}/padroes`),
      api<Inst[]>("/instrumentos-padroes"),
    ]);
    setLinhas(lista.padroes);
    setVersao(lista.versaoRegistro);
    setInsts(todos);
  }, [laudoId]);

  useEffect(() => {
    void carregar().catch((e: Error) => setErro(e.message));
  }, [carregar]);

  const salvar = useCallback(async () => {
    if (somenteLeitura) return;
    setErro(null);
    setMsg(null);
    try {
      const lista = await api<Lista>(`/laudos/${laudoId}/padroes`, {
        method: "PUT",
        body: JSON.stringify({
          versaoRegistro: versao ?? undefined,
          padroes: linhas.map((l) => ({ instrumentoId: l.instrumentoId, papel: l.papel })),
        }),
      });
      setLinhas(lista.padroes);
      setVersao(lista.versaoRegistro);
      setInstrumentoId("");
      setMsg("Padrões salvos");
      if (windowId) {
        window.dispatchEvent(new CustomEvent("bb-edicao-limpa", { detail: { id: windowId } }));
      }
      onSaved?.();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar padrões");
    }
  }, [laudoId, linhas, onSaved, somenteLeitura, versao, windowId]);

  useEffect(() => {
    const onSave = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string }>).detail;
      if (windowId && detail?.id && detail.id !== windowId) return;
      void salvar();
    };
    window.addEventListener("bb-ws-save", onSave);
    return () => window.removeEventListener("bb-ws-save", onSave);
  }, [salvar, windowId]);

  function incluir() {
    if (!instrumentoId) {
      setErro("Selecione o padrão.");
      return;
    }
    if (linhas.some((l) => l.instrumentoId === instrumentoId)) {
      setErro("Padrão repetido no laudo");
      return;
    }
    const inst = insts.find((i) => i.id === instrumentoId);
    setLinhas((atual) => [
      ...atual,
      {
        id: `novo-${instrumentoId}`,
        instrumentoId,
        papel,
        nome: inst?.nome ?? instrumentoId,
        nSerie: inst?.nSerie ?? "",
      },
    ]);
    setErro(null);
  }

  const escolhido = insts.find((i) => i.id === instrumentoId);

  return (
    <section aria-label="Padrões do laudo" style={{ display: "grid", gap: 8, marginTop: 8, maxWidth: "100%" }}>
      <h3 className="bb-screen-title" style={{ margin: 0 }}>Padrões do laudo</h3>
      <p style={{ margin: 0, fontSize: 12, color: "var(--bb-text-muted)" }}>
        Cada padrão precisa de certificado vigente na data de execução. Padrão vencido bloqueia o envio.
      </p>
      {erro && (
        <p role="alert" style={{ margin: 0, padding: "8px 10px", border: "1px solid var(--bb-danger)", color: "var(--bb-danger-text)", background: "var(--bb-danger-bg)" }}>
          {erro}
        </p>
      )}
      {msg && <p style={{ margin: 0, fontSize: 13, color: "var(--bb-text)" }}>{msg}</p>}
      <ul style={{ margin: 0, paddingLeft: 18, color: "var(--bb-text)" }}>
        {linhas.length === 0 && <li>Nenhum padrão selecionado.</li>}
        {linhas.map((l) => (
          <li key={l.instrumentoId} style={{ marginBottom: 4 }}>
            {l.papel === "AMBIENTAL" ? "Ambiental" : "Medição"} · {l.nome} · {l.nSerie}
            {l.certificadoNumero ? ` · cert. ${l.certificadoNumero}` : ""}
            {l.statusNaData ? ` · ${l.statusNaData.replace(/_/g, " ")}` : ""}
            {!somenteLeitura && (
              <button
                type="button"
                className="bb-btn"
                style={{ marginLeft: 8 }}
                onClick={() => setLinhas((atual) => atual.filter((x) => x.instrumentoId !== l.instrumentoId))}
              >
                Remover
              </button>
            )}
          </li>
        ))}
      </ul>
      {!somenteLeitura && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
          <div className="bb-field-stack" style={{ flex: "1 1 220px" }}>
            <label className="bb-label" htmlFor="padrao-laudo">Padrão</label>
            <select
              id="padrao-laudo"
              className="bb-field"
              value={instrumentoId}
              aria-required="true"
              onChange={(e) => setInstrumentoId(e.target.value)}
            >
              <option value="">Selecione…</option>
              {insts.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome} · {i.nSerie}{i.selecionavel === false ? " · sem certificado vigente" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="bb-field-stack" style={{ flex: "1 1 160px" }}>
            <label className="bb-label" htmlFor="papel-padrao">Papel</label>
            <select
              id="papel-padrao"
              className="bb-field"
              value={papel}
              onChange={(e) => setPapel(e.target.value === "AMBIENTAL" ? "AMBIENTAL" : "MEDICAO")}
            >
              <option value="MEDICAO">Medição</option>
              <option value="AMBIENTAL">Ambiental</option>
            </select>
          </div>
          <button type="button" className="bb-btn" onClick={incluir}>
            Incluir
          </button>
        </div>
      )}
      {escolhido?.selecionavel === false && (
        <p role="status" style={{ margin: 0, fontSize: 12, color: "var(--bb-text)" }}>
          {escolhido.nome} está sem certificado vigente. Ao salvar, o laudo recusa este padrão.
        </p>
      )}
      {!somenteLeitura && (
        <button type="button" className="bb-btn is-primary" onClick={() => void salvar()}>
          Salvar padrões
        </button>
      )}
    </section>
  );
}
