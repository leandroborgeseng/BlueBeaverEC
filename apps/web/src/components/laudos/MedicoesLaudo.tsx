"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

type PontoApi = {
  itemId: string;
  pontoId: string;
  titulo: string;
  secao?: string;
  unidade?: string | null;
  vn: number | null;
  nLeituras: number;
  obrigatorio: boolean;
  leituras: number[];
  media?: number | null;
  mediaCorrigida?: number | null;
  desvioPadrao?: number | null;
  uk?: number | null;
  fatorK?: number | null;
  uc?: number | null;
  uA?: number | null;
  uPadrao?: number | null;
  uResolucao?: number | null;
  erro?: number | null;
  erroRelativoPct?: number | null;
  limiteMin?: number | null;
  limiteMax?: number | null;
  conformidade?: string | null;
  zonaIncerteza?: boolean;
  memoria?: { zonaIncerteza?: boolean; avisos?: string[] } | null;
};

type Lista = {
  versaoRegistro: number;
  resultadoCalculado?: string;
  pontos: PontoApi[];
};

type CalcResp = {
  resultadoCalculado?: string;
  pontos: Array<PontoApi & { zonaIncerteza?: boolean; memoria?: Record<string, unknown> }>;
};

function parseNum(v: string): number | null {
  const t = v.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function fmt(n: number | null | undefined, c = 3): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { minimumFractionDigits: Math.min(c, 2), maximumFractionDigits: c });
}

function corConf(c?: string | null): { color: string; bg: string } {
  if (c === "CONFORME") return { color: "var(--bb-success-text, #067647)", bg: "var(--bb-success-bg, #ecfdf3)" };
  if (c === "NAO_CONFORME") return { color: "var(--bb-danger-text, #b42318)", bg: "var(--bb-danger-bg, #fef3f2)" };
  return { color: "var(--bb-text-muted)", bg: "transparent" };
}

