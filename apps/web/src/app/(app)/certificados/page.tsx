"use client";

import { useEffect, useMemo, useState } from "react";
import { labelStatus, resolverTituloDocumentoOficial, type CertificadoCfg } from "@aion/shared";
import { api, downloadApi, fetchBlob } from "@/lib/api";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { BbFilterActions, BbFilterBar, BbFilterField } from "@/components/ws/BbFilterBar";
import { BbRowActions } from "@/components/ws/BbRowActions";
import { StatusPill } from "@/components/ws/StatusPill";
import { EstadoDados, TelaWs, contagemOuTraco, type EstadoCarga } from "@/components/ws/tela";
import {
  Btn,
  DataTable,
  Err,
  PageHeader,
  ResultCount,
  td,
  th,
} from "@/components/ui/aion-ui";

interface Cert {
  id: string;
  numero: string;
  tipo: string;
  validadeAte?: string | null;
  statusCertificado: string;
  situacao?: string;
  revisaoNumero?: number | null;
  resultado?: string | null;
  temAnexoOriginal?: boolean;
  tipoDocumento?: string | null;
  procedimentoSnapshot?: { certificadoCfg?: CertificadoCfg | null } | null;
  equipamento: { tag: string; nome: string; setor: { nome: string } };
}

function documentoOficial(c: Cert): { titulo: string; filenamePrefix: string } | null {
  try {
    return resolverTituloDocumentoOficial(c.tipoDocumento ?? null, c.tipo, c.procedimentoSnapshot?.certificadoCfg ?? null);
  } catch {
    return null;
  }
}

function nomeArquivoOficial(c: Cert): string {
  const prefixo = documentoOficial(c)?.filenamePrefix ?? "documento";
  return `${prefixo}-${c.numero}${c.revisaoNumero ? `-rev${c.revisaoNumero}` : ""}.pdf`;
}

