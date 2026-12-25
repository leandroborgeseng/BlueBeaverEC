"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { labelStatus } from "@aion/shared";
import { api, downloadApi } from "@/lib/api";
import { useWindowStore } from "@/store/windows";
import { BbFilterActions, BbFilterBar, BbFilterField } from "@/components/ws/BbFilterBar";
import { StatusPill } from "@/components/ws/StatusPill";
import { TelaWs } from "@/components/ws/tela";
import {
  Btn,
  DataTable,
  Empty,
  Err,
  Loading,
  PageHeader,
  td,
  th,
} from "@/components/ui/aion-ui";

interface LaudoRow {
  id: string;
  numero?: string;
  tipo: string;
  resultado: string;
  statusDocumento?: string;
  dataExecucao: string;
  validade?: string | null;
  equipamento: { tag: string; nome: string };
  procedimento?: { nome: string; codigo?: string | null } | null;
  responsavelTecnico?: { nome: string } | null;
}

const TIPOS = ["", "RECEBIMENTO", "PREVENTIVA", "CALIBRACAO", "TSE", "QUALIFICACAO"] as const;
const RESULTADOS = [
  "",
  "PENDENTE_ASSINATURA",
  "APROVADO",
  "APROVADO_COM_RESSALVAS",
  "REPROVADO",
  "NAO_AVALIADO",
] as const;

