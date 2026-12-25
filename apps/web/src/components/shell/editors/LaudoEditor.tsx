"use client";

import { formatarDataCivil, PERMISSAO_NIVEL } from "@aion/shared";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Badge, Btn, Err, FieldLabel, fieldStyle } from "@/components/ui/aion-ui";
import { api, downloadApi, openBlobAutenticado } from "@/lib/api";
import { useCan } from "@/lib/session";
import { useWindowStore } from "@/store/windows";
import { PadroesLaudo } from "@/components/laudos/PadroesLaudo";
import { MedicoesLaudo } from "@/components/laudos/MedicoesLaudo";
import { BbDate } from "@/components/ws/BbDate";
import { useRecordMode } from "@/components/ws/RecordModeContext";
import {
  avaliarPontoCalibracao,
  pontoComHeranca,
  calcularResultadoLaudo,
  tituloDocumentoTecnico,
  type RespostaChecklist,
} from "@/lib/laudo-regras";

interface Proc {
  id: string;
  nome: string;
  tipo: string;
  /** E2 */
  rotulo?: string;
  codigo?: string | null;
  versaoPublicadaId?: string | null;
  itens: Array<{
    id?: string;
    pergunta?: string;
    secao?: string;
    tipo?: string;
    valorPadrao?: number;
    limite?: number;
    unidade?: string;
    repeticoes?: number;
    tolerancia?: {
      valor?: number | null;
      modo?: string | null;
      unidade?: string | null;
      texto?: string | null;
      parametro?: string;
    };
    campos?: string[];
  }>;
}

interface Colaborador {
  id: string;
  nome: string;
  registroProfissional?: string | null;
}

interface Inst {
  id: string;
  nome: string;
  nSerie: string;
  selecionavel: boolean;
  tipoAnalisador?: string | null;
}

interface Pref {
  tipo: string;
  instrumentoId: string;
}

const MSG_CERT_REVISADO = "Certificado do padrão foi revisado; atualize para a revisão vigente";

type RespostaItem = RespostaChecklist;

type PontoCert = {
  id?: string;
  valorNominal?: number | null;
  valorConvencional?: number | null;
  correcao?: number | null;
  incertezaExpandida?: number | null;
  fatorK?: number | null;
  probabilidadeAbrangencia?: number | null;
  unidade?: string | null;
};

interface LaudoDetail {
  /** E2: ex.: procedimento inativado depois de aberto o rascunho (não bloqueia finalizar) */
  avisos?: string[];
  id: string;
  numero: string;
  tipo: string;
  resultado: string;
  statusDocumento?: string;
  fluxoAnalise?: boolean;
  statusAnalise?: string | null;
  revisaoNumero?: number | null;
  procedimentoVersao?: number | null;
  visivelPortal?: boolean;
  finalizadoPorNome?: string | null;
  finalizadoEm?: string | null;
  osNumero?: number | null;
  dataExecucao?: string;
  respostas?: RespostaItem[];
  metadados?: Record<string, unknown>;
  justificativaRessalva?: string | null;
  equipamento: { tag: string; nome: string };
  procedimento?: { id: string; nome: string; versao?: number } | null;
  procedimentoSnapshot?: {
    nome?: string;
    versao?: number;
    itens?: Proc["itens"];
  } | null;
  instrumento?: { nome: string; nSerie: string } | null;
  instrumentoSnapshot?: {
    nome?: string;
    identificacao?: string;
    certificado?: {
      numero?: string | null;
      statusNaData?: string | null;
      dataValidade?: string | null;
      pontos?: PontoCert[];
    } | null;
  } | null;
  revisoes?: Array<{ id: string; autorNome: string; createdAt: string; justificativa: string }>;
  responsavelTecnico?: { nome: string; registroProfissional?: string | null } | null;
  tecnicoNome?: string | null;
}

type Tab = "geral" | "checklist" | "resultado";

const tabStyle = (active: boolean): React.CSSProperties => ({
  padding: "8px 14px",
  border: "none",
  borderBottom: active ? "2px solid var(--aion-primary)" : "2px solid transparent",
  background: "transparent",
  fontWeight: active ? 700 : 500,
  fontSize: 13,
  color: active ? "var(--aion-primary)" : "oklch(0.5 0.02 250)",
  cursor: "pointer",
});