export default function CertificadosPage() {
  const [items, setItems] = useState<Cert[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carga, setCarga] = useState<"loading" | "error" | "ok">("loading");
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [qStatus, setQStatus] = useState("Todos");
  const [qTipo, setQTipo] = useState("Todos");
  const [qSituacao, setQSituacao] = useState("Todos");
  const [qNumero, setQNumero] = useState("");
  const [qTag, setQTag] = useState("");
  const [preview, setPreview] = useState<{
    cert: Cert;
    url: string;
    loading: boolean;
  } | null>(null);
  const [reabrirId, setReabrirId] = useState<string | null>(null);

  async function load() {
    const qs = new URLSearchParams();
    if (qSituacao !== "Todos") qs.set("situacao", qSituacao);
    if (qNumero.trim()) qs.set("numero", qNumero.trim());
    if (qTag.trim()) qs.set("tag", qTag.trim());
    if (qTipo !== "Todos") qs.set("tipo", qTipo);
    setItems(await api<Cert[]>(`/certificados?${qs.toString()}`));
    setCarga("ok");
    setErroCarga(null);
  }

  function carregar() {
    setCarga("loading");
    setErroCarga(null);
    void load().catch((e) => {
      setErroCarga(e instanceof Error ? e.message : null);
      setCarga("error");
    });
  }

  function limparFiltros() {
    setQStatus("Todos");
    setQTipo("Todos");
    setQSituacao("Todos");
    setQNumero("");
    setQTag("");
    setCarga("loading");
    setErroCarga(null);
    void api<Cert[]>("/certificados")
      .then((rows) => {
        setItems(rows);
        setCarga("ok");
        setErroCarga(null);
      })
      .catch((e) => {
        setErroCarga(e instanceof Error ? e.message : null);
        setCarga("error");
      });
  }

  useEffect(() => {
    carregar();
  }, []);

  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview?.url]);

  const filtered = useMemo(() => {
    return items.filter((c) => {
      if (qStatus !== "Todos" && c.statusCertificado !== qStatus) return false;
      if (qTipo !== "Todos" && c.tipo !== qTipo) return false;
      if (qSituacao !== "Todos" && (c.situacao ?? "") !== qSituacao && !(qSituacao === "Aguardando análise" && (c.situacao ?? "").includes("AGUARDANDO"))) {
        return false;
      }
      return true;
    });
  }, [items, qStatus, qTipo, qSituacao]);

  const vencidos = items.filter((c) => c.statusCertificado === "VENCIDO").length;
  const aVencer = items.filter((c) => c.statusCertificado === "A_VENCER").length;
  const estado: EstadoCarga = carga === "loading" ? "loading" : carga === "error" ? "error" : filtered.length ? "ready" : "empty";

  function fecharPreview() {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  async function visualizar(c: Cert) {
    if (preview?.url) URL.revokeObjectURL(preview.url);
    setPreview({ cert: c, url: "", loading: true });
    setErro(null);
    try {
      const blob = await fetchBlob(`/laudos/${c.id}/certificado.pdf?calculos=1`);
      const url = URL.createObjectURL(blob);
      setPreview({ cert: c, url, loading: false });
    } catch (err) {
      setPreview(null);
      setErro(err instanceof Error ? err.message : "Erro ao carregar PDF");
    }
  }

  async function reabrir(id: string) {
    setReabrirId(id);
  }

  return (
    <TelaWs titulo="Validade de calibração e TSE" onAtualizar={carregar}>

    <div>
      <PageHeader
        title="Listagem dos Certificados"
        subtitle={
          <span>
            Certificados emitidos com selo de situação e revisão.{" "}
            <strong style={{ color: vencidos ? "oklch(0.5 0.17 25)" : undefined }}>{contagemOuTraco(carga, vencidos)} vencidos</strong>
            {" · "}
            <strong style={{ color: aVencer ? "oklch(0.55 0.12 75)" : undefined }}>{contagemOuTraco(carga, aVencer)} a vencer</strong>
          </span>
        }
      />

      {erro && <Err>{erro}</Err>}
      {msg && (
        <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600, color: "oklch(0.45 0.13 150)" }}>{msg}</div>
      )}

      <BbFilterBar aria-label="Filtros de certificados">
        <BbFilterField label="Número" htmlFor="cert-num" span={2}>
          <input id="cert-num" aria-label="Número do certificado" className="bb-field" value={qNumero} onChange={(e) => setQNumero(e.target.value)} />
        </BbFilterField>
        <BbFilterField label="Situação" htmlFor="cert-sit" span={2}>
          <select id="cert-sit" aria-label="Situação" className="bb-field" value={qSituacao} onChange={(e) => setQSituacao(e.target.value)}>
            <option>Todos</option>
            <option value="RASCUNHO">{labelStatus("RASCUNHO")}</option>
            <option value="AGUARDANDO ANÁLISE">{labelStatus("AGUARDANDO_ANALISE")}</option>
            <option value="APROVADO">{labelStatus("APROVADO")}</option>
            <option value="REPROVADO">{labelStatus("REPROVADO")}</option>
          </select>
        </BbFilterField>
        <BbFilterField label="TAG" htmlFor="cert-tag" span={2}>
          <input id="cert-tag" aria-label="TAG" className="bb-field" value={qTag} onChange={(e) => setQTag(e.target.value)} />
        </BbFilterField>
        <BbFilterField label="Validade" htmlFor="cert-val" span={2}>
          <select id="cert-val" aria-label="Status de validade" className="bb-field" value={qStatus} onChange={(e) => setQStatus(e.target.value)}>
            <option>Todos</option>
            <option value="VALIDO">{labelStatus("VALIDO")}</option>
            <option value="A_VENCER">{labelStatus("A_VENCER")}</option>
            <option value="VENCIDO">{labelStatus("VENCIDO")}</option>
          </select>
        </BbFilterField>
        <BbFilterField label="Tipo" htmlFor="cert-tipo" span={2}>
          <select id="cert-tipo" aria-label="Tipo" className="bb-field" value={qTipo} onChange={(e) => setQTipo(e.target.value)}>
            <option>Todos</option>
            <option value="CALIBRACAO">Calibração</option>
            <option value="TSE">TSE</option>
          </select>
        </BbFilterField>
        <BbFilterActions>
          <button type="button" className="bb-btn is-primary" onClick={carregar}>
            Filtrar
          </button>
          <button type="button" className="bb-btn" onClick={limparFiltros}>
            Limpar
          </button>
        </BbFilterActions>
      </BbFilterBar>

      {carga === "ok" ? <ResultCount n={filtered.length} /> : null}

      <EstadoDados
        estado={estado}
        erro={erroCarga}
        onRetry={carregar}
        textoErro="Não foi possível carregar os certificados."
        textoVazio="Nenhum relatório de serviço neste filtro."
      >
      <DataTable>
        <thead>
          <tr>
            <th style={th}>Nº</th>
            <th style={th}>Situação</th>
            <th style={th}>Tipo</th>
            <th style={th}>Equipamento</th>
            <th style={th}>Setor</th>
            <th style={th}>Validade</th>
            <th style={th}>Validade cert.</th>
            <th style={th}>Ações</th>
          </tr>
        </thead>
        <tbody>
          {filtered.map((c) => (
            <tr key={c.id}>
              <td style={td}>
                <button
                  type="button"
                  onClick={() => void visualizar(c)}
                  style={{
                    background: "none",
                    border: 0,
                    padding: 0,
                    color: "var(--bb-primary)",
                    fontWeight: 700,
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  {c.numero}
                </button>
                {c.revisaoNumero ? ` · Rev. ${c.revisaoNumero}` : ""}
              </td>
              <td style={td}>
                {c.situacao ? <StatusPill value={c.situacao} /> : "—"}
              </td>
              <td style={td}>{c.tipo}</td>
              <td style={{ ...td, whiteSpace: "nowrap" }}>
                {c.equipamento.tag}
                <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", whiteSpace: "normal" }}>{c.equipamento.nome}</div>
              </td>
              <td style={td}>{c.equipamento.setor.nome}</td>
              <td style={{ ...td, whiteSpace: "nowrap" }}>{c.validadeAte ? new Date(c.validadeAte).toLocaleDateString("pt-BR") : "—"}</td>
              <td style={td}>
                <StatusPill value={c.statusCertificado} />
              </td>
              <td style={td}>
                <BbRowActions
                  label={`Ações do certificado ${c.numero}`}
                  actions={[
                    { id: "visualizar", label: "Visualizar", onClick: () => void visualizar(c) },
                    {
                      id: "baixar",
                      label: "Baixar",
                      onClick: () =>
                        void downloadApi(
                          `/laudos/${c.id}/certificado.pdf?calculos=1`,
                          { method: "GET" },
                          nomeArquivoOficial(c),
                        ).catch((err) => setErro(err instanceof Error ? err.message : "Erro ao baixar PDF")),
                    },
                    { id: "reabrir", label: "Reabrir", onClick: () => void reabrir(c.id) },
                  ]}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      </EstadoDados>

      {preview && (
        <div
          role="dialog"
          aria-modal
          aria-label="Pré-visualização do certificado"
          onClick={fecharPreview}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 90,
            background: "rgba(16,24,40,0.55)",
            display: "grid",
            placeItems: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "min(960px, 100%)",
              height: "min(90vh, 900px)",
              background: "white",
              borderRadius: 12,
              boxShadow: "0 24px 64px rgba(16,24,40,0.28)",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "12px 16px",
                borderBottom: "1px solid oklch(0.92 0.006 255)",
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {documentoOficial(preview.cert)?.titulo ?? preview.cert.tipo} · {preview.cert.numero}
                </div>
                <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {preview.cert.equipamento.tag} — {preview.cert.equipamento.nome}
                      {preview.cert.temAnexoOriginal ? " · PDF original anexado" : " · Relatório de serviço"}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
                <Btn
                  variant="secondary"
                  style={{ padding: "6px 12px", fontSize: 12 }}
                  onClick={() =>
                    void (preview.cert.temAnexoOriginal
                      ? downloadApi(
                          `/certificados/${preview.cert.id}/documento.pdf`,
                          { method: "GET" },
                          `${preview.cert.equipamento.tag}-${preview.cert.tipo}.pdf`,
                        )
                      : downloadApi(
                          `/laudos/${preview.cert.id}/certificado.pdf?calculos=1`,
                          { method: "GET" },
                          nomeArquivoOficial(preview.cert),
                        )
                    ).catch((err) => setErro(err instanceof Error ? err.message : "Erro"))
                  }
                >
                  Baixar
                </Btn>
                <Btn variant="ghost" style={{ padding: "6px 12px", fontSize: 12 }} onClick={fecharPreview}>
                  Fechar
                </Btn>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, background: "oklch(0.96 0.005 255)" }}>
              {preview.loading || !preview.url ? (
                <div style={{ height: "100%", display: "grid", placeItems: "center", color: "oklch(0.5 0.02 250)" }}>
                  Carregando PDF…
                </div>
              ) : (
                <iframe
                  title={`Documento ${preview.cert.numero}`}
                  src={preview.url}
                  style={{ width: "100%", height: "100%", border: "none" }}
                />
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(reabrirId)}
        title="Reabrir documento"
        message="Informe a justificativa. O documento volta a rascunho; o histórico fica registrado."
        requireJustification
        confirmLabel="Reabrir"
        onCancel={() => setReabrirId(null)}
        onConfirm={async (justificativa) => {
          if (!reabrirId) return;
          await api(`/certificados/${reabrirId}/reabrir`, {
            method: "POST",
            body: JSON.stringify({ justificativa }),
          });
          setReabrirId(null);
          setMsg("Relatório reaberto como rascunho");
          fecharPreview();
          await load();
        }}
      />
    </div>
    </TelaWs>
  );
}