export function MedicoesLaudo({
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
  const [pontos, setPontos] = useState<PontoApi[]>([]);
  const [versao, setVersao] = useState<number | null>(null);
  const [leiturasLocais, setLeiturasLocais] = useState<Record<string, string[]>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [memoriaId, setMemoriaId] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [calcLive, setCalcLive] = useState<Record<string, PontoApi>>({});

  const chave = (p: { itemId: string; pontoId: string }) => `${p.itemId}:${p.pontoId}`;

  const carregar = useCallback(async () => {
    const lista = await api<Lista>(`/laudos/${laudoId}/medicoes`);
    setPontos(lista.pontos);
    setVersao(lista.versaoRegistro);
    setResultado(lista.resultadoCalculado ?? null);
    const map: Record<string, string[]> = {};
    const live: Record<string, PontoApi> = {};
    for (const p of lista.pontos) {
      const cells = Array.from({ length: p.nLeituras }, (_, i) =>
        p.leituras[i] != null ? String(p.leituras[i]).replace(".", ",") : "",
      );
      map[chave(p)] = cells;
      live[chave(p)] = p;
    }
    setLeiturasLocais(map);
    setCalcLive(live);
  }, [laudoId]);

  useEffect(() => {
    void carregar().catch((e: Error) => setErro(e.message));
  }, [carregar]);

  const recalcular = useCallback(async () => {
    if (somenteLeitura || !pontos.length) return;
    try {
      const medicoes = pontos.map((p) => ({
        itemId: p.itemId,
        pontoId: p.pontoId,
        leituras: (leiturasLocais[chave(p)] ?? []).map(parseNum),
      }));
      const resp = await api<CalcResp>(`/laudos/${laudoId}/calcular`, {
        method: "POST",
        body: JSON.stringify({ medicoes }),
      });
      const live: Record<string, PontoApi> = {};
      for (const p of resp.pontos) {
        live[chave(p)] = {
          ...p,
          titulo: pontos.find((x) => chave(x) === chave(p))?.titulo ?? chave(p),
          nLeituras: pontos.find((x) => chave(x) === chave(p))?.nLeituras ?? 3,
          obrigatorio: true,
          zonaIncerteza: p.zonaIncerteza,
        };
      }
      setCalcLive(live);
      setResultado(resp.resultadoCalculado ?? null);
    } catch {
      /* prévia local opcional; erro de cálculo não bloqueia digitação */
    }
  }, [laudoId, leiturasLocais, pontos, somenteLeitura]);

  const setCelula = (p: PontoApi, idx: number, val: string) => {
    const k = chave(p);
    setLeiturasLocais((prev) => {
      const arr = [...(prev[k] ?? Array(p.nLeituras).fill(""))];
      arr[idx] = val;
      return { ...prev, [k]: arr };
    });
  };

  const salvar = useCallback(async () => {
    if (somenteLeitura) return;
    setErro(null);
    setMsg(null);
    try {
      const medicoes = pontos.map((p) => ({
        itemId: p.itemId,
        pontoId: p.pontoId,
        leituras: (leiturasLocais[chave(p)] ?? []).map(parseNum),
      }));
      const lista = await api<Lista>(`/laudos/${laudoId}/medicoes`, {
        method: "PUT",
        body: JSON.stringify({ versaoRegistro: versao ?? undefined, medicoes }),
      });
      setPontos(lista.pontos);
      setVersao(lista.versaoRegistro);
      setResultado(lista.resultadoCalculado ?? null);
      const live: Record<string, PontoApi> = {};
      for (const p of lista.pontos) live[chave(p)] = p;
      setCalcLive(live);
      setMsg("Medições salvas");
      if (windowId) {
        window.dispatchEvent(new CustomEvent("bb-edicao-limpa", { detail: { id: windowId } }));
      }
      onSaved?.();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar medições");
    }
  }, [laudoId, leiturasLocais, onSaved, pontos, somenteLeitura, versao, windowId]);

  useEffect(() => {
    const onSave = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string }>).detail;
      if (windowId && detail?.id && detail.id !== windowId) return;
      void salvar();
    };
    window.addEventListener("bb-ws-save", onSave);
    return () => window.removeEventListener("bb-ws-save", onSave);
  }, [salvar, windowId]);

  if (!pontos.length) {
    return (
      <section aria-label="Medições do laudo" style={{ marginTop: 8 }}>
        <p style={{ margin: 0, fontSize: 12, color: "var(--bb-text-muted)" }}>
          Este laudo não tem pontos de medição no procedimento vinculado.
        </p>
      </section>
    );
  }

  const maxLeituras = Math.max(...pontos.map((p) => p.nLeituras), 1);
  const aoVivo = pontos.map((p) => ({ p, r: calcLive[chave(p)] ?? p }));
  const avisosZona = aoVivo.filter((x) => x.r.zonaIncerteza || x.r.memoria?.zonaIncerteza);

  return (
    <section aria-label="Medições do laudo" style={{ display: "grid", gap: 8, marginTop: 8, maxWidth: "100%" }}>
      <h3 className="bb-screen-title" style={{ margin: 0 }}>Medições e cálculo GUM</h3>
      <p style={{ margin: 0, fontSize: 12, color: "var(--bb-text-muted)" }}>
        Zona de incerteza (média ± Uk cruzando o limite) = NÃO CONFORME. Recálculo ao sair da célula.
        {resultado ? ` · Resultado calculado: ${resultado}` : ""}
      </p>
      {erro && (
        <p role="alert" style={{ margin: 0, padding: "8px 10px", border: "1px solid var(--bb-danger)", color: "var(--bb-danger-text)", background: "var(--bb-danger-bg)" }}>
          {erro}
        </p>
      )}
      {msg && <p style={{ margin: 0, fontSize: 13 }}>{msg}</p>}
      {avisosZona.map((x) => {
        const media = x.r.mediaCorrigida ?? x.r.media ?? 0;
        const uk = x.r.uk ?? 0;
        return (
          <p key={chave(x.p)} role="status" style={{ margin: 0, fontSize: 12, color: "var(--bb-danger-text)" }}>
            Ponto {fmt(x.p.vn, 1)} {x.p.unidade ?? ""}: média + Uk = {fmt(media + uk)} passa do máximo{" "}
            {fmt(x.r.limiteMax)}. Média − Uk = {fmt(media - uk)}.
          </p>
        );
      })}

      <div style={{ overflowX: "auto", maxWidth: "100%" }}>
        <table className="bb-grid-log" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th>Item</th>
              <th>Unidade</th>
              <th>VN</th>
              {Array.from({ length: maxLeituras }, (_, i) => (
                <th key={i}>Leitura {i + 1}</th>
              ))}
              <th>Média</th>
              <th>s</th>
              <th>Erro</th>
              <th>Uk</th>
              <th>Min</th>
              <th>Max</th>
              <th>Conformidade</th>
            </tr>
          </thead>
          <tbody>
            {aoVivo.map(({ p, r }) => {
              const conf = r.conformidade;
              const estilo = corConf(conf);
              const cells = leiturasLocais[chave(p)] ?? [];
              return (
                <tr key={chave(p)} style={{ background: conf === "NAO_CONFORME" ? estilo.bg : undefined }}>
                  <td>{p.titulo}</td>
                  <td>{p.unidade ?? "—"}</td>
                  <td>{fmt(p.vn)}</td>
                  {Array.from({ length: maxLeituras }, (_, i) => (
                    <td key={i}>
                      {i < p.nLeituras ? (
                        <input
                          className="bb-field"
                          aria-label={`${p.titulo} leitura ${i + 1}`}
                          value={cells[i] ?? ""}
                          disabled={somenteLeitura}
                          onChange={(e) => setCelula(p, i, e.target.value)}
                          onBlur={() => void recalcular()}
                          style={{ width: 72 }}
                        />
                      ) : (
                        "—"
                      )}
                    </td>
                  ))}
                  <td>{fmt(r.media)}</td>
                  <td>{fmt(r.desvioPadrao)}</td>
                  <td>{fmt(r.erro)}</td>
                  <td>{fmt(r.uk)}</td>
                  <td>{fmt(r.limiteMin)}</td>
                  <td>{fmt(r.limiteMax)}</td>
                  <td style={{ color: estilo.color, fontWeight: 700 }}>
                    {conf === "NAO_CONFORME" ? "NÃO CONFORME" : conf === "CONFORME" ? "CONFORME" : conf ?? "—"}
                    <button type="button" className="bb-btn" style={{ marginLeft: 6 }} onClick={() => setMemoriaId(chave(p))}>
                      Memória
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ overflowX: "auto", maxWidth: "100%" }}>
        <table className="bb-grid-log">
          <thead>
            <tr>
              <th>Item</th>
              <th>Uequip</th>
              <th>Ucal</th>
              <th>Uc</th>
              <th>k</th>
              <th>Uk</th>
              <th>Erro %</th>
            </tr>
          </thead>
          <tbody>
            {aoVivo.map(({ p, r }) => (
              <tr key={`res-${chave(p)}`}>
                <td>{p.titulo}</td>
                <td>{fmt(Math.sqrt((r.uA ?? 0) ** 2 + (r.uResolucao ?? 0) ** 2))}</td>
                <td>{fmt(r.uPadrao)}</td>
                <td>{fmt(r.uc)}</td>
                <td>{fmt(r.fatorK, 2)}</td>
                <td>{fmt(r.uk)}</td>
                <td>{fmt(r.erroRelativoPct, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {memoriaId && (
        <div role="dialog" aria-label="Memória de cálculo" style={{ border: "1px solid var(--bb-border)", padding: 10, borderRadius: 3 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong>Memória de cálculo</strong>
            <button type="button" className="bb-btn" onClick={() => setMemoriaId(null)}>Fechar</button>
          </div>
          <pre style={{ margin: "8px 0 0", fontSize: 11, whiteSpace: "pre-wrap" }}>
            {JSON.stringify(aoVivo.find((x) => chave(x.p) === memoriaId)?.r.memoria ?? {}, null, 2)}
          </pre>
        </div>
      )}

      {!somenteLeitura && (
        <button type="button" className="bb-btn is-primary" onClick={() => void salvar()}>
          Salvar medições
        </button>
      )}
    </section>
  );
}