export function LaudoEditor({
  laudoId,
  tipo: tipoInicial,
  equipamentoTag: tagInicial,
  osNumero: osNumeroInicial,
  fluxoAnalise: fluxoAnaliseInicial,
  windowId,
  onDone,
}: {
  laudoId?: string;
  tipo?: string;
  equipamentoTag?: string;
  osNumero?: number;
  /** Quando true (ex.: "Novo certificado" na OS), abre já no fluxo de análise. */
  fluxoAnalise?: boolean;
  windowId?: string;
  onDone?: () => void;
}) {
  const updateWindow = useWindowStore((s) => s.update);
  const { locked } = useRecordMode();
  const podeAprovar = useCan("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const viewMode = Boolean(laudoId);

  const [tab, setTab] = useState<Tab>("geral");
  const [laudo, setLaudo] = useState<LaudoDetail | null>(null);
  const [tipo, setTipo] = useState(tipoInicial ?? "PREVENTIVA");
  const [equipamentoTag, setEquipamentoTag] = useState(tagInicial ?? "");
  const [osNumero, setOsNumero] = useState(osNumeroInicial != null ? String(osNumeroInicial) : "");
  const [procs, setProcs] = useState<Proc[]>([]);
  const [cols, setCols] = useState<Colaborador[]>([]);
  const [insts, setInsts] = useState<Inst[]>([]);
  const [prefs, setPrefs] = useState<Pref[]>([]);
  const [procId, setProcId] = useState("");
  const [respostas, setRespostas] = useState<RespostaItem[]>([]);
  const [responsavelTecnicoId, setResponsavelTecnicoId] = useState("");
  const [instrumentoId, setInstrumentoId] = useState("");
  const [pontosCertificado, setPontosCertificado] = useState<PontoCert[]>([]);
  const [tecnicoNome, setTecnicoNome] = useState("");
  const [justificativaRessalva, setJustificativaRessalva] = useState("");
  const [norma, setNorma] = useState("EC");
  const [proximaPreventiva, setProximaPreventiva] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [confirmOs, setConfirmOs] = useState(false);
  const [laudoIdAtual, setLaudoIdAtual] = useState<string | undefined>(laudoId);
  const [usaFluxo, setUsaFluxo] = useState(Boolean(fluxoAnaliseInicial));
  const [justRet, setJustRet] = useState("");

  const proc = useMemo(() => procs.find((p) => p.id === procId), [procs, procId]);

  const loadLaudo = useCallback(async () => {
    if (!laudoId) return;
    const data = await api<LaudoDetail>(`/laudos/${laudoId}`);
    setLaudo(data);
    if (data.fluxoAnalise) setUsaFluxo(true);
    setTipo(data.tipo);
    setEquipamentoTag(data.equipamento.tag);
    setRespostas((data.respostas as RespostaItem[]) ?? []);
    setJustificativaRessalva(data.justificativaRessalva ?? "");
    if (data.osNumero != null) setOsNumero(String(data.osNumero));
    const pontosSnap = data.instrumentoSnapshot?.certificado?.pontos;
    if (pontosSnap?.length) setPontosCertificado(pontosSnap);
    if (windowId) {
      updateWindow(windowId, { title: `Laudo ${data.numero}` });
    }
  }, [laudoId, windowId, updateWindow]);

  useEffect(() => {
    if (viewMode) {
      void loadLaudo().catch((e) => setErro(e instanceof Error ? e.message : "Erro"));
    }
  }, [viewMode, loadLaudo]);

  useEffect(() => {
    if (viewMode) return;
    void Promise.all([
      api<Proc[]>(`/procedimentos-laudo?tipo=${tipo}`),
      api<Colaborador[]>("/colaboradores"),
      api<Inst[]>("/instrumentos-padroes"),
      api<{ preferenciais: Pref[] }>("/instrumentos-padroes/preferenciais").catch(() => ({ preferenciais: [] as Pref[] })),
      equipamentoTag
        ? api<{ nome?: string; descricao?: { nome: string }; modelo?: { nome: string } }>(
            `/equipamentos/${encodeURIComponent(equipamentoTag)}`,
          ).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(async ([p, c, i, pref, eq]) => {
        const selecionaveis = i.filter((x) => x.selecionavel);
        setProcs(p);
        setCols(c);
        setInsts(selecionaveis);
        setPrefs(pref.preferenciais);
        setProcId(p[0]?.id ?? "");
        // Regra única de sugestão na API (GET /instrumentos-padroes/sugestao)
        const qs = new URLSearchParams({ tipoLaudo: tipo });
        for (const n of [eq?.descricao?.nome, eq?.modelo?.nome, eq?.nome]) if (n) qs.append("nomes", n);
        const sug = await api<{ instrumentoId: string | null; aviso: string | null }>(
          `/instrumentos-padroes/sugestao?${qs.toString()}`,
        ).catch(() => ({ instrumentoId: null, aviso: null }));
        setInstrumentoId(
          sug.instrumentoId && selecionaveis.some((x) => x.id === sug.instrumentoId) ? sug.instrumentoId : "",
        );
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Erro"));
  }, [tipo, viewMode, equipamentoTag]);

  useEffect(() => {
    if (viewMode || !instrumentoId || tipo !== "CALIBRACAO") {
      setPontosCertificado([]);
      return;
    }
    void api<{
      certificados?: Array<{
        vigente?: boolean;
        fatorAbrangencia?: number | null;
        probabilidadeAbrangencia?: number | null;
        pontos?: PontoCert[];
      }>;
    }>(`/instrumentos-padroes/${instrumentoId}`)
      .then((d) => {
        const vigente = d.certificados?.find((c) => c.vigente) ?? d.certificados?.[0];
        // k / probabilidade: ponto sobrescreve, senão herda do certificado, senão null
        setPontosCertificado((vigente?.pontos ?? []).map((p) => pontoComHeranca(p, vigente)));
      })
      .catch(() => setPontosCertificado([]));
  }, [instrumentoId, tipo, viewMode]);

  useEffect(() => {
    if (viewMode || !proc) {
      if (!viewMode && !proc) setRespostas([]);
      return;
    }
    setRespostas(
      (proc.itens ?? []).map((item) => {
        const isCheck = item.tipo === "check";
        const isCalPt = item.tipo === "calibracao" || (tipo === "CALIBRACAO" && item.valorPadrao != null && !isCheck);
        return {
          id: item.id,
          pergunta: item.pergunta,
          secao: item.secao,
          tipo: item.tipo ?? (isCalPt ? "calibracao" : undefined),
          status:
            isCheck || (tipo !== "CALIBRACAO" && tipo !== "TSE")
              ? "SIM"
              : undefined,
          valorMedido: item.tipo === "medicao" ? undefined : undefined,
          valorConfigurado: isCalPt ? item.valorPadrao : undefined,
          leituras: isCalPt ? [undefined, undefined, undefined] : undefined,
          limite: item.limite ?? item.tolerancia?.valor ?? undefined,
          unidade: item.unidade,
          toleranciaTexto: item.tolerancia?.texto ?? undefined,
          erroPct: undefined,
        };
      }),
    );
  }, [proc, tipo, viewMode]);

  const snapshotItens = useMemo(() => laudo?.procedimentoSnapshot?.itens ?? [], [laudo]);
  const congelado = locked || Boolean(viewMode && laudo && laudo.statusDocumento === "FINAL");
  const prefIds = useMemo(() => new Set(prefs.map((p) => p.instrumentoId)), [prefs]);
  const instsOrdenados = useMemo(
    () => [...insts].sort((a, b) => Number(prefIds.has(b.id)) - Number(prefIds.has(a.id))),
    [insts, prefIds],
  );

  const computedRespostas = useMemo(() => {
    if (congelado) return respostas;
    return respostas.map((r) => {
      if (tipo === "CALIBRACAO" && r.tipo === "check") return r;
      const item = proc?.itens.find((i) => i.id === r.id) ?? snapshotItens.find((i) => i.id === r.id);
      if (tipo === "CALIBRACAO" && (r.tipo === "calibracao" || r.valorConfigurado != null || (r.leituras && r.leituras.length))) {
        return avaliarPontoCalibracao({
          itemModelo: item,
          resposta: { ...r, origemMedicao: "MANUAL" },
          pontosCertificado,
        });
      }
      if (tipo === "TSE" && r.tipo !== "check") {
        return avaliarPontoCalibracao({
          itemModelo: item,
          resposta: { ...r, origemMedicao: "MANUAL" },
          pontosCertificado,
        });
      }
      return r;
    });
  }, [respostas, tipo, proc, pontosCertificado, congelado, snapshotItens]);

  const resultadoPreview = useMemo(
    () => calcularResultadoLaudo(tipo, computedRespostas),
    [computedRespostas, tipo],
  );

  async function salvar(e?: FormEvent) {
    e?.preventDefault();
    if (locked) return;
    setMsg(null);
    setErro(null);
    try {
      const laudoCriado = await api<{ id: string; numero: string; resultado: string; statusDocumento?: string }>("/laudos", {
        method: "POST",
        body: JSON.stringify({
          tipo,
          equipamentoTag,
          procedimentoId: procId || undefined,
          instrumentoId: instrumentoId || undefined,
          responsavelTecnicoId: responsavelTecnicoId || undefined,
          tecnicoNome: tecnicoNome || undefined,
          osNumero: osNumero.trim() ? Number(osNumero) : undefined,
          respostas: computedRespostas,
          metadados: {
            norma,
            proximaPreventiva: proximaPreventiva || undefined,
            origemMedicao: "MANUAL",
            metrologia: {
              instrumentoId: instrumentoId || undefined,
              pontosCertificadoUsados: pontosCertificado.length,
            },
          },
          justificativaRessalva: justificativaRessalva || undefined,
          fluxoAnalise: usaFluxo ? true : undefined,
        }),
      });
      setLaudoIdAtual(laudoCriado.id);
      setMsg(`${laudoCriado.numero} salvo como rascunho · ${tituloDocumentoTecnico(tipo).titulo} · ${laudoCriado.resultado}`);
      setRespostas(computedRespostas);
      if (windowId) {
        updateWindow(windowId, {
          title: `Laudo ${laudoCriado.numero}`,
          payload: { id: laudoCriado.id },
        });
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro");
    }
  }

  async function salvarRascunhoExistente() {
    if (locked) return;
    const id = laudo?.id ?? laudoIdAtual;
    if (!id) return;
    setMsg(null);
    setErro(null);
    try {
      await api(`/laudos/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          respostas: computedRespostas,
          justificativaRessalva: justificativaRessalva || undefined,
        }),
      });
      setMsg("Rascunho atualizado");
      if (viewMode) await loadLaudo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro");
    }
  }

  async function gerarOs() {
    const id = laudo?.id ?? laudoId;
    if (!id) return;
    const res = await api<{ os: { codigo: string }; problemas: number }>(
      `/laudos/${id}/gerar-os-corretiva`,
      { method: "POST" },
    );
    setMsg(`OS ${res.os.codigo} criada com ${res.problemas} NC agregadas`);
    setConfirmOs(false);
  }

  if (viewMode && erro && !laudo) return <Err>{erro}</Err>;
  if (viewMode && !laudo) return <div style={{ color: "oklch(0.5 0.02 250)" }}>Carregando laudo…</div>;

  const displayRespostas = congelado ? (laudo?.respostas as RespostaItem[]) ?? [] : computedRespostas;
  const displayTipo = viewMode ? laudo!.tipo : tipo;
  const displayResultado = congelado ? laudo!.resultado : resultadoPreview;

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 4, borderBottom: "1px solid oklch(0.91 0.006 255)", marginBottom: 4 }}>
        {(["geral", "checklist", "resultado"] as Tab[]).map((t) => (
          <button key={t} type="button" style={tabStyle(tab === t)} onClick={() => setTab(t)}>
            {t === "geral" ? "Geral" : t === "checklist" ? "Checklist" : "Resultado"}
          </button>
        ))}
      </div>

      {laudo?.avisos?.map((a) => (
        <p key={a} role="note" style={{ border: "1px solid var(--aion-border-control)", borderRadius: 8, padding: 10, margin: "8px 0" }}>
          ⚠ {a}
        </p>
      ))}
      {erro && <Err>{erro}</Err>}
      {erro?.includes(MSG_CERT_REVISADO) && (laudo?.id ?? laudoIdAtual) && (
        <div style={{ marginTop: 8 }}>
          <Btn
            size="sm"
            type="button"
            onClick={() =>
              void api(`/laudos/${laudo?.id ?? laudoIdAtual}/atualizar-padrao`, { method: "POST" })
                .then(() => (laudo ? loadLaudo() : undefined))
                .then(() => {
                  setErro(null);
                  setMsg("Padrão atualizado para a revisão vigente do certificado; valores recalculados. Confira antes de finalizar.");
                })
                .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
            }
          >
            Atualizar para a revisão vigente
          </Btn>
        </div>
      )}
      {msg && <div style={{ fontSize: 13, fontWeight: 600, color: "oklch(0.4 0.14 150)" }}>{msg}</div>}

      {tab === "geral" && (
        <div style={{ display: "grid", gap: 12 }}>
          {viewMode && laudo && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <strong style={{ fontSize: 16 }}>{laudo.numero}</strong>
              <Badge tone={laudo.tipo}>{laudo.tipo}</Badge>
              <Badge tone={laudo.statusDocumento === "FINAL" ? "success" : "warning"}>
                {laudo.statusDocumento === "FINAL" ? "Final" : "Rascunho"}
              </Badge>
              <Badge tone={laudo.resultado}>{laudo.resultado}</Badge>
              <span style={{ fontSize: 12, color: "oklch(0.45 0.03 250)" }}>
                {tituloDocumentoTecnico(laudo.tipo).titulo} · não é certificado de calibração
              </span>
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <FieldLabel>Tipo</FieldLabel>
              {viewMode ? (
                <div style={{ fontSize: 13 }}>{displayTipo}</div>
              ) : (
                <select value={tipo} disabled={locked} onChange={(e) => setTipo(e.target.value)} style={fieldStyle}>
                  <option value="RECEBIMENTO">Recebimento</option>
                  <option value="PREVENTIVA">Preventiva</option>
                  <option value="CALIBRACAO">Calibração</option>
                  <option value="TSE">TSE</option>
                  <option value="QUALIFICACAO">Qualificação</option>
                </select>
              )}
            </div>
            <div>
              <FieldLabel>TAG equipamento</FieldLabel>
              {viewMode ? (
                <div style={{ fontSize: 13 }}>{laudo!.equipamento.tag} — {laudo!.equipamento.nome}</div>
              ) : (
                <input
                  value={equipamentoTag}
                  disabled={locked}
                  onChange={(e) => setEquipamentoTag(e.target.value)}
                  placeholder="TAG equipamento"
                  required
                  style={fieldStyle}
                />
              )}
            </div>
          </div>

          <div>
            <FieldLabel>Nº OS vinculada (obrigatória p/ fechar preventiva/calibração/TSE/QLF)</FieldLabel>
            {viewMode ? (
              <div style={{ fontSize: 13 }}>{laudo?.osNumero ?? "—"}</div>
            ) : (
              <input
                value={osNumero}
                disabled={locked}
                onChange={(e) => setOsNumero(e.target.value)}
                placeholder="Ex.: 1234"
                inputMode="numeric"
                style={fieldStyle}
              />
            )}
          </div>

          {!viewMode && (
            <div>
              <FieldLabel>Procedimento</FieldLabel>
              <select value={procId} disabled={locked} onChange={(e) => setProcId(e.target.value)} style={fieldStyle}>
                <option value="">Procedimento</option>
                {procs
                  // E2: procedimento novo só em rascunho não emite laudo (legados seguem)
                  .filter((p) => !(p.codigo && !p.versaoPublicadaId))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.rotulo ?? p.nome}
                    </option>
                  ))}
              </select>
            </div>
          )}

          {viewMode && laudo?.procedimento && (
            <div>
              <FieldLabel>Procedimento (versão do atendimento)</FieldLabel>
              <div style={{ fontSize: 13 }}>
                {laudo.procedimentoSnapshot?.nome ?? laudo.procedimento.nome}
                {laudo.procedimentoVersao != null || laudo.procedimentoSnapshot?.versao != null
                  ? ` · v${laudo.procedimentoSnapshot?.versao ?? laudo.procedimentoVersao}`
                  : ""}
              </div>
            </div>
          )}

          {(displayTipo === "CALIBRACAO" || displayTipo === "TSE") && (
            <>
              <div>
                <FieldLabel>Responsável técnico (CREA)</FieldLabel>
                {viewMode ? (
                  <div style={{ fontSize: 13 }}>
                    {laudo?.responsavelTecnico?.nome ?? "—"}
                    {laudo?.responsavelTecnico?.registroProfissional
                      ? ` · ${laudo.responsavelTecnico.registroProfissional}`
                      : ""}
                  </div>
                ) : (
                  <select
                    value={responsavelTecnicoId}
                    disabled={locked}
                    onChange={(e) => setResponsavelTecnicoId(e.target.value)}
                    required
                    style={fieldStyle}
                  >
                    <option value="">Selecione…</option>
                    {cols.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                        {c.registroProfissional ? ` · ${c.registroProfissional}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <FieldLabel>Instrumento padrão</FieldLabel>
                {viewMode ? (
                  <div style={{ fontSize: 13 }}>
                    {laudo?.instrumentoSnapshot?.nome
                      ? `${laudo.instrumentoSnapshot.nome}${laudo.instrumentoSnapshot.identificacao ? ` · ${laudo.instrumentoSnapshot.identificacao}` : ""}`
                      : laudo?.instrumento
                        ? `${laudo.instrumento.nome} · ${laudo.instrumento.nSerie}`
                        : "—"}
                    {laudo?.instrumentoSnapshot?.certificado && (
                      <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)", marginTop: 4 }}>
                        Cert. padrão na data do serviço: {laudo.instrumentoSnapshot.certificado.numero ?? "—"}
                        {laudo.instrumentoSnapshot.certificado.statusNaData
                          ? ` · ${laudo.instrumentoSnapshot.certificado.statusNaData.replace(/_/g, " ")}`
                          : ""}
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                  <select value={instrumentoId} disabled={locked} onChange={(e) => setInstrumentoId(e.target.value)} style={fieldStyle}>
                    <option value="">Instrumento padrão</option>
                    {instsOrdenados.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.nome} · {i.nSerie}
                        {prefIds.has(i.id) ? " · preferencial" : ""}
                      </option>
                    ))}
                  </select>
                  {instrumentoId && prefIds.has(instrumentoId) && (
                    <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)", marginTop: 4 }}>
                      Pré-selecionado pelo padrão preferencial. Pode trocar se o serviço exigir outro.
                    </div>
                  )}
                  </>
                )}
                {!viewMode && instrumentoId && pontosCertificado.length === 0 && displayTipo === "CALIBRACAO" && (
                  <div style={{ fontSize: 12, color: "oklch(0.55 0.14 85)", marginTop: 4 }}>
                    Certificado vigente sem pontos U — cadastre os pontos do padrão antes de calibrar.
                  </div>
                )}
                {!viewMode && pontosCertificado.length > 0 && (
                  <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)", marginTop: 4 }}>
                    {pontosCertificado.length} ponto(s) do certificado aplicados (correção + U).
                  </div>
                )}
              </div>
            </>
          )}

          {(displayTipo === "RECEBIMENTO" ||
            displayTipo === "PREVENTIVA" ||
            displayTipo === "QUALIFICACAO") && (
            <div>
              <FieldLabel>Nome do técnico</FieldLabel>
              {viewMode ? (
                <div style={{ fontSize: 13 }}>{laudo?.tecnicoNome ?? "—"}</div>
              ) : (
                <input
                  value={tecnicoNome}
                  disabled={locked}
                  onChange={(e) => setTecnicoNome(e.target.value)}
                  placeholder="Nome do técnico"
                  style={fieldStyle}
                />
              )}
            </div>
          )}

          {!viewMode && !laudoIdAtual && (
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <input type="checkbox" checked={usaFluxo} disabled={locked} onChange={(e) => setUsaFluxo(e.target.checked)} />
              Laudo com análise (vários padrões e fila de aprovação)
            </label>
          )}

          {(laudo?.id || laudoIdAtual) && (
            <PadroesLaudo
              laudoId={(laudo?.id ?? laudoIdAtual) as string}
              windowId={windowId}
              somenteLeitura={locked || laudo?.statusDocumento === "FINAL"}
              onSaved={() => {
                setUsaFluxo(true);
                if (viewMode) void loadLaudo();
              }}
            />
          )}

          {(laudo?.id || laudoIdAtual) && (laudo?.fluxoAnalise || usaFluxo) && (
            <MedicoesLaudo
              laudoId={(laudo?.id ?? laudoIdAtual) as string}
              windowId={windowId}
              somenteLeitura={locked || laudo?.statusDocumento === "FINAL"}
              onSaved={() => {
                if (viewMode) void loadLaudo();
              }}
            />
          )}

          {(laudo?.id || laudoIdAtual) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              <button
                type="button"
                className="bb-btn"
                onClick={() =>
                  void openBlobAutenticado(
                    `/laudos/${laudo?.id ?? laudoIdAtual}/certificado.pdf?calculos=1`,
                  ).catch((err) => setErro(err instanceof Error ? err.message : "Erro ao abrir PDF"))
                }
              >
                Prévia do PDF
              </button>
            </div>
          )}

          {!viewMode && displayTipo === "CALIBRACAO" && (
            <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)" }}>
              Sem critério publicado no procedimento (referência e versão), o ponto fica <strong>não avaliado</strong>.
              Não há aprovação automática nem tolerância padrão.
            </div>
          )}
          {viewMode && displayTipo === "CALIBRACAO" && (
            <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)" }}>
              Medições sem critério publicado permanecem <strong>não avaliadas</strong>. Este PDF é relatório de serviço, não certificado de calibração.
            </div>
          )}

          {!viewMode && displayTipo === "TSE" && (
            <div>
              <FieldLabel>Norma</FieldLabel>
              <select value={norma} disabled={locked} onChange={(e) => setNorma(e.target.value)} style={fieldStyle}>
                <option value="FABRICA">Ensaio de Fábrica</option>
                <option value="EC">NBR IEC 60601-1 / EC</option>
              </select>
            </div>
          )}

          {!viewMode && displayTipo === "PREVENTIVA" && (
            <div>
              <FieldLabel>Próxima preventiva</FieldLabel>
              <BbDate value={proximaPreventiva}
                disabled={locked}
                onChange={(iso) => setProximaPreventiva(iso)}
                style={{ width: "100%" }} />
            </div>
          )}

          <div>
            <FieldLabel>Justificativa ressalva</FieldLabel>
            {congelado ? (
              <div style={{ fontSize: 13 }}>{laudo?.justificativaRessalva ?? "—"}</div>
            ) : (
              <input
                value={justificativaRessalva}
                disabled={locked}
                onChange={(e) => setJustificativaRessalva(e.target.value)}
                placeholder="Justificativa ressalva (se aplicável)"
                style={fieldStyle}
              />
            )}
          </div>

          {!locked && !viewMode && (
            <div data-bb-footer="" className="bb-win-footer">
              <div className="bb-footer-actions">
                <span data-bb-save="">
                  {/* N14: com Finalizar visível, Salvar rascunho é secundário (único primário = Finalizar). */}
                  <Btn type="button" variant={laudoIdAtual ? "secondary" : "primary"} onClick={() => void salvar()}>
                    Salvar rascunho
                  </Btn>
                </span>
              </div>
            </div>
          )}
          {!locked && viewMode && !congelado && (
            <div data-bb-footer="" className="bb-win-footer">
              <div className="bb-footer-actions">
                <span data-bb-save="">
                  {/* N14: Finalizar relatório (abaixo) é o único primário neste estado. */}
                  <Btn type="button" variant="secondary" onClick={() => void salvarRascunhoExistente()}>
                    Salvar rascunho
                  </Btn>
                </span>
              </div>
            </div>
          )}

          {viewMode && laudo && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Btn
                variant="secondary"
                size="sm"
                onClick={() =>
                  void downloadApi(`/laudos/${laudo.id}/relatorio.pdf`, undefined, `relatorio-servico-${laudo.numero}.pdf`)
                }
              >
                {tituloDocumentoTecnico(laudo.tipo).titulo} (PDF)
              </Btn>
              {laudo.statusDocumento !== "FINAL" && (
                <Btn
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    void api(`/laudos/${laudo.id}/finalizar`, { method: "POST" })
                      .then(() => loadLaudo())
                      .then(() => setMsg(laudo.fluxoAnalise || usaFluxo ? "Enviado para análise" : "Relatório finalizado"))
                      .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                  }
                >
                  {laudo.fluxoAnalise || usaFluxo ? "Enviar para análise" : "Finalizar relatório"}
                </Btn>
              )}
              {podeAprovar && laudo.fluxoAnalise && (laudo.statusAnalise === "APROVADO" || laudo.statusAnalise === "REPROVADO") && (
                <>
                  <label className="bb-label" htmlFor="just-ret">Justificativa da retificação</label>
                  <input id="just-ret" className="bb-field" value={justRet} onChange={(e) => setJustRet(e.target.value)} aria-required="true" />
                  <Btn
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void api(`/laudos/${laudo.id}/retificar`, { method: "POST", body: JSON.stringify({ justificativa: justRet }) })
                        .then(() => loadLaudo())
                        .then(() => setMsg("Retificação enviada para análise"))
                        .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                    }
                  >
                    Retificar
                  </Btn>
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void api(`/certificados/${laudo.id}/reabrir`, { method: "POST", body: JSON.stringify({ justificativa: justRet }) })
                        .then(() => loadLaudo())
                        .then(() => setMsg("Laudo reaberto"))
                        .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                    }
                  >
                    Reabrir
                  </Btn>
                </>
              )}
              {laudo.statusDocumento === "FINAL" && (
                <Btn
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void api(`/laudos/${laudo.id}/visivel-portal`, {
                      method: "POST",
                      body: JSON.stringify({ visivel: !laudo.visivelPortal }),
                    })
                      .then(() => loadLaudo())
                      .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                  }
                >
                  {laudo.visivelPortal ? "Ocultar do solicitante" : "Autorizar no portal"}
                </Btn>
              )}
              <Btn variant="secondary" size="sm" onClick={() => setConfirmOs(true)}>
                Gerar OS Corretiva
              </Btn>
              <Btn
                variant="ghost"
                size="sm"
                href={`/equipamentos/${encodeURIComponent(laudo.equipamento.tag)}/ficha-vida`}
              >
                Ficha de vida
              </Btn>
            </div>
          )}
          {!viewMode && laudoIdAtual && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Btn
                variant="primary"
                size="sm"
                onClick={() =>
                  void api(`/laudos/${laudoIdAtual}/finalizar`, { method: "POST" })
                    .then(() => setMsg(usaFluxo ? "Enviado para análise" : "Relatório finalizado"))
                    .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
                }
              >
                {usaFluxo ? "Enviar para análise" : "Finalizar relatório"}
              </Btn>
              <Btn
                variant="secondary"
                size="sm"
                onClick={() =>
                  void downloadApi(`/laudos/${laudoIdAtual}/relatorio.pdf`, undefined, "relatorio-servico.pdf")
                }
              >
                Prévia PDF
              </Btn>
            </div>
          )}
        </div>
      )}

      {tab === "checklist" && (
        <div style={{ display: "grid", gap: 8 }}>
          {displayRespostas.length === 0 ? (
            <div style={{ color: "oklch(0.5 0.02 250)", fontSize: 13 }}>Nenhum item no checklist.</div>
          ) : (
            displayRespostas.map((r, idx) => {
              const prevSecao = idx > 0 ? displayRespostas[idx - 1]?.secao : undefined;
              const showSecao = Boolean(r.secao && r.secao !== prevSecao);
              const isCalibracaoPt =
                r.tipo === "calibracao" ||
                (displayTipo === "CALIBRACAO" &&
                  r.tipo !== "check" &&
                  r.tipo !== "medicao" &&
                  (r.valorConfigurado != null || (r.leituras?.length ?? 0) > 0));
              const isMedicao =
                r.tipo === "medicao" ||
                ((displayTipo === "TSE" || displayTipo === "CALIBRACAO") &&
                  r.tipo !== "check" &&
                  !isCalibracaoPt);
              const isPreventivaCheck =
                displayTipo === "PREVENTIVA" ||
                displayTipo === "RECEBIMENTO" ||
                displayTipo === "QUALIFICACAO" ||
                ((displayTipo === "TSE" || displayTipo === "CALIBRACAO") && r.tipo === "check");

              return (
                <div key={r.id ?? idx} style={{ display: "grid", gap: 6 }}>
                  {showSecao && (
                    <div
                      style={{
                        marginTop: idx === 0 ? 0 : 10,
                        fontSize: 12,
                        fontWeight: 700,
                        letterSpacing: "0.02em",
                        color: "oklch(0.4 0.04 250)",
                        borderBottom: "1px solid oklch(0.92 0.01 250)",
                        paddingBottom: 4,
                      }}
                    >
                      {r.secao}
                    </div>
                  )}
                  {isCalibracaoPt ? (
                    <div style={{ display: "grid", gap: 6 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "baseline" }}>
                        <span style={{ fontSize: 13, fontWeight: 600, minWidth: 140 }}>
                          {r.pergunta}
                          {r.toleranciaTexto ? (
                            <span style={{ fontWeight: 500, color: "oklch(0.45 0.03 250)", marginLeft: 8 }}>
                              tol {r.toleranciaTexto}
                            </span>
                          ) : null}
                        </span>
                        {congelado ? (
                          <span style={{ fontSize: 13 }}>
                            L: {(r.leituras ?? []).filter((v) => v != null).join(" / ") || "—"}
                            {" · "}média {r.media ?? r.valorMedido ?? "—"}
                            {r.erroPct != null ? ` · erro ${r.erroPct}%` : ""}
                            {r.erroAbs != null ? ` (Δ ${r.erroAbs})` : ""}
                            {r.incertezaExpandida != null ? ` · U=${r.incertezaExpandida}` : ""}
                            {r.correcaoPadrao != null ? ` · corr=${r.correcaoPadrao}` : ""}
                            {" · "}
                            {r.status === "NAO_AVALIADO" ? "não avaliado" : r.status}
                          </span>
                        ) : (
                          <>
                            {[0, 1, 2].map((li) => (
                              <input
                                key={li}
                                type="number"
                                step="any"
                                placeholder={`M${li + 1}`}
                                value={r.leituras?.[li] ?? ""}
                                onChange={(e) => {
                                  const v = e.target.value === "" ? undefined : Number(e.target.value);
                                  setRespostas((prev) =>
                                    prev.map((x, i) => {
                                      if (i !== idx) return x;
                                      const leituras = [...(x.leituras ?? [undefined, undefined, undefined])];
                                      while (leituras.length < 3) leituras.push(undefined);
                                      leituras[li] = v;
                                      return { ...x, leituras };
                                    }),
                                  );
                                }}
                                style={{ ...fieldStyle, width: 96 }}
                              />
                            ))}
                            <span style={{ fontSize: 12, color: "oklch(0.45 0.03 250)" }}>
                              méd {r.media ?? "—"}
                              {r.correcaoPadrao != null ? ` · corr ${r.correcaoPadrao}` : ""}
                              {r.mediaCorrigida != null && r.correcaoPadrao
                                ? ` → ${r.mediaCorrigida}`
                                : ""}
                              {r.erroPct != null ? ` · ${r.erroPct}%` : ""}
                              {r.incertezaExpandida != null ? ` · U=${r.incertezaExpandida}` : ""}
                              {r.media != null
                                ? r.status === "REPROVADO"
                                  ? " · NC"
                                  : r.status === "NAO_AVALIADO"
                                    ? " · não avaliado"
                                    : " · OK"
                                : ""}
                            </span>
                          </>
                        )}
                      </div>
                      {!congelado && (
                        <input
                          placeholder="Obs."
                          value={r.observacao ?? ""}
                          onChange={(e) =>
                            setRespostas((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, observacao: e.target.value } : x)),
                            )
                          }
                          style={fieldStyle}
                        />
                      )}
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1fr 1fr",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <span style={{ fontSize: 13 }}>{r.pergunta}</span>
                      {congelado ? (
                        <span style={{ fontSize: 13 }}>
                          {r.tipo === "medicao" || isMedicao
                            ? `${r.valorMedido ?? "—"}`
                            : r.status === "SIM"
                              ? "C"
                              : r.status === "NAO"
                                ? "N.C"
                                : r.status === "NA"
                                  ? "N.A"
                                  : r.status === "NAO_AVALIADO"
                                    ? "não avaliado"
                                    : r.status}
                        </span>
                      ) : r.tipo === "medicao" || (isMedicao && r.tipo !== "check") ? (
                        <input
                          type="number"
                          step="any"
                          placeholder="Medido"
                          value={r.valorMedido ?? ""}
                          onChange={(e) => {
                            const v = e.target.value === "" ? undefined : Number(e.target.value);
                            setRespostas((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, valorMedido: v } : x)),
                            );
                          }}
                          style={fieldStyle}
                        />
                      ) : (
                        <select
                          value={r.status}
                          onChange={(e) =>
                            setRespostas((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, status: e.target.value } : x)),
                            )
                          }
                          style={fieldStyle}
                        >
                          {isPreventivaCheck ? (
                            <>
                              <option value="SIM">C — Conforme</option>
                              <option value="NAO">N.C — Não conforme</option>
                              <option value="NA">N.A — Não aplicável</option>
                            </>
                          ) : (
                            <>
                              <option value="SIM">Sim</option>
                              <option value="NAO">Não</option>
                              <option value="NA">N/A</option>
                            </>
                          )}
                        </select>
                      )}
                      {congelado ? (
                        <span style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>{r.observacao ?? "—"}</span>
                      ) : (
                        <input
                          placeholder="Obs."
                          value={r.observacao ?? ""}
                          onChange={(e) =>
                            setRespostas((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, observacao: e.target.value } : x)),
                            )
                          }
                          style={fieldStyle}
                        />
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === "resultado" && (
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <FieldLabel>Resultado</FieldLabel>
            <Badge tone={displayResultado}>{displayResultado}</Badge>
          </div>
          {viewMode && laudo?.dataExecucao && (
            <div style={{ fontSize: 13, color: "oklch(0.5 0.02 250)" }}>
              Executado em {formatarDataCivil(laudo.dataExecucao)}
            </div>
          )}
          <div style={{ fontSize: 13 }}>
            <strong>{displayRespostas.filter((r) => r.status === "NAO" || r.status === "REPROVADO").length}</strong>{" "}
            não-conformidade(s) ·{" "}
            <strong>{displayRespostas.filter((r) => r.status === "NAO_AVALIADO").length}</strong> não avaliado(s)
          </div>
          {viewMode && laudo?.finalizadoPorNome && (
            <div style={{ fontSize: 12, color: "oklch(0.45 0.03 250)" }}>
              Finalizado por {laudo.finalizadoPorNome}
              {laudo.finalizadoEm ? ` em ${new Date(laudo.finalizadoEm).toLocaleString("pt-BR")}` : ""}.
              A identificação de quem finalizou não constitui assinatura digital certificada.
            </div>
          )}
          {!locked && !viewMode && (
            <span data-bb-save="">
              <Btn type="button" onClick={() => void salvar()}>
                Salvar rascunho
              </Btn>
            </span>
          )}
          {!locked && viewMode && !(viewMode && laudo && laudo.statusDocumento === "FINAL") && (
            <span data-bb-save="">
              <Btn type="button" onClick={() => void salvarRascunhoExistente()}>
                Salvar rascunho
              </Btn>
            </span>
          )}
        </div>
      )}

      <ConfirmModal
        open={confirmOs}
        title="Gerar OS Corretiva"
        message="Será criada uma OS corretiva agregando todas as não-conformidades deste laudo."
        confirmLabel="Gerar OS"
        onConfirm={() => gerarOs()}
        onCancel={() => setConfirmOs(false)}
      />
    </div>
  );
}
