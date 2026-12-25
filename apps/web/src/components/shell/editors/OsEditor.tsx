"use client";

import { Children, cloneElement, isValidElement, useCallback, useEffect, useId, useMemo, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { Err, FieldLabel, fieldStyle } from "@/components/ui/aion-ui";
import { api, openBlobAutenticado } from "@/lib/api";
import { labelAcaoOS, labelStatusOS } from "@/lib/os-ui";
import { OsItemDialogs, type OsItemMeta } from "@/components/os/OsItemDialogs";
import { OsActionDialogs } from "@/components/os/OsActionDialogs";
import { OsImpressaoDialog } from "@/components/os/OsImpressaoDialog";
import { OsEtiquetaDialog } from "@/components/os/OsEtiquetaDialog";
import { AtendimentoExternoPanel } from "@/components/os/AtendimentoExternoPanel";
import { labelResponsavel, useSession } from "@/lib/session";
import { LABEL_DESTINO_FISICO, SLA_HORAS } from "@aion/shared";
import { useWindowStore } from "@/store/windows";
import { carregarOsDominios, nomesDominio, type OsDominiosMap } from "@/lib/os-dominios";
import { DialogoVeil } from "@/components/ws/DialogoVeil";
import { limparSeloEdicao } from "@/components/ws/limpar-selo";
import { useRecordMode } from "@/components/ws/RecordModeContext";

interface Colaborador {
  id: string;
  nome: string;
  funcao?: string | null;
  cargo?: string | null;
  sobrecarga?: boolean;
}

interface OsItem {
  id: string;
  tipo: string;
  descricao: string;
  quantidade: number;
  valorUnitario?: number | null;
  origemMaterial?: string | null;
  naturezaCusto?: string | null;
  estornado?: boolean;
  meta?: OsItemMeta | null;
}

interface TimelineItem {
  id: string;
  tipo: string;
  acao: string;
  texto?: string | null;
  visibilidade?: string;
  createdAt: string;
  autor?: string | null;
}

interface OsDetail {
  numero: number;
  codigo: string;
  status: string;
  prioridade: string;
  slaHoras?: number;
  slaLimite?: string | null;
  slaEstourado?: boolean;
  tipo?: string;
  oficina?: string | null;
  complexidade?: string | null;
  projeto?: string | null;
  observacaoRequisicao?: string | null;
  pendencia?: string | null;
  diagnostico?: string | null;
  servicoRealizado?: string | null;
  resultadoAtendimento?: string | null;
  condicaoFinal?: string | null;
  motivoAguardo?: string | null;
  identificacaoPendente?: boolean;
  equipamentoParado?: boolean;
  textoConclusaoPublico?: string | null;
  pedidoReaberturaJustificativa?: string | null;
  atribuicaoVersao?: number;
  versaoRegistro?: number;
  abertura?: string;
  fechamento?: string | null;
  createdBy?: { nome?: string } | null;
  planoManutencao?: { id: string; codigo: number; descricao: string } | null;
  equipamento?: { tag: string; nome: string; condicaoUso?: string; setor?: { nome: string } } | null;
  setor?: { nome: string } | null;
  responsavel?: { id: string; nome: string } | null;
  itens?: OsItem[];
  timeline?: TimelineItem[];
  anexos?: Array<{ id: string; nomeArquivo: string; visibilidade: string }>;
  solicitacao?: { protocolo?: string | null; solicitanteNome?: string | null } | null;
}

type StatusAcao = "fechar" | "cancelar" | "reabrir" | "aguardar";
type ItemAba =
  | "ocorrencia"
  | "mao"
  | "material"
  | "pendencia"
  | "externo-item"
  | "procedimento"
  | "certificado"
  | "foto"
  | "assinatura"
  | "anexos"
  | "auditoria"
  | null;

type CertOs = {
  id: string;
  numero: string;
  dataExecucao?: string | null;
  descricao: string;
  observacao: string;
  situacao: string;
  revisaoNumero?: number | null;
};

const TIPOS_COM_LAUDO = new Set(["PREVENTIVA", "CALIBRACAO", "TSE", "QUALIFICACAO"]);
const ORANGE = "var(--aion-primary)";

const ORANGE_BTNS: Array<{ id: Exclude<ItemAba, null>; label: string }> = [
  { id: "ocorrencia", label: "Ocorrência/Serviço" },
  { id: "mao", label: "Mão de Obra" },
  { id: "material", label: "Material" },
  { id: "pendencia", label: "Pendência" },
  { id: "externo-item", label: "Serviço Externo" },
  { id: "procedimento", label: "Procedimento" },
  { id: "certificado", label: "Certificado" },
  { id: "foto", label: "Foto" },
  { id: "assinatura", label: "Assinatura" },
  { id: "anexos", label: "Anexos" },
];

export function OsEditor({
  numero,
  codigo,
  onDone,
  windowId,
}: {
  numero: number;
  codigo: string;
  onDone: () => void;
  windowId?: string;
}) {
  const open = useWindowStore((s) => s.open);
  const { locked } = useRecordMode();
  const session = useSession();
  const verValores = Boolean(session?.permissoes?.verValoresFinanceiros);
  const [os, setOs] = useState<OsDetail | null>(null);
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([]);
  const [dadosAberto, setDadosAberto] = useState(true);
  const [itensAberto, setItensAberto] = useState(true);
  const [itemAba, setItemAba] = useState<ItemAba>(null);
  const [alocacao, setAlocacao] = useState<"INTERNA" | "EXTERNA">("INTERNA");
  const [oficina, setOficina] = useState("");
  const [complexidade, setComplexidade] = useState("");
  const [projeto, setProjeto] = useState("");
  const [pendencia, setPendencia] = useState("");
  const [diagnostico, setDiagnostico] = useState("");
  const [servico, setServico] = useState("");
  const [resultado, setResultado] = useState("");
  const [condicaoFinal, setCondicaoFinal] = useState("");
  const [textoPublico, setTextoPublico] = useState("");
  const [pecasEstoque, setPecasEstoque] = useState<
    Array<{ codigo: string; descricao: string; disponivel: number; unidade?: string; almoxarifado?: string }>
  >([]);
  const [destinoFisico, setDestinoFisico] = useState("");
  const [comentario, setComentario] = useState("");
  const [visComentario, setVisComentario] = useState<"PUBLICO" | "INTERNO">("PUBLICO");
  const [responsavelId, setResponsavelId] = useState("");
  const [prioridadeTecnica, setPrioridadeTecnica] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [conflito, setConflito] = useState<{ message?: string; versaoAtual?: number; alteradoPor?: string; alteradoEm?: string | null; diferencas?: string[] } | null>(null);
  const [verDiff, setVerDiff] = useState(false);
  const [statusModal, setStatusModal] = useState<StatusAcao | null>(null);
  const [busy, setBusy] = useState(false);
  const [dominios, setDominios] = useState<OsDominiosMap | null>(null);
  const [impressaoAberta, setImpressaoAberta] = useState(false);
  const [etiquetaAberta, setEtiquetaAberta] = useState(false);
  const [certsOs, setCertsOs] = useState<CertOs[]>([]);

  const load = useCallback(async () => {
    const data = await api<OsDetail>(`/os/${numero}`);
    setOs(data);
    setPendencia(data.pendencia ?? "");
    setDiagnostico(data.diagnostico ?? "");
    setServico(data.servicoRealizado ?? "");
    setResultado(data.resultadoAtendimento ?? "");
    setCondicaoFinal(data.condicaoFinal ?? "");
    setTextoPublico(data.textoConclusaoPublico ?? "");
    setResponsavelId(data.responsavel?.id ?? "");
    setPrioridadeTecnica(data.prioridade ?? "");
    setOficina(data.oficina ?? "");
    setComplexidade(data.complexidade ?? "");
    setProjeto(data.projeto ?? "");
    const certs = await api<CertOs[]>(`/laudos/os/${numero}/certificados`).catch(() => [] as CertOs[]);
    setCertsOs(certs);
  }, [numero]);

  useEffect(() => {
    const onSave = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string; closeAfter?: boolean }>).detail;
      if (windowId && detail?.id && detail.id !== windowId) return;
      void salvar(Boolean(detail?.closeAfter));
    };
    window.addEventListener("bb-ws-save", onSave);
    return () => window.removeEventListener("bb-ws-save", onSave);
  });

  useEffect(() => {
    void load().catch((e) => setErro(e instanceof Error ? e.message : "Erro"));
    api<Colaborador[]>("/os/responsaveis")
      .then(setColaboradores)
      .catch(() => undefined);
    api<{ items: Array<{ codigo: string; descricao: string; disponivel: number; unidade?: string; almoxarifado?: string }> }>(
      "/estoque/itens?pageSize=100",
    )
      .then((r) => setPecasEstoque(r.items ?? []))
      .catch(() => undefined);
    carregarOsDominios()
      .then(setDominios)
      .catch(() => undefined);
  }, [load]);

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setErro(null);
    try {
      await fn();
      await load();
    } catch (e) {
      const body = (e as { body?: { code?: string; message?: string; versaoAtual?: number; alteradoPor?: string; alteradoEm?: string | null; diferencas?: string[] } }).body;
      if (body?.code === "VERSAO") {
        setVerDiff(false);
        setConflito(body);
      }
      else setErro(e instanceof Error ? e.message : "Erro");
    } finally {
      setBusy(false);
    }
  }

  async function salvar(fecharJanela = false, forcar = false) {
    if (locked) return;
    await run(async () => {
      const saved = await api<{ versaoRegistro?: number }>(`/os/${numero}/execucao`, {
        method: "PATCH",
        body: JSON.stringify({
          diagnostico,
          servicoRealizado: servico,
          resultadoAtendimento: resultado,
          pendencia: pendencia || null,
          oficina: oficina || null,
          complexidade: complexidade || null,
          projeto: projeto || null,
          versaoRegistro: os?.versaoRegistro,
          forcar,
        }),
      });
      if (saved?.versaoRegistro != null) setOs((prev) => (prev ? { ...prev, versaoRegistro: saved.versaoRegistro } : prev));
      window.dispatchEvent(new Event("bb-os-atualizada"));
      setConflito(null);
      if (prioridadeTecnica && prioridadeTecnica !== os?.prioridade) {
        await api(`/os/${numero}/triagem`, {
          method: "PATCH",
          body: JSON.stringify({ prioridade: prioridadeTecnica }),
        });
      }
      if (responsavelId && responsavelId !== os?.responsavel?.id) {
        await api(`/os/${numero}/atribuir`, {
          method: "PATCH",
          body: JSON.stringify({
            responsavelId,
            expectedResponsavelId: os?.responsavel?.id ?? null,
            expectedVersao: os?.atribuicaoVersao,
          }),
        });
      }
      setMsg("OS salva");
      if (fecharJanela) onDone();
    });
  }

  async function confirmarStatus(justificativa?: string) {
    if (!statusModal || busy) return;
    const acao = statusModal;
    if (acao === "fechar") {
      if (!servico.trim() || !resultado.trim() || !condicaoFinal) {
        setErro("Para concluir, informe serviço realizado, resultado e a condição final do equipamento.");
        setStatusModal(null);
        setItemAba("ocorrencia");
        return;
      }
    }
    setBusy(true);
    try {
      await api(`/os/${numero}/status`, {
        method: "PATCH",
        body: JSON.stringify(
          acao === "fechar"
            ? {
                acao,
                servicoRealizado: servico,
                resultadoAtendimento: resultado,
                condicaoFinal,
                textoConclusaoPublico: textoPublico || undefined,
                diagnostico,
                justificativa,
              }
            : {
                acao,
                justificativa,
                destinoFisico: acao === "cancelar" || acao === "reabrir" ? destinoFisico || undefined : undefined,
              },
        ),
      });
      setStatusModal(null);
      setErro(null);
      if (acao === "fechar" || acao === "cancelar") onDone();
      else {
        setMsg(acao === "reabrir" ? "OS reaberta." : `OS ${acao}`);
        await load();
      }
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
      setStatusModal(null);
    } finally {
      setBusy(false);
    }
  }

  const totais = useMemo(() => {
    const itens = os?.itens ?? [];
    const soma = (tipo: string) =>
      itens
        .filter((i) => i.tipo === tipo && !i.estornado)
        .reduce((acc, i) => acc + Number(i.quantidade || 0) * Number(i.valorUnitario || 0), 0);
    const mao = soma("MAO_DE_OBRA");
    const mat = soma("MATERIAL");
    const ext = soma("SERVICO_EXTERNO");
    return { mao, mat, ext, total: mao + mat + ext };
  }, [os]);

  if (erro && !os) return <div className="bb-screen" style={{ padding: 16 }}><Err>{erro}</Err></div>;
  if (!os) return <div className="bb-screen" style={{ padding: 16, color: "var(--bb-text-muted)" }}>Carregando OS…</div>;

  const tag = os.equipamento?.tag ?? "";
  const aberturaLog = (os.timeline ?? []).find((t) => t.acao === "ABERTURA");
  const abertaPor = aberturaLog?.autor ?? os.solicitacao?.solicitanteNome ?? "—";
  const slaHoras = os.slaHoras ?? SLA_HORAS[(os.prioridade as keyof typeof SLA_HORAS) ?? "MEDIA"] ?? 24;
  const prioLabel = `${labelPrio(os.prioridade)} (MÁX. ${slaHoras} HS)`;
  const encerrada = os.status === "CONCLUIDA" || os.status === "CANCELADA";

  return (
    <div className="bb-screen" style={{ display: "flex", flexDirection: "column", height: "100%", flex: 1, minHeight: 0, background: "var(--bb-surface)", color: "var(--bb-text)", position: "relative" }}>
      <h1 className="bb-screen-title" style={{ padding: "8px 14px 0" }}>Ordem de serviço {os.codigo || codigo}</h1>
      <div style={{ flex: 1, overflow: "auto", minHeight: 0 }}>
        {erro && (
          <div style={{ padding: "8px 14px" }}>
            <Err>{erro}</Err>
          </div>
        )}
        {conflito && (
          <DialogoVeil labelledBy="os-conflito">
            <div className="bb-dialog">
              <h2 id="os-conflito">{conflito.message}</h2>
              <p>
                Versão no servidor: {conflito.versaoAtual ?? "—"}. Alterado por {conflito.alteradoPor ?? "outra pessoa"}
                {conflito.alteradoEm ? ` às ${new Date(conflito.alteradoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : ""}.
              </p>
              {verDiff && (
                <ul>
                  {(conflito.diferencas?.length ? conflito.diferencas : ["Sem diferença de campo nesta gravação."]).map((linha) => (
                    <li key={linha}>{linha}</li>
                  ))}
                </ul>
              )}
              <div className="bb-dialog-actions">
                <button type="button" className="bb-btn" onClick={() => { setConflito(null); setVerDiff(false); void load().then(() => window.setTimeout(() => limparSeloEdicao(windowId), 0)); }}>
                  Recarregar
                </button>
                <button type="button" className="bb-btn" onClick={() => setVerDiff(true)}>
                  Ver diferenças
                </button>
                {!locked && (
                  <button type="button" className="bb-btn is-primary" onClick={() => void salvar(false, true)}>
                    Manter as minhas e salvar
                  </button>
                )}
              </div>
            </div>
          </DialogoVeil>
        )}
        {msg && (
          <div style={{ padding: "8px 14px", fontSize: 12, fontWeight: 600, color: "#2f7d4a" }}>{msg}</div>
        )}
        {os.pedidoReaberturaJustificativa && (
          <div style={{ margin: "8px 14px", padding: 8, background: "#fff6e5", fontSize: 12, borderRadius: 4 }}>
            Pedido de reabertura: {os.pedidoReaberturaJustificativa}
          </div>
        )}

        <Section title="Dados da OS" open={dadosAberto} onToggle={() => setDadosAberto((v) => !v)}>
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1.3fr 1fr 1.2fr 1.2fr", gap: "8px 12px" }}>
            <FichaField label="Número da OS">
              <input readOnly value={os.codigo || codigo} className="bb-field" style={inp} />
              {os.planoManutencao && (
                <a href={`/gestao/planos-manutencao/${os.planoManutencao.id}`} style={{ fontSize: 12, fontWeight: 700 }}>
                  Plano {os.planoManutencao.codigo}
                </a>
              )}
            </FichaField>
            <FichaField label="Situação">
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                {(os.status === "ABERTA" || os.status === "NAO_ATRIBUIDA") && (
                  <button
                    type="button"
                    title="Iniciar atendimento"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await api(`/os/${numero}/status`, { method: "PATCH", body: JSON.stringify({ acao: "iniciar" }) });
                        setMsg("Em atendimento");
                      })
                    }
                    style={iconBtn}
                  >
                    ▶
                  </button>
                )}
                <input readOnly value={labelStatusOS(os.status).toUpperCase()} className="bb-field" style={{ ...inp, flex: 1 }} />
              </div>
            </FichaField>
            <FichaField label="OS Pai">
              <input readOnly value="" placeholder="" className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Alocação">
              <div style={{ display: "flex", gap: 14, alignItems: "center", height: 28, fontSize: 12 }}>
                <label style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <input type="radio" checked={alocacao === "INTERNA"} onChange={() => setAlocacao("INTERNA")} />
                  Interna
                </label>
                <label style={{ display: "flex", gap: 4, alignItems: "center" }}>
                  <input type="radio" checked={alocacao === "EXTERNA"} onChange={() => setAlocacao("EXTERNA")} />
                  Externa
                </label>
              </div>
            </FichaField>
            <FichaField label="Aberta por">
              <input readOnly value={abertaPor} className="bb-field" style={inp} />
            </FichaField>

            <FichaField label="Abertura">
              <input readOnly value={fmtDt(os.abertura)} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Encerramento">
              <input readOnly value={fmtDt(os.fechamento)} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Data Parada">
              <input readOnly value={os.equipamentoParado ? fmtDt(os.abertura, true) : ""} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Hora Parada">
              <input readOnly value={os.equipamentoParado ? fmtHora(os.abertura) : ""} className="bb-field" style={inp} />
            </FichaField>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <FichaField label="Data Funcionamento">
                <input readOnly value={os.fechamento && !os.equipamentoParado ? fmtDt(os.fechamento, true) : ""} className="bb-field" style={inp} />
              </FichaField>
              <FichaField label="Hora Funcionamento">
                <input readOnly value={os.fechamento && !os.equipamentoParado ? fmtHora(os.fechamento) : ""} className="bb-field" style={inp} />
              </FichaField>
            </div>
          </div>

          <FichaField label="Setor" style={{ marginTop: 8 }}>
            <input readOnly value={os.equipamento?.setor?.nome ?? os.setor?.nome ?? "—"} className="bb-field" style={inp} />
          </FichaField>

          <FichaField label="Projeto" style={{ marginTop: 8 }}>
            <select aria-label="Projeto" value={projeto} onChange={(e) => setProjeto(e.target.value)} className="bb-field" style={inp}>
              <option value="">Selecione …</option>
              {nomesDominio(dominios, "PROJETO").map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </FichaField>

          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1.4fr 1.2fr", gap: 12, marginTop: 8 }}>
            <FichaField label="Oficina *" required>
              <select aria-label="Oficina" value={oficina} onChange={(e) => setOficina(e.target.value)} className="bb-field" style={inp}>
                <option value="">Selecione …</option>
                {nomesDominio(dominios, "OFICINA", [os.oficina]).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </FichaField>
            <FichaField label="Tipo *" required>
              <input readOnly value={os.tipo?.replace(/_/g, " ") ?? "—"} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Prioridade *" required>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={prioDot(os.prioridade)} />
                <select aria-label="Prioridade" value={prioridadeTecnica} onChange={(e) => setPrioridadeTecnica(e.target.value)} className="bb-field" style={{ ...inp, flex: 1 }}>
                  <option value="BAIXA">BAIXA (MÁX. {SLA_HORAS.BAIXA} HS)</option>
                  <option value="MEDIA">MÉDIA (MÁX. {SLA_HORAS.MEDIA} HS)</option>
                  <option value="ALTA">ALTA (MÁX. {SLA_HORAS.ALTA} HS)</option>
                  <option value="URGENTE">URGENTE (MÁX. {SLA_HORAS.URGENTE} HS)</option>
                </select>
              </div>
            </FichaField>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr 0.8fr 1.2fr", gap: 12, marginTop: 8 }}>
            <FichaField label="Responsável *" required>
              <select aria-label="Responsável" value={responsavelId} onChange={(e) => setResponsavelId(e.target.value)} className="bb-field" style={inp}>
                <option value="">Selecione …</option>
                {colaboradores.map((c) => (
                  <option key={c.id} value={c.id}>
                    {labelResponsavel(c)}
                    {c.sobrecarga ? " (sobrecarga)" : ""}
                  </option>
                ))}
              </select>
            </FichaField>
            <FichaField label="Complexidade">
              <select aria-label="Complexidade" value={complexidade} onChange={(e) => setComplexidade(e.target.value)} className="bb-field" style={inp}>
                <option value="">Selecione …</option>
                {nomesDominio(dominios, "COMPLEXIDADE", [os.complexidade]).map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </FichaField>
            <FichaField label="Requisição">
              <input readOnly value={os.solicitacao?.protocolo ?? ""} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Requisitante">
              <input readOnly value={os.solicitacao?.solicitanteNome ?? ""} className="bb-field" style={inp} />
            </FichaField>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 8 }}>
            <FichaField label="Observações">
              <textarea value={diagnostico} onChange={(e) => setDiagnostico(e.target.value)} rows={4} className="bb-field" style={area} />
            </FichaField>
            <FichaField label="Observação da Requisição">
              <textarea readOnly value={os.observacaoRequisicao ?? ""} rows={4} style={{ ...area, background: "#fafafa" }} />
            </FichaField>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginTop: 8 }}>
            <FichaField label="Mão de Obra">
              <input readOnly value={brl(totais.mao, verValores)} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Materiais">
              <input readOnly value={brl(totais.mat, verValores)} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Serviço Externo">
              <input readOnly value={brl(totais.ext, verValores)} className="bb-field" style={inp} />
            </FichaField>
            <FichaField label="Total">
              <input readOnly value={brl(totais.total, verValores)} className="bb-field" style={inp} />
            </FichaField>
          </div>
          <div style={{ fontSize: 12, color: "var(--bb-text-muted)", marginTop: 4 }}>
            Equipamento: {os.equipamento ? `${os.equipamento.nome} (${os.equipamento.tag})` : "Chamado do setor (sem TAG)"}
            {prioLabel ? ` · SLA ${prioLabel}` : ""}
          </div>
        </Section>

        {alocacao === "EXTERNA" && (
          <div style={{ padding: "8px 14px 0" }}>
            <AtendimentoExternoPanel numero={numero} />
          </div>
        )}

        <Section title="Itens da OS" open={itensAberto} onToggle={() => setItensAberto((v) => !v)}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", marginBottom: 10 }}>
            {ORANGE_BTNS.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setItemAba((cur) => (cur === b.id ? null : b.id))}
                style={orangeBtn(itemAba === b.id)}
              >
                {b.label}
              </button>
            ))}
          </div>

          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #e5e5e5", color: "#666", textAlign: "left" }}>
                <th style={th}> </th>
                <th style={th}>Data</th>
                <th style={th}>Descrição</th>
                <th style={th}>Observação</th>
                <th style={{ ...th, textAlign: "right" }}>Quantidade</th>
                <th style={{ ...th, textAlign: "right" }}>Valor</th>
                <th style={{ ...th, textAlign: "right" }}>Total</th>
              </tr>
            </thead>
            <tbody>
              {(os.timeline ?? [])
                .filter((t) => t.acao === "ABERTURA")
                .map((t) => (
                  <tr key={t.id} style={{ background: "#f4f4f4" }}>
                    <td style={td} />
                    <td style={td}>{fmtDt(t.createdAt)}</td>
                    <td style={td}>ABERTURA DE CHAMADO</td>
                    <td style={td}>{t.texto ?? ""}</td>
                    <td style={td} />
                    <td style={td} />
                    <td style={{ ...td, textAlign: "right" }}>{verValores ? "0,00" : "—"}</td>
                  </tr>
                ))}
              {(os.itens ?? []).map((item) => (
                <tr key={item.id}>
                  <td style={td} />
                  <td style={td} />
                  <td style={td}>{item.descricao}</td>
                  <td style={td}>
                    {item.origemMaterial === "ESTOQUE"
                      ? "estoque"
                      : item.origemMaterial === "COMPRA_DIRETA"
                        ? "compra direta"
                        : item.tipo.replace(/_/g, " ")}
                    {item.estornado ? " · estornado" : ""}
                  </td>
                  <td style={{ ...td, textAlign: "right" }}>{item.quantidade}</td>
                  <td style={{ ...td, textAlign: "right" }}>{brl(Number(item.valorUnitario || 0), verValores)}</td>
                  <td style={{ ...td, textAlign: "right" }}>
                    {brl(Number(item.quantidade || 0) * Number(item.valorUnitario || 0), verValores)}
                  </td>
                </tr>
              ))}
              {certsOs.map((c) => (
                <tr key={c.id} style={{ background: itemAba === "certificado" ? "#fff7ed" : undefined }}>
                  <td style={td}>
                    <button
                      type="button"
                      className="bb-btn"
                      title="Abrir laudo"
                      onClick={() =>
                        open({
                          kind: "laudo",
                          title: `Laudo ${c.numero}`,
                          payload: { id: c.id },
                          mode: "consultar",
                        })
                      }
                    >
                      Abrir
                    </button>
                  </td>
                  <td style={td}>{c.dataExecucao ? new Date(c.dataExecucao).toLocaleDateString("pt-BR") : "—"}</td>
                  <td style={td}>Certificado · {c.descricao}</td>
                  <td style={td}>
                    {c.observacao}
                    {c.revisaoNumero ? ` · Rev. ${c.revisaoNumero}` : ""}
                    {" · "}
                    <button
                      type="button"
                      className="bb-btn"
                      onClick={() =>
                        void openBlobAutenticado(`/laudos/${c.id}/certificado.pdf?calculos=1`).catch((err) =>
                          setErro(err instanceof Error ? err.message : "Erro ao abrir PDF"),
                        )
                      }
                    >
                      PDF
                    </button>
                  </td>
                  <td style={td} />
                  <td style={td} />
                  <td style={td} />
                </tr>
              ))}
            </tbody>
          </table>
          {itemAba === "certificado" && (
            <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                className="bb-btn is-primary"
                onClick={() =>
                  open({
                    kind: "laudo",
                    title: `Novo certificado · OS ${os.numero}`,
                    payload: {
                      tipo: os.tipo && TIPOS_COM_LAUDO.has(os.tipo) ? os.tipo : "CALIBRACAO",
                      equipamentoTag: tag,
                      osNumero: os.numero,
                      fluxoAnalise: true,
                    },
                    mode: "alterar",
                  })
                }
              >
                Novo certificado
              </button>
              <span style={{ fontSize: 12, color: "#666" }}>
                {certsOs.length} certificado{certsOs.length === 1 ? "" : "s"} nesta OS
              </span>
            </div>
          )}
        </Section>
      </div>

      <div
        data-bb-footer=""
        className="bb-win-footer"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <button type="button" style={roundNav} title="Anterior" disabled>
          ‹
        </button>
        <button type="button" style={roundNav} title="Próxima" disabled>
          ›
        </button>
        <button type="button" style={ghostBtn} onClick={() => setItemAba("auditoria")}>
          Auditoria
        </button>
        <button type="button" style={ghostBtn} onClick={() => setEtiquetaAberta(true)}>
          Etiqueta
        </button>
        <div className="bb-footer-risk" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {!encerrada && (
            <button type="button" style={ghostBtn} onClick={() => setStatusModal("cancelar")}>
              Cancelar OS
            </button>
          )}
          {encerrada && (
            <button type="button" style={ghostBtn} onClick={() => setStatusModal("reabrir")}>
              Reabrir
            </button>
          )}
        </div>
        <div className="bb-footer-actions" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <button type="button" style={ghostBtn} onClick={() => setImpressaoAberta(true)}>
            Imprimir
          </button>
          {!encerrada && (
            <button
              type="button"
              style={ghostBtn}
              disabled={busy}
              onClick={() => {
                if (!servico.trim() || !resultado.trim() || !condicaoFinal) {
                  setErro("Para concluir, informe serviço realizado, resultado e a condição final (botão Ocorrência/Serviço).");
                  setItemAba("ocorrencia");
                  return;
                }
                setStatusModal("fechar");
              }}
            >
              Fechar OS
            </button>
          )}
          <button type="button" style={ghostBtn} onClick={onDone}>
            Cancelar
          </button>
          {!locked && (
            <button type="button" style={ghostBtn} data-bb-save="" disabled={busy} onClick={() => void salvar(true)}>
              Salvar e Fechar
            </button>
          )}
          {!locked && (
            <button type="button" style={solidOrange} data-bb-save="" disabled={busy} onClick={() => void salvar(false)}>
              {busy ? "Salvando…" : "Salvar"}
            </button>
          )}
        </div>
      </div>

      {itemAba === "auditoria" && (
        <div
          style={{
            position: "absolute",
            inset: 40,
            background: "white",
            zIndex: 2,
            overflow: "auto",
            border: "1px solid #eee",
            boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
            padding: 16,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
            <strong>Auditoria</strong>
            <button type="button" style={ghostBtn} onClick={() => setItemAba(null)}>
              Fechar
            </button>
          </div>
          <div style={{ display: "grid", gap: 8 }}>
            {(os.timeline ?? []).map((t) => (
              <div key={t.id} style={{ padding: 8, border: "1px solid #eee", borderRadius: 4, fontSize: 12 }}>
                <strong>{labelAcaoOS(t.acao)}</strong>
                <span style={{ float: "right", color: "var(--bb-text-muted)" }}>{fmtDt(t.createdAt)}</span>
                {t.texto && <div style={{ marginTop: 4 }}>{t.texto}</div>}
                {t.autor && <div style={{ color: "var(--bb-text-muted)", marginTop: 2 }}>{t.autor}</div>}
              </div>
            ))}
            <textarea
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              rows={3}
              className="bb-field" style={area}
              placeholder="Mensagem ou nota interna"
            />
            <div style={{ display: "flex", gap: 8 }}>
              <select aria-label="Visibilidade do comentário" value={visComentario} onChange={(e) => setVisComentario(e.target.value as "PUBLICO" | "INTERNO")} className="bb-field" style={inp}>
                <option value="PUBLICO">Público</option>
                <option value="INTERNO">Interno</option>
              </select>
              <button
                type="button"
                style={orangeBtn(true)}
                disabled={busy || !comentario.trim()}
                onClick={() =>
                  void run(async () => {
                    await api(`/os/${numero}/comentarios`, {
                      method: "POST",
                      body: JSON.stringify({ texto: comentario, visibilidade: visComentario }),
                    });
                    setComentario("");
                    setMsg("Mensagem registrada");
                  })
                }
              >
                Enviar
              </button>
            </div>
          </div>
        </div>
      )}

      <OsItemDialogs
        open={itemAba === "ocorrencia" || itemAba === "mao" || itemAba === "material" ? itemAba : null}
        ctx={{
          numero,
          codigo: os.codigo || codigo,
          statusLabel: labelStatusOS(os.status),
          alocacao,
          abertura: os.abertura,
          setorNome: os.equipamento?.setor?.nome ?? os.setor?.nome ?? "—",
          responsavelId: os.responsavel?.id,
        }}
        itens={(os.itens ?? []).map((i) => ({
          id: i.id,
          tipo: i.tipo,
          descricao: i.descricao,
          quantidade: Number(i.quantidade),
          valorUnitario: i.valorUnitario,
          origemMaterial: i.origemMaterial,
          meta: i.meta ?? null,
        }))}
        colaboradores={colaboradores}
        pecas={pecasEstoque}
        dominios={dominios}
        aberturaChamado={
          aberturaLog
            ? { descricao: "ABERTURA DE CHAMADO", em: aberturaLog.createdAt }
            : os.abertura
              ? { descricao: "ABERTURA DE CHAMADO", em: os.abertura }
              : undefined
        }
        onClose={() => setItemAba(null)}
        onSaved={async () => {
          await load();
          setMsg("Registro incluído");
        }}
      />

      <OsActionDialogs
        open={
          itemAba === "pendencia" ||
          itemAba === "externo-item" ||
          itemAba === "procedimento" ||
          itemAba === "foto" ||
          itemAba === "assinatura" ||
          itemAba === "anexos"
            ? itemAba
            : null
        }
        ctx={{
          numero,
          codigo: os.codigo || codigo,
          statusLabel: labelStatusOS(os.status),
          alocacao,
          abertura: os.abertura,
          setorNome: os.equipamento?.setor?.nome ?? os.setor?.nome ?? "—",
          responsavelId: os.responsavel?.id,
        }}
        itens={(os.itens ?? []).map((i) => ({
          id: i.id,
          tipo: i.tipo,
          descricao: i.descricao,
          quantidade: Number(i.quantidade),
          valorUnitario: i.valorUnitario,
          origemMaterial: i.origemMaterial,
          meta: i.meta ?? null,
        }))}
        anexos={os.anexos ?? []}
        osTipo={os.tipo}
        equipamentoTag={tag}
        hospitalNome={session?.estabelecimentoNome}
        slaAtendimento={os.slaHoras != null ? `${os.slaHoras}h` : ""}
        slaSolucao={os.slaHoras != null ? `${os.slaHoras}h` : ""}
        dominios={dominios}
        onClose={() => setItemAba(null)}
        onSaved={async () => {
          await load();
          setMsg("Registro incluído");
        }}
        onOpenChecklist={(procedimentoId) => {
          open({
            kind: "laudo",
            title: `Laudo · OS ${os.numero}`,
            payload: {
              tipo: os.tipo && TIPOS_COM_LAUDO.has(os.tipo) ? os.tipo : "PREVENTIVA",
              equipamentoTag: tag,
              osNumero: os.numero,
              procedimentoId,
            },
            mode: "alterar",
          });
        }}
        onImprimir={() => setImpressaoAberta(true)}
      />

      <OsImpressaoDialog
        open={impressaoAberta}
        numero={numero}
        codigo={os.codigo || codigo}
        podeMonetario={verValores}
        onClose={() => setImpressaoAberta(false)}
      />
      <OsEtiquetaDialog
        open={etiquetaAberta}
        tag={os.equipamento?.tag && os.equipamento.tag !== "—" ? os.equipamento.tag : null}
        osCodigo={os.codigo || codigo}
        onClose={() => setEtiquetaAberta(false)}
      />

      <ConfirmModal
        open={statusModal === "fechar"}
        title="Concluir ordem de serviço"
        message="Confirma a conclusão? A condição do equipamento será a que você escolheu — a OS concluída não torna o equipamento apto sozinha."
        confirmLabel="Concluir"
        onConfirm={(j) => confirmarStatus(j)}
        onCancel={() => setStatusModal(null)}
      />
      <ConfirmModal
        open={statusModal === "aguardar"}
        title="Colocar em aguardo"
        message="O motivo fica no histórico e o solicitante vê que o atendimento está pausado."
        confirmLabel="Aguardar"
        requireJustification
        justificationLabel="Motivo de aguardo"
        justificationOptions={nomesDominio(dominios, "MOTIVO_AGUARDO")}
        onConfirm={(j) => confirmarStatus(j)}
        onCancel={() => setStatusModal(null)}
      />
      <ConfirmModal
        open={statusModal === "cancelar"}
        title="Cancelar ordem de serviço"
        message={`A OS ${os.codigo} será cancelada. Material baixado NÃO volta sozinho — confirme o destino físico.`}
        confirmLabel="Cancelar OS"
        danger
        requireJustification
        justificationLabel="Motivo de cancelamento / baixa"
        justificationOptions={nomesDominio(dominios, "MOTIVO_CANCELAMENTO")}
        onConfirm={(j) => confirmarStatus(j)}
        onCancel={() => setStatusModal(null)}
      >
        <div style={{ marginBottom: 14 }}>
          <FieldLabel>Destino físico do material</FieldLabel>
          <select aria-label="Destino físico do material" value={destinoFisico} onChange={(e) => setDestinoFisico(e.target.value)} style={fieldStyle}>
            <option value="">Selecione se houve baixa</option>
            {(Object.keys(LABEL_DESTINO_FISICO) as Array<keyof typeof LABEL_DESTINO_FISICO>).map((k) => (
              <option key={k} value={k}>
                {LABEL_DESTINO_FISICO[k]}
              </option>
            ))}
          </select>
        </div>
      </ConfirmModal>
      <ConfirmModal
        open={statusModal === "reabrir"}
        title="Efetivar reabertura"
        message="Reabrir não devolve material automaticamente. Confirme o destino físico se houve baixa."
        confirmLabel="Reabrir"
        requireJustification
        justificationLabel="Motivo de reabertura"
        justificationOptions={nomesDominio(dominios, "MOTIVO_REABERTURA")}
        onConfirm={(j) => confirmarStatus(j)}
        onCancel={() => setStatusModal(null)}
      >
        <div style={{ marginBottom: 14 }}>
          <FieldLabel>Destino físico do material</FieldLabel>
          <select aria-label="Destino físico do material" value={destinoFisico} onChange={(e) => setDestinoFisico(e.target.value)} style={fieldStyle}>
            <option value="">Selecione se houve baixa</option>
            {(Object.keys(LABEL_DESTINO_FISICO) as Array<keyof typeof LABEL_DESTINO_FISICO>).map((k) => (
              <option key={k} value={k}>
                {LABEL_DESTINO_FISICO[k]}
              </option>
            ))}
          </select>
        </div>
      </ConfirmModal>
    </div>
  );
}

function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <div style={{ borderBottom: "1px solid #eee" }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "8px 14px",
          background: "#f7f7f7",
          border: 0,
          cursor: "pointer",
          textAlign: "left",
        }}
      >
        <span style={{ color: ORANGE, fontSize: 12 }}>{open ? "▼" : "▶"}</span>
        <strong style={{ fontSize: 13 }}>{title}</strong>
      </button>
      {open && <div style={{ padding: "12px 14px 16px" }}>{children}</div>}
    </div>
  );
}

function rotularCampo(node: ReactNode, labelId: string, obrigatorio: boolean, locked: boolean): ReactNode {
  return Children.map(node, (child) => {
    if (!isValidElement(child)) return child;
    const tipo = child.type;
    if (tipo === "input" || tipo === "select" || tipo === "textarea") {
      const props = child.props as { type?: string; "aria-labelledby"?: string; readOnly?: boolean; disabled?: boolean };
      const isChoice =
        tipo === "input" && (props.type === "radio" || props.type === "checkbox" || props.type === "hidden" || props.type === "button");
      const lockProps =
        locked && !isChoice
          ? tipo === "select"
            ? { disabled: true }
            : { readOnly: true }
          : locked && isChoice && props.type !== "hidden" && props.type !== "button"
            ? { disabled: true }
            : {};
      if (isChoice && !locked) return child;
      if (props["aria-labelledby"] && !locked) return child;
      return cloneElement(child as ReactElement<{ "aria-labelledby"?: string; "aria-required"?: boolean; readOnly?: boolean; disabled?: boolean }>, {
        ...(props["aria-labelledby"] ? {} : { "aria-labelledby": labelId }),
        ...(obrigatorio && !locked ? { "aria-required": true } : {}),
        ...lockProps,
      });
    }
    const filhos = (child.props as { children?: ReactNode }).children;
    if (filhos == null) return child;
    return cloneElement(child as ReactElement<{ children?: ReactNode }>, {}, rotularCampo(filhos, labelId, obrigatorio, locked));
  });
}

function FichaField({
  label,
  required,
  children,
  style,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const labelId = useId();
  const { locked } = useRecordMode();
  const texto = label.replace(/\s*\*$/, "");
  const obrigatorio = Boolean(required) || /\*$/.test(label.trim());
  return (
    <div className="bb-field-stack" style={style}>
      <label id={labelId} className={obrigatorio ? "bb-label bb-req-label" : "bb-label"}>
        {texto}
      </label>
      {rotularCampo(children, labelId, obrigatorio, locked)}
    </div>
  );
}

function labelPrio(p?: string) {
  if (p === "URGENTE") return "URGENTE";
  if (p === "ALTA") return "ALTA";
  if (p === "BAIXA") return "BAIXA";
  return "MÉDIA";
}

function prioDot(p?: string): CSSProperties {
  const bg = p === "URGENTE" || p === "ALTA" ? "#e74c3c" : p === "BAIXA" ? "#ccc" : "#f4d03f";
  return { width: 12, height: 12, borderRadius: "50%", background: bg, flexShrink: 0 };
}

function fmtDt(v?: string | null, soData = false) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return soData ? d.toLocaleDateString("pt-BR") : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function fmtHora(v?: string | null) {
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function brl(n: number, ver: boolean) {
  if (!ver) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

const inp: CSSProperties = {
  height: "var(--bb-ctl-h)",
  width: "100%",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius-s)",
  padding: "0 var(--bb-pad-x)",
  fontSize: "var(--bb-fs-base)",
  backgroundColor: "var(--bb-surface)",
  boxSizing: "border-box",
  color: "var(--bb-text)",
};

const area: CSSProperties = {
  ...inp,
  height: "auto",
  padding: 8,
  resize: "vertical",
  fontFamily: "inherit",
};

const th: CSSProperties = { padding: "6px 8px", fontWeight: 600 };
const td: CSSProperties = { padding: "6px 8px", borderBottom: "1px solid #f0f0f0" };

function orangeBtn(active: boolean): CSSProperties {
  return {
    background: ORANGE,
    color: "white",
    border: `1px solid ${active ? "var(--aion-primary-hover)" : ORANGE}`,
    borderRadius: 3,
    padding: "6px 10px",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    boxShadow: active ? "inset 0 0 0 1px #fff6" : undefined,
  };
}

const ghostBtn: CSSProperties = {
  height: "var(--bb-ctl-h)",
  backgroundColor: "var(--bb-surface)",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius)",
  padding: "0 12px",
  fontSize: "var(--bb-fs-base)",
  fontWeight: 600,
  cursor: "pointer",
  boxSizing: "border-box",
};

const solidOrange: CSSProperties = {
  ...orangeBtn(true),
  padding: "6px 16px",
};

const roundNav: CSSProperties = {
  width: 28,
  height: 28,
  borderRadius: "50%",
  border: "1px solid #ddd",
  background: "white",
  cursor: "pointer",
};

const iconBtn: CSSProperties = {
  width: "var(--bb-ctl-h)",
  height: "var(--bb-ctl-h)",
  border: "1px solid var(--bb-border-control)",
  backgroundColor: "var(--bb-surface)",
  cursor: "pointer",
  borderRadius: "var(--bb-radius-s)",
  fontSize: 12,
};