export default function LaudosPage() {
  const open = useWindowStore((s) => s.open);
  const [items, setItems] = useState<LaudoRow[]>([]);
  const [tipo, setTipo] = useState("");
  const [resultado, setResultado] = useState("");
  const [tag, setTag] = useState("");
  const [applied, setApplied] = useState({ tipo: "", resultado: "", tag: "" });
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [promoting, setPromoting] = useState<string | null>(null);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const t = sp.get("tag") ?? "";
    const r = sp.get("resultado") ?? "";
    if (t) setTag(t);
    if (r) setResultado(r);
    if (t || r) setApplied({ tipo: "", resultado: r, tag: t });
  }, []);

  const load = useCallback(async () => {
    setBusy(true);
    setErro(null);
    try {
      const params = new URLSearchParams();
      if (applied.tipo) params.set("tipo", applied.tipo);
      if (applied.resultado) params.set("resultado", applied.resultado);
      if (applied.tag.trim()) params.set("equipamentoTag", applied.tag.trim());
      const data = await api<LaudoRow[]>(`/laudos?${params.toString()}`);
      setItems(data);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar laudos");
    } finally {
      setBusy(false);
    }
  }, [applied]);

  useEffect(() => {
    void load();
  }, [load]);

  function aplicarFiltros() {
    setApplied({ tipo, resultado, tag });
  }

  function limparFiltros() {
    setTipo("");
    setResultado("");
    setTag("");
    setApplied({ tipo: "", resultado: "", tag: "" });
  }

  async function promover(id: string) {
    setPromoting(id);
    setErro(null);
    try {
      await api(`/laudos/${id}/promover-assinatura`, {
        method: "POST",
        body: JSON.stringify({ resultado: "APROVADO" }),
      });
      await load();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao promover assinatura");
    } finally {
      setPromoting(null);
    }
  }

  return (
    <TelaWs titulo="Laudos">

    <div>
      <PageHeader
        title="Laudos"
        subtitle="Relatórios de serviço (rascunho/final). Calibração aqui não é certificado de calibração."
        secondary={
          <Btn href="/laudos/novo" variant="secondary">
            Formulário rápido
          </Btn>
        }
        primary={
          <Btn
            onClick={() =>
              open({ kind: "laudo", title: "Novo Laudo", payload: { tipo: tipo || "PREVENTIVA" }, mode: "alterar" })
            }
          >
            Novo laudo
          </Btn>
        }
      />

      {erro && <Err>{erro}</Err>}

      <BbFilterBar aria-label="Filtros de laudos">
        <BbFilterField label="Tipo" htmlFor="laudo-tipo" span={3}>
          <select id="laudo-tipo" aria-label="Tipo" className="bb-field" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Todos</option>
            {TIPOS.filter(Boolean).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </BbFilterField>
        <BbFilterField label="Resultado" htmlFor="laudo-res" span={3}>
          <select id="laudo-res" aria-label="Resultado" className="bb-field" value={resultado} onChange={(e) => setResultado(e.target.value)}>
            <option value="">Todos</option>
            {RESULTADOS.filter(Boolean).map((r) => (
              <option key={r} value={r}>
                {labelStatus(r)}
              </option>
            ))}
          </select>
        </BbFilterField>
        <BbFilterField label="TAG" htmlFor="laudo-tag" span={3}>
          <input
            id="laudo-tag"
            className="bb-field"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()}
            placeholder="Ex.: ZZ-0001"
          />
        </BbFilterField>
        <BbFilterActions>
          <button type="button" className="bb-btn" disabled={busy} onClick={aplicarFiltros}>
            Filtrar
          </button>
          <button type="button" className="bb-btn" onClick={limparFiltros}>
            Limpar
          </button>
        </BbFilterActions>
      </BbFilterBar>

      <DataTable>
        <thead>
          <tr>
            <th style={th}>Data</th>
            <th style={th}>Tipo</th>
            <th style={th}>TAG</th>
            <th style={th}>Equipamento</th>
            <th style={th}>Procedimento</th>
            <th style={th}>Resultado</th>
            <th style={th}>RT</th>
            <th style={th} />
          </tr>
        </thead>
        <tbody>
          {busy ? (
            <tr>
              <td colSpan={8} style={td}>
                <Loading />
              </td>
            </tr>
          ) : items.length === 0 ? (
            <tr>
              <td colSpan={8} style={td}>
                <Empty text="Nenhum laudo encontrado." />
              </td>
            </tr>
          ) : (
            items.map((l) => (
              <tr key={l.id}>
                <td style={td}>{l.dataExecucao?.slice(0, 10) ?? "—"}</td>
                <td style={td}>{l.tipo}</td>
                <td style={td}>
                  <Link href={`/equipamentos?q=${encodeURIComponent(l.equipamento.tag)}`}>
                    {l.equipamento.tag}
                  </Link>
                </td>
                <td style={td}>{l.equipamento.nome}</td>
                <td style={td}>{l.procedimento?.nome ?? "—"}</td>
                <td style={td}>
                  <StatusPill value={l.resultado} />
                  {l.statusDocumento && (
                    <div style={{ marginTop: 4 }}>
                      <StatusPill value={l.statusDocumento} />
                    </div>
                  )}
                </td>
                <td style={td}>{l.responsavelTecnico?.nome ?? "—"}</td>
                <td style={td}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <Btn
                      id={`laudo-abrir-${l.id}`}
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        open({
                          kind: "laudo",
                          title: `Laudo · ${l.equipamento.tag}`,
                          payload: { id: l.id, tipo: l.tipo, equipamentoTag: l.equipamento.tag },
                          returnFocusId: `laudo-abrir-${l.id}`,
                        })
                      }
                    >
                      Abrir
                    </Btn>
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void downloadApi(
                          `/laudos/${l.id}/relatorio.pdf`,
                          undefined,
                          `relatorio-servico-${l.numero ?? l.equipamento.tag}.pdf`,
                        ).catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                      }
                    >
                      PDF
                    </Btn>
                    {l.resultado === "PENDENTE_ASSINATURA" && (
                      <Btn
                        size="sm"
                        variant="secondary"
                        disabled={promoting === l.id}
                        onClick={() => void promover(l.id)}
                      >
                        {promoting === l.id ? "…" : "Promover assinatura"}
                      </Btn>
                    )}
                  </div>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>
    </div>
    </TelaWs>
  );
}
