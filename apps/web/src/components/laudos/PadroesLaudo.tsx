"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { botao, campo, rotulo } from "@/components/procedimentos/estilos";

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
    setInsts(todos.filter((i) => i.selecionavel !== false));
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
      setMsg("Padrões salvos");
      onSaved?.();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar padrões");
    }
  }, [laudoId, linhas, onSaved, somenteLeitura, versao]);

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
    if (!instrumentoId) return;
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

  return (
    <section aria-label="Padrões do laudo" style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <h3 style={{ margin: 0, fontSize: 14 }}>Padrões do laudo</h3>
      <p style={{ margin: 0, fontSize: 12, color: "var(--bb-text-muted, oklch(0.45 0.02 250))" }}>
        Cada padrão precisa de certificado vigente na data de execução. Padrão vencido bloqueia o envio.
      </p>
      {erro && (
        <p role="alert" style={{ margin: 0, color: "var(--aion-danger, oklch(0.45 0.15 25))" }}>
          {erro}
        </p>
      )}
      {msg && <p style={{ margin: 0, fontSize: 13 }}>{msg}</p>}
      <ul style={{ margin: 0, paddingLeft: 18 }}>
        {linhas.length === 0 && <li>Nenhum padrão selecionado.</li>}
        {linhas.map((l) => (
          <li key={l.instrumentoId} style={{ marginBottom: 4 }}>
            {l.papel === "AMBIENTAL" ? "Ambiental" : "Medição"} · {l.nome} · {l.nSerie}
            {l.certificadoNumero ? ` · cert. ${l.certificadoNumero}` : ""}
            {l.statusNaData ? ` · ${l.statusNaData.replace(/_/g, " ")}` : ""}
            {!somenteLeitura && (
              <button
                type="button"
                style={{ ...botao("secundario"), marginLeft: 8, minHeight: 32 }}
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
          <div style={{ flex: "1 1 220px" }}>
            <label htmlFor="padrao-laudo" style={rotulo}>Padrão</label>
            <select id="padrao-laudo" value={instrumentoId} onChange={(e) => setInstrumentoId(e.target.value)} style={campo}>
              <option value="">Selecione…</option>
              {insts.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.nome} · {i.nSerie}
                </option>
              ))}
            </select>
          </div>
          <div style={{ flex: "1 1 160px" }}>
            <label htmlFor="papel-padrao" style={rotulo}>Papel</label>
            <select id="papel-padrao" value={papel} onChange={(e) => setPapel(e.target.value === "AMBIENTAL" ? "AMBIENTAL" : "MEDICAO")} style={campo}>
              <option value="MEDICAO">Medição</option>
              <option value="AMBIENTAL">Ambiental</option>
            </select>
          </div>
          <div style={{ alignSelf: "end" }}>
            <button type="button" style={botao("secundario")} onClick={incluir}>
              Incluir
            </button>
          </div>
        </div>
      )}
      {!somenteLeitura && (
        <button type="button" style={botao("primario")} onClick={() => void salvar()}>
          Salvar padrões
        </button>
      )}
    </section>
  );
}
