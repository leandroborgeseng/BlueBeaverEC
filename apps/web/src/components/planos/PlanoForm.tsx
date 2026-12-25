"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { validationItems } from "@/store/workspace-logic.mjs";
import { EquipLookup } from "@/components/ws/EquipLookup";
import { useWorkspaceStore } from "@/store/windows";
import { useRouter } from "next/navigation";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { DialogoVeil } from "@/components/ws/DialogoVeil";
import { limparSeloEdicao } from "@/components/ws/limpar-selo";
import {
  corpoPlano,
  destinoAposSalvarPlano,
  diferencasVisiveis,
  formularioPlano,
  janelaDoPlanoCriado,
  linhasRh,
} from "./plano-payload";
import { carregarOsDominios, nomesDominio, type OsDominiosMap } from "@/lib/os-dominios";
import { useCan, useSession } from "@/lib/session";
import {
  ABRANGENCIAS,
  FILTROS_RONDA_EQ,
  FILTROS_RONDA_SETOR,
  PARAMETROS,
  REGRAS,
  TIPOS,
  UNIDADES,
  podeProgramar,
} from "./programa";
import { Badge, Btn, DataTable, Empty, Err, FieldLabel, PageHeader, Panel, fieldStyle, td, th } from "@/components/ui/aion-ui";
import { BbDate } from "@/components/ws/BbDate";
import { useRecordMode } from "@/components/ws/RecordModeContext";
import { BbMultiSelect } from "@/components/ws/BbMultiSelect";
import { ErroCarga, GradeSkeleton } from "@/components/ws/tela";

type Opt = { id: string; nome: string };
type Proc = { id: string; nome: string; ativo?: boolean };
type Eq = { id: string; tag: string; nome: string };
type Est = { id: string; codigo?: string; descricao: string; unidade?: string };

const vazio = {
  descricao: "",
  status: "ATIVO",
  abrirComoExterna: false,
  abrangencia: "EQUIPAMENTOS",
  rondaSetores: "TODOS",
  rondaEquipamentos: "TODOS",
  tipoAtividade: "PREVENTIVA",
  oficina: "",
  prioridade: "MEDIA",
  responsavelId: "",
  ocorrenciaPadrao: "",
  causaPadrao: "",
  pendenciaPadrao: "",
  procedimentoId: "",
  fornecedorServicoExternoId: "",
  contratoId: "",
  observacao: "",
  exigirChecklist: false,
  monitoramentoCorporativo: false,
  usaPeriodicidadeTempo: true,
  periodicidadeAcordadaFornecedor: false,
  periodicidadeValor: 6,
  periodicidadeUnidade: "MES",
  notificarDiasAntes: 7,
  periodicidadeIdealValor: "" as number | "",
  periodicidadeIdealUnidade: "",
  notificarIdealDiasAntes: "" as number | "",
  regraSabado: "ABRIR",
  regraDomingo: "ABRIR",
  regraFeriado: "ABRIR",
  usarFechamentoQualquerOs: false,
  parametroProxima: "PADRAO",
  emailsExternos: "",
};

type Form = typeof vazio & { codigo?: number };

const ABA_CAMPO: Record<string, string> = {
  periodicidadeValor: "Periodicidade",
  periodicidadeUnidade: "Periodicidade",
  parametroProxima: "Periodicidade",
  notificarDiasAntes: "Periodicidade",
};

export function PlanoForm({
  planoId,
  windowId,
  onDone,
}: {
  planoId: "novo" | string;
  windowId?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const me = useSession();
  const podeAdministrar = useCan("os", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const administra = podeProgramar(me?.perfil) && podeAdministrar;
  const { locked } = useRecordMode();
  const editavel = administra && !locked;
  const [carga, setCarga] = useState<"loading" | "error" | "ready">(planoId === "novo" ? "ready" : "loading");
  const [erroCarga, setErroCarga] = useState<string | null>(null);
  const [aba, setAba] = useState<"geral" | "periodicidade" | "rh" | "materiais" | "cobertura" | "log">("geral");
  const [form, setForm] = useState<Form>(vazio);
  const [versaoRegistro, setVersaoRegistro] = useState<number | null>(null);
  const [conflito, setConflito] = useState<{ message?: string; versaoAtual?: number; alteradoPor?: string; alteradoEm?: string | null; diferencas?: string[] } | null>(null);
  const [verDiff, setVerDiff] = useState(false);
  const [oferta, setOferta] = useState<{ fields: Record<string, string> } | null>(null);
  const discardDraft = useWorkspaceStore((s) => s.discardDraft);
  const writeDraft = useWorkspaceStore((s) => s.writeDraft);
  const updateWindow = useWorkspaceStore((s) => s.update);
  const closeWindow = useWorkspaceStore((s) => s.close);
  const closeTab = useWorkspaceStore((s) => s.closeTab);
  const setDirty = useWorkspaceStore((s) => s.setDirty);
  const [erro, setErro] = useState("");
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [dom, setDom] = useState<OsDominiosMap | null>(null);
  const [colabs, setColabs] = useState<Opt[]>([]);
  const [procs, setProcs] = useState<Proc[]>([]);
  const [forns, setForns] = useState<Opt[]>([]);
  const [contratos, setContratos] = useState<Array<{ id: string; numero?: string; descricao?: string }>>([]);
  const [setores, setSetores] = useState<Opt[]>([]);
  const [equips, setEquips] = useState<Eq[]>([]);
  const [estoque, setEstoque] = useState<Est[]>([]);
  const [rh, setRh] = useState<Array<{ servico: string; quantidade: string }>>([]);
  const [mats, setMats] = useState<Array<{ estoqueItemId: string; quantidade: number; descricao?: string; unidade?: string }>>([]);
  const [obs, setObs] = useState<Array<{ colaboradorId?: string; usuarioId?: string; nome?: string }>>([]);
  const [rondaSetores, setRondaSetores] = useState<string[]>([]);
  const [rondaEqs, setRondaEqs] = useState<string[]>([]);
  const [previa, setPrevia] = useState<Array<{ dataPrevistaOriginal: string; dataProgramada: string }>>([]);
  const [log, setLog] = useState<Array<Record<string, unknown>>>([]);
  const [cobertura, setCobertura] = useState<Array<Record<string, unknown>>>([]);
  const [novaData, setNovaData] = useState("");
  const [novoAlvo, setNovoAlvo] = useState("");
  const [alvoTag, setAlvoTag] = useState("");
  const [rondaTag, setRondaTag] = useState("");
  const [servico, setServico] = useState("");
  const [horas, setHoras] = useState("01:00");
  const [produto, setProduto] = useState("");
  const [qtd, setQtd] = useState(1);

  function set<K extends keyof Form>(k: K, val: Form[K]) {
    setForm((f) => ({ ...f, [k]: val }));
  }

  useEffect(() => {
    void Promise.all([
      carregarOsDominios().then(setDom),
      api<Opt[]>("/colaboradores").then(setColabs).catch(() => undefined),
      api<Proc[]>("/procedimentos-laudo").then((rows) => setProcs(rows.filter((p) => p.ativo !== false))).catch(() => undefined),
      api<{ items?: Opt[] } | Opt[]>("/fornecedores").then((r) => setForns(Array.isArray(r) ? r : r.items ?? [])).catch(() => undefined),
      api<{ items?: Array<{ id: string; numero?: string; descricao?: string }> }>("/contratos").then((r) => setContratos(r.items ?? [])).catch(() => undefined),
      api<Opt[]>("/setores").then(setSetores).catch(() => undefined),
      api<{ items: Eq[] }>("/equipamentos?pageSize=200").then((r) => setEquips(r.items)).catch(() => undefined),
      api<{ items: Est[] }>("/estoque/itens?pageSize=100").then((r) => setEstoque(r.items)).catch(() => undefined),
    ]);
  }, []);

  const recarregarDoServidor = useCallback(async () => {
    if (planoId === "novo") {
      setCarga("ready");
      setErroCarga(null);
      return;
    }
    setCarga("loading");
    setErroCarga(null);
    try {
      const p = await api<Form & { itens?: Array<Record<string, unknown>>; versaoRegistro?: number }>(`/planos-manutencao/${planoId}`);
      setForm(formularioPlano(vazio, { ...p, periodicidadeValor: p.periodicidadeValor ?? 1 }));
      setVersaoRegistro(p.versaoRegistro ?? 1);
      setCobertura(p.itens ?? []);
      const [rhRows, matRows, obsRows, rondaRows, logRows] = await Promise.all([
        api<{ items: Array<{ servico: string; quantidade: string }> }>(`/planos-manutencao/${planoId}/rh`),
        api<Array<{ estoqueItemId: string; quantidade: number; estoqueItem?: Est }>>(`/planos-manutencao/${planoId}/materiais`),
        api<Array<{ colaboradorId?: string; usuarioId?: string; colaborador?: Opt; usuario?: Opt }>>(`/planos-manutencao/${planoId}/observadores`),
        api<Array<{ setorId?: string; equipamentoId?: string }>>(`/planos-manutencao/${planoId}/ronda-alvos`),
        api<{ items: Array<Record<string, unknown>> }>(`/planos-manutencao/${planoId}/log`),
      ]);
      setRh(linhasRh(rhRows.items));
      setMats(matRows.map((m) => ({ estoqueItemId: m.estoqueItemId, quantidade: Number(m.quantidade), descricao: m.estoqueItem?.descricao, unidade: m.estoqueItem?.unidade })));
      setObs(obsRows.map((o) => ({ colaboradorId: o.colaboradorId ?? undefined, usuarioId: o.usuarioId ?? undefined, nome: o.colaborador?.nome ?? o.usuario?.nome })));
      setRondaSetores(rondaRows.map((r) => r.setorId).filter((x): x is string => Boolean(x)));
      setRondaEqs(rondaRows.map((r) => r.equipamentoId).filter((x): x is string => Boolean(x)));
      setLog(logRows.items);
      void api<Array<{ dataPrevistaOriginal: string; dataProgramada: string }>>(`/planos-manutencao/${planoId}/previa-datas`).then(setPrevia).catch(() => undefined);
      window.setTimeout(() => limparSeloEdicao(windowId), 0);
      setCarga("ready");
    } catch (e) {
      setErroCarga(e instanceof Error ? e.message : "Não foi possível carregar o plano.");
      setCarga("error");
    }
  }, [planoId, windowId]);

  useEffect(() => {
    if (planoId === "novo") return;
    void recarregarDoServidor();
  }, [planoId, recarregarDoServidor]);

  async function salvar(fechar: boolean, forcar = false) {
    if (!editavel) return;
    if (planoId !== "novo" && (carga !== "ready" || versaoRegistro == null)) return;
    setErro("");
    setCampos({});
    if (planoId === "novo") ignorarRascunho.current = true;
    const body = corpoPlano(form, { novo: planoId === "novo", versaoRegistro, forcar });
    try {
      let id = planoId;
      let criado: { id: string; codigo?: number | null } | null = null;
      if (planoId === "novo") {
        criado = await api<{ id: string; codigo?: number }>("/planos-manutencao", { method: "POST", body: JSON.stringify(body) });
        id = criado.id;
        if (criado.codigo != null) setForm((f) => ({ ...f, codigo: criado?.codigo ?? undefined }));
      } else {
        const salvo = await api<{ versaoRegistro?: number }>(`/planos-manutencao/${planoId}`, { method: "PATCH", body: JSON.stringify(body) });
        if (salvo?.versaoRegistro != null) setVersaoRegistro(salvo.versaoRegistro);
      }
      setConflito(null);
      discardDraft(planoId === "novo" ? "plano:novo" : `plano:${planoId}`);
      await api(`/planos-manutencao/${id}/rh`, { method: "PUT", body: JSON.stringify({ items: linhasRh(rh) }) });
      await api(`/planos-manutencao/${id}/materiais`, { method: "PUT", body: JSON.stringify({ items: mats.map((m) => ({ estoqueItemId: m.estoqueItemId, quantidade: m.quantidade })) }) });
      await api(`/planos-manutencao/${id}/observadores`, { method: "PUT", body: JSON.stringify({ items: obs.map((o) => ({ colaboradorId: o.colaboradorId, usuarioId: o.usuarioId })) }) });
      if (form.abrangencia === "RONDA") {
        await api(`/planos-manutencao/${id}/ronda-alvos`, { method: "PUT", body: JSON.stringify({ setorIds: rondaSetores, equipamentoIds: rondaEqs }) });
      }
      const destino = destinoAposSalvarPlano({
        fechar,
        planoId,
        windowId,
        criadoId: criado?.id ?? null,
      });
      if (criado && windowId && destino.atualizarJanelaCriada) {
        updateWindow(windowId, janelaDoPlanoCriado(criado));
      }
      window.setTimeout(() => limparSeloEdicao(windowId), 0);
      if (destino.fecharJanela) {
        // Limpa dirty antes do requestClose da FloatingWindow, senão o diálogo de “alterações não salvas” reabre.
        if (windowId) setDirty(windowId, false, 0);
        if (onDone) onDone();
        else if (windowId) closeWindow(windowId);
      }
      if (destino.fecharAbaKey) {
        const tab = useWorkspaceStore.getState().tabs.find((t) => t.key === destino.fecharAbaKey);
        if (tab) {
          setDirty(tab.id, false, 0);
          closeTab(tab.id);
        }
      }
      if (destino.navegarPara) router.push(destino.navegarPara);
      else if (destino.substituirRota) router.replace(destino.substituirRota);
    } catch (e) {
      if (planoId === "novo") ignorarRascunho.current = false;
      const err = e as Error & { body?: { campos?: Record<string, string>; code?: string; message?: string; versaoAtual?: number; alteradoPor?: string; alteradoEm?: string | null; diferencas?: string[] } };
      if (err.body?.code === "VERSAO") {
        setVerDiff(false);
        setConflito(err.body);
        return;
      }
      setCampos(err.body?.campos ?? {});
      setErro(err.message);
    }
  }

  useEffect(() => {
    const onSave = (ev: Event) => {
      const detail = (ev as CustomEvent<{ id?: string; closeAfter?: boolean }>).detail;
      const st = useWorkspaceStore.getState();
      const win = st.windows.find((w) => w.id === detail?.id);
      const tab = st.tabs.find((t) => t.id === detail?.id);
      const dono =
        (win?.kind === "plano" && String(win.payload?.id ?? "") === planoId) ||
        tab?.key === "/gestao/planos-manutencao/novo" ||
        tab?.key === `/gestao/planos-manutencao/${planoId}`;
      if (detail?.id && !dono) return;
      void salvar(Boolean(detail?.closeAfter));
    };
    window.addEventListener("bb-ws-save", onSave);
    return () => window.removeEventListener("bb-ws-save", onSave);
  });

  const chave = planoId === "novo" ? "plano:novo" : `plano:${planoId}`;
  const rascunhoPronto = useRef(false);
  const ignorarRascunho = useRef(false);

  useEffect(() => {
    rascunhoPronto.current = false;
    const atual = useWorkspaceStore.getState().drafts[chave];
    setOferta(atual?.fields.descricao || atual?.fields.oficina ? atual : null);
    const id = window.setTimeout(() => {
      rascunhoPronto.current = true;
    }, 0);
    return () => window.clearTimeout(id);
  }, [chave]);

  useEffect(() => {
    if (planoId !== "novo") return;
    if (!rascunhoPronto.current && !form.descricao && !form.oficina) return;
    const timer = window.setTimeout(() => {
      if (ignorarRascunho.current) return;
      const campos = { descricao: form.descricao, oficina: form.oficina };
      writeDraft(chave, campos);
      const tab = useWorkspaceStore.getState().tabs.find((t) => t.key === "/gestao/planos-manutencao/novo");
      if (tab) writeDraft(tab.id, campos);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [form.descricao, form.oficina, planoId, chave, writeDraft]);

  const banner = validationItems(campos, ABA_CAMPO);
  useEffect(() => {
    if (!banner.firstId) return;
    const item = banner.items[0];
    if (item?.tab === "Periodicidade") setAba("periodicidade");
    else setAba("geral");
    const id = banner.firstId;
    requestAnimationFrame(() => document.getElementById(`plano-${id}`)?.focus());
  }, [banner.text]);

  const ultimoDiaOk = form.periodicidadeUnidade === "MES" || form.periodicidadeUnidade === "ANO";
  const hint = (k: string) => campos[k] ? <span style={{ color: "var(--aion-danger)", fontSize: 12 }}>{campos[k]}</span> : null;

  const tituloPlano =
    planoId === "novo"
      ? "Novo plano de manutenção"
      : form.codigo != null
        ? `Plano ${form.codigo}`
        : `Plano ${planoId}`;

  if (planoId !== "novo" && carga === "loading") {
    return (
      <div className="bb-screen" style={{ paddingBottom: 72 }}>
        <PageHeader title={tituloPlano} subtitle="Carregando plano…" actions={<Btn href="/gestao/planos-manutencao" variant="ghost">Voltar</Btn>} />
        <GradeSkeleton linhas={10} />
      </div>
    );
  }

  if (planoId !== "novo" && carga === "error") {
    return (
      <div className="bb-screen" style={{ paddingBottom: 72 }}>
        <PageHeader title={tituloPlano} subtitle="Falha ao carregar" actions={<Btn href="/gestao/planos-manutencao" variant="ghost">Voltar</Btn>} />
        <ErroCarga texto={erroCarga ?? "Não foi possível carregar o plano."} onRetry={() => void recarregarDoServidor()} />
      </div>
    );
  }

  return (
    <div className="bb-screen" style={{ paddingBottom: 72 }}>
      <PageHeader
        title={tituloPlano}
        subtitle="Código só leitura. A situação vale para a geração das OS."
        actions={<Btn href="/gestao/planos-manutencao" variant="ghost">Voltar</Btn>}
      />
      {erro && <Err>{erro}</Err>}
      {oferta && (
        <div role="status" className="bb-session-note" style={{ position: "static", marginBottom: 12 }}>
          Há um rascunho não salvo deste plano.
          <button
            type="button"
            className="bb-btn is-primary"
            onClick={() => {
              setForm((f) => ({ ...f, descricao: oferta.fields.descricao ?? f.descricao, oficina: oferta.fields.oficina ?? f.oficina }));
              setOferta(null);
            }}
          >
            Recuperar
          </button>
          <button
            type="button"
            className="bb-btn"
            onClick={() => {
              discardDraft(planoId === "novo" ? "plano:novo" : `plano:${planoId}`);
              setOferta(null);
            }}
          >
            Descartar
          </button>
        </div>
      )}
      {conflito && (
        <DialogoVeil labelledBy="plano-conflito">
          <div className="bb-dialog">
            <h2 id="plano-conflito">{conflito.message}</h2>
            <p>Versão no servidor: {conflito.versaoAtual ?? "—"}. Alterado por {conflito.alteradoPor ?? "outra pessoa"}.</p>
            {verDiff && (
              <ul>
                {(() => {
                  const linhas = diferencasVisiveis(conflito.diferencas);
                  return (linhas.length ? linhas : ["Sem diferença de campo nesta gravação."]).map((linha) => (
                    <li key={linha}>{linha}</li>
                  ));
                })()}
              </ul>
            )}
            <div className="bb-dialog-actions">
              <button type="button" className="bb-btn" onClick={() => setVerDiff(true)}>Ver diferenças</button>
              <button type="button" className="bb-btn" onClick={() => { setConflito(null); setVerDiff(false); void recarregarDoServidor(); }}>Recarregar</button>
              {!locked && <button type="button" className="bb-btn is-primary" onClick={() => void salvar(false, true)}>Manter as minhas e salvar</button>}
            </div>
          </div>
        </DialogoVeil>
      )}
      {banner.count > 0 && (
        <div role="alert" style={{ background: "#fde4e1", color: "#8f1d14", padding: "8px 12px", borderRadius: 6, marginBottom: 12 }}>
          {banner.text}
          {banner.items.map((item) => (
            <button
              key={item.id}
              type="button"
              style={{ background: "none", border: 0, color: "var(--bb-link)", fontWeight: 700, cursor: "pointer" }}
              onClick={() => {
                setAba(item.tab === "Periodicidade" ? "periodicidade" : "geral");
                requestAnimationFrame(() => document.getElementById(`plano-${item.id}`)?.focus());
              }}
            >
              {item.field} ({item.tab})
            </button>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "120px 1fr 180px", gap: 12, marginBottom: 12 }}>
        <div>
          <FieldLabel htmlFor="plano-codigo">Código</FieldLabel>
          <input id="plano-codigo" readOnly value={planoId === "novo" ? (form.codigo ?? "automático") : (form.codigo != null ? String(form.codigo) : "…")} style={fieldStyle} />
        </div>
        <div>
          <FieldLabel htmlFor="plano-descricao"><span className="bb-req-label">Descrição</span></FieldLabel>
          <input id="plano-descricao" aria-required="true" value={form.descricao} onChange={(e) => set("descricao", e.target.value)} style={{ ...fieldStyle, background: "var(--bb-required)", borderColor: "var(--bb-required-border)" }} disabled={!editavel} />
          {hint("descricao")}
        </div>
        <div>
          <FieldLabel>Situação</FieldLabel>
          <select aria-label="Situação" value={form.status} onChange={(e) => set("status", e.target.value)} style={fieldStyle} disabled={!editavel}>
            <option value="ATIVO">Ativo</option>
            <option value="PAUSADO">Pausado</option>
            <option value="INATIVO">Inativo</option>
          </select>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {(
          [
            ["geral", "Geral", false],
            ["periodicidade", "Periodicidade", false],
            ["rh", "Recursos humanos", false],
            ["materiais", "Materiais", false],
            ["cobertura", "Cobertura", planoId === "novo"],
            ["log", "Log", planoId === "novo"],
          ] as const
        ).map(([k, label, off]) => (
          <Btn
            key={k}
            size="sm"
            variant={aba === k ? "primary" : "ghost"}
            disabled={off}
            title={off ? "Disponível depois de salvar o plano." : undefined}
            onClick={() => setAba(k)}
          >
            {label}
          </Btn>
        ))}
      </div>

      {aba === "geral" && (
        <Panel title="Dados da OS gerada">
          <label style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <input type="checkbox" checked={form.abrirComoExterna} onChange={(e) => set("abrirComoExterna", e.target.checked)} disabled={!editavel} />
            Abrir OS como externa
          </label>
          <FieldLabel>Abrangência</FieldLabel>
          <select aria-label="Abrangência" value={form.abrangencia} onChange={(e) => set("abrangencia", e.target.value)} style={fieldStyle} disabled={!editavel}>
            {ABRANGENCIAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {hint("abrangencia")}
          {form.abrangencia === "RONDA" && (
            <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
              <div>
                <FieldLabel>Setores a inspecionar</FieldLabel>
                <select aria-label="Setores a inspecionar" value={form.rondaSetores} onChange={(e) => set("rondaSetores", e.target.value)} style={fieldStyle} disabled={!editavel}>
                  {FILTROS_RONDA_SETOR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                {form.rondaSetores === "SELECIONADOS" && (
                  <BbMultiSelect
                    ariaLabel="Setores selecionados da ronda"
                    label="setores"
                    value={rondaSetores}
                    onChange={setRondaSetores}
                    disabled={!editavel}
                    options={setores.map((s) => ({ value: s.id, label: s.nome }))}
                  />
                )}
              </div>
              <div>
                <FieldLabel>Equipamentos a inspecionar</FieldLabel>
                <select aria-label="Equipamentos a inspecionar" value={form.rondaEquipamentos} onChange={(e) => set("rondaEquipamentos", e.target.value)} style={fieldStyle} disabled={!editavel}>
                  {FILTROS_RONDA_EQ.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                {form.rondaEquipamentos === "SELECIONADOS" && (
                  <>
                    <BbMultiSelect
                      ariaLabel="Equipamentos selecionados da ronda"
                      label="equipamentos"
                      value={rondaEqs}
                      onChange={setRondaEqs}
                      disabled={!editavel}
                      options={equips.map((s) => ({ value: s.id, label: `${s.tag} · ${s.nome}` }))}
                    />
                    <EquipLookup
                      name="rondaEquipamento"
                      codigo={rondaTag}
                      onCodigo={(codigo, item) => {
                        setRondaTag(codigo);
                        if (item && !rondaEqs.includes(item.id)) setRondaEqs([...rondaEqs, item.id]);
                      }}
                    />
                  </>
                )}
              </div>
            </div>
          )}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
            <div>
              <FieldLabel>Oficina</FieldLabel>
              <select aria-label="Oficina" value={form.oficina} onChange={(e) => set("oficina", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">Selecione</option>
                {nomesDominio(dom, "OFICINA", [form.oficina]).map((n) => <option key={n}>{n}</option>)}
              </select>
              {hint("oficina")}
            </div>
            <div>
              <FieldLabel>Tipo de atividade</FieldLabel>
              <select aria-label="Tipo de atividade" value={form.tipoAtividade} onChange={(e) => set("tipoAtividade", e.target.value)} style={fieldStyle} disabled={!editavel}>
                {TIPOS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Responsável</FieldLabel>
              <select aria-label="Responsável" value={form.responsavelId} onChange={(e) => set("responsavelId", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">Selecione</option>
                {colabs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              {hint("responsavelId")}
            </div>
            <div>
              <FieldLabel>Prioridade</FieldLabel>
              <select aria-label="Prioridade" value={form.prioridade} onChange={(e) => set("prioridade", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="BAIXA">Baixa</option>
                <option value="MEDIA">Média</option>
                <option value="ALTA">Alta</option>
                <option value="URGENTE">Urgente</option>
              </select>
            </div>
            <div>
              <FieldLabel>Ocorrência</FieldLabel>
              <select aria-label="Ocorrência" value={form.ocorrenciaPadrao} onChange={(e) => set("ocorrenciaPadrao", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {nomesDominio(dom, "OCORRENCIA", [form.ocorrenciaPadrao]).map((n) => <option key={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Causa</FieldLabel>
              <select aria-label="Causa" value={form.causaPadrao} onChange={(e) => set("causaPadrao", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {nomesDominio(dom, "CAUSA", [form.causaPadrao]).map((n) => <option key={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Pendência</FieldLabel>
              <select aria-label="Pendência" value={form.pendenciaPadrao} onChange={(e) => set("pendenciaPadrao", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {nomesDominio(dom, "PENDENCIA", [form.pendenciaPadrao]).map((n) => <option key={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Procedimento</FieldLabel>
              <select aria-label="Procedimento" value={form.procedimentoId} onChange={(e) => set("procedimentoId", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {procs.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Serviço externo</FieldLabel>
              <select aria-label="Serviço externo" value={form.fornecedorServicoExternoId} onChange={(e) => set("fornecedorServicoExternoId", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {forns.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
              </select>
            </div>
            <div>
              <FieldLabel>Contrato</FieldLabel>
              <select aria-label="Contrato" value={form.contratoId} onChange={(e) => set("contratoId", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {contratos.map((c) => <option key={c.id} value={c.id}>{c.numero ?? c.descricao ?? c.id}</option>)}
              </select>
            </div>
          </div>
          <FieldLabel htmlFor="plano-obs">Observação</FieldLabel>
          <textarea id="plano-obs" value={form.observacao} onChange={(e) => set("observacao", e.target.value)} style={{ ...fieldStyle, minHeight: 70 }} disabled={!editavel} />
          <label style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <input type="checkbox" checked={form.exigirChecklist} onChange={(e) => set("exigirChecklist", e.target.checked)} disabled={!editavel} />
            Exigir checklist preenchido para fechamento da OS
          </label>
          <label style={{ display: "flex", gap: 8 }}>
            <input type="checkbox" checked={form.monitoramentoCorporativo} onChange={(e) => set("monitoramentoCorporativo", e.target.checked)} disabled={!editavel} />
            Monitoramento corporativo
          </label>
        </Panel>
      )}

      {aba === "periodicidade" && (
        <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: 12 }}>
          <Panel title="Intervalo">
            <label style={{ display: "flex", gap: 8 }}>
              <input type="checkbox" checked={form.usaPeriodicidadeTempo} onChange={(e) => set("usaPeriodicidadeTempo", e.target.checked)} disabled={!editavel} />
              Utilizar periodicidade por intervalo de tempo
            </label>
            <label style={{ display: "flex", gap: 8 }}>
              <input type="checkbox" checked={form.periodicidadeAcordadaFornecedor} onChange={(e) => set("periodicidadeAcordadaFornecedor", e.target.checked)} disabled={!editavel} />
              Periodicidade acordada com o fornecedor (informativa)
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input type="number" min={1} value={form.periodicidadeValor} onChange={(e) => set("periodicidadeValor", Number(e.target.value))} style={fieldStyle} disabled={!editavel} />
              <select aria-label="Unidade da periodicidade" value={form.periodicidadeUnidade} onChange={(e) => set("periodicidadeUnidade", e.target.value)} style={fieldStyle} disabled={!editavel}>
                {UNIDADES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            {hint("periodicidadeValor")}
            <FieldLabel>Notificar responsável N dias antes</FieldLabel>
            <input type="number" min={0} value={form.notificarDiasAntes ?? ""} onChange={(e) => set("notificarDiasAntes", Number(e.target.value))} style={fieldStyle} disabled={!editavel} />
            <FieldLabel>Periodicidade ideal</FieldLabel>
            <div style={{ display: "flex", gap: 8 }}>
              <input type="number" value={form.periodicidadeIdealValor} onChange={(e) => set("periodicidadeIdealValor", e.target.value === "" ? "" : Number(e.target.value))} style={fieldStyle} disabled={!editavel} />
              <select aria-label="Periodicidade ideal" value={form.periodicidadeIdealUnidade} onChange={(e) => set("periodicidadeIdealUnidade", e.target.value)} style={fieldStyle} disabled={!editavel}>
                <option value="">—</option>
                {UNIDADES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
            <FieldLabel>Datas especiais</FieldLabel>
            {([["regraSabado", "Sábado"], ["regraDomingo", "Domingo"], ["regraFeriado", "Feriado"]] as const).map(([k, label]) => (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "100px 1fr", gap: 8, marginBottom: 6 }}>
                <span>{label}</span>
                <select aria-label="Datas especiais" value={form[k]} onChange={(e) => set(k, e.target.value)} style={fieldStyle} disabled={!editavel}>
                  {REGRAS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <Btn href="/config/feriados" variant="ghost" size="sm">Cadastro de feriados</Btn>
            <label style={{ display: "flex", gap: 8, marginTop: 8, color: "var(--aion-muted)" }}>
              <input type="checkbox" checked={false} disabled />
              Indisponível: a próxima data só avança com laudo aprovado
            </label>
            <FieldLabel>Parâmetro para programar próxima manutenção</FieldLabel>
            <select aria-label="Parâmetro para programar próxima manutenção" value={form.parametroProxima} onChange={(e) => set("parametroProxima", e.target.value)} style={fieldStyle} disabled={!editavel}>
              {PARAMETROS.filter(([v]) => v !== "ABERTURA_ULTIMO_DIA_MES" || ultimoDiaOk).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>
            {hint("parametroProxima")}
            <p style={{ color: "var(--aion-muted)", fontSize: 13 }}>Periodicidade por contador: disponível em versão futura.</p>
            <FieldLabel>Observadores</FieldLabel>
            <div style={{ display: "flex", gap: 8 }}>
              <select aria-label="Observadores" id="obs-colab" style={fieldStyle} defaultValue="">
                <option value="">Colaborador</option>
                {colabs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              <Btn size="sm" variant="secondary" onClick={() => {
                const el = document.getElementById("obs-colab") as HTMLSelectElement | null;
                const id = el?.value;
                if (!id) return;
                const nome = colabs.find((c) => c.id === id)?.nome;
                setObs((xs) => [...xs, { colaboradorId: id, nome }]);
              }}>Adicionar</Btn>
            </div>
            <ul>{obs.map((o, i) => <li key={i}>{o.nome ?? o.usuarioId} <button type="button" onClick={() => setObs(obs.filter((_, j) => j !== i))}>remover</button></li>)}</ul>
            <FieldLabel>E-mails externos (separados por ;)</FieldLabel>
            <input value={form.emailsExternos} onChange={(e) => set("emailsExternos", e.target.value)} style={fieldStyle} disabled={!editavel} placeholder="nome@example.test" />
          </Panel>
          <Panel title="Próximas 5 datas">
            {previa.length === 0 && <Empty text="A prévia aparece depois de salvar. A primeira é a próxima data gravada do item." />}
            {previa.length > 0 && <p style={{ marginTop: 0, color: "var(--aion-muted)" }}>A primeira é a próxima data gravada do item.</p>}
            <ol>
              {previa.map((d, i) => (
                <li key={`${d.dataPrevistaOriginal}-${i}`}>
                  prevista {d.dataPrevistaOriginal} · programada {d.dataProgramada}
                </li>
              ))}
            </ol>
          </Panel>
        </div>
      )}

      {aba === "rh" && (
        <Panel title="Recursos humanos">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <select aria-label="Serviço" value={servico} onChange={(e) => setServico(e.target.value)} style={fieldStyle}>
              <option value="">Serviço</option>
              {nomesDominio(dom, "SERVICO").map((n) => <option key={n}>{n}</option>)}
            </select>
            <input value={horas} onChange={(e) => setHoras(e.target.value)} style={{ ...fieldStyle, maxWidth: 100 }} placeholder="hh:mm" />
            <Btn size="sm" disabled={!editavel} onClick={() => servico && setRh([...rh, { servico, quantidade: horas }])}>Incluir</Btn>
          </div>
          <DataTable>
            <thead><tr><th style={th}>Serviço</th><th style={th}>Quantidade</th><th style={th}></th></tr></thead>
            <tbody>
              {rh.map((r, i) => (
                <tr key={i}>
                  <td style={td}>{r.servico}</td>
                  <td style={td}>{r.quantidade}</td>
                  <td style={td}><Btn size="sm" variant="ghost" onClick={() => setRh(rh.filter((_, j) => j !== i))}>remover</Btn></td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <p>Tempo médio de execução: {somaHoras(rh.map((r) => r.quantidade))}</p>
        </Panel>
      )}

      {aba === "materiais" && (
        <Panel title="Materiais">
          <div style={{ display: "flex", gap: 8 }}>
            <select aria-label="Produto" value={produto} onChange={(e) => setProduto(e.target.value)} style={fieldStyle}>
              <option value="">Produto</option>
              {estoque.map((e) => <option key={e.id} value={e.id}>{e.codigo ?? ""} {e.descricao}</option>)}
            </select>
            <input type="number" min={1} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} style={{ ...fieldStyle, maxWidth: 90 }} />
            <Btn size="sm" disabled={!editavel} onClick={() => {
              const item = estoque.find((e) => e.id === produto);
              if (!item) return;
              setMats([...mats.filter((m) => m.estoqueItemId !== item.id), { estoqueItemId: item.id, quantidade: qtd, descricao: item.descricao, unidade: item.unidade }]);
            }}>Incluir</Btn>
          </div>
          <DataTable>
            <thead><tr><th style={th}>Descrição</th><th style={th}>Unidade</th><th style={th}>Quantidade</th><th style={th}></th></tr></thead>
            <tbody>
              {mats.map((m) => (
                <tr key={m.estoqueItemId}>
                  <td style={td}>{m.descricao}</td>
                  <td style={td}>{m.unidade ?? "—"}</td>
                  <td style={td}>{m.quantidade}</td>
                  <td style={td}><Btn size="sm" variant="ghost" onClick={() => setMats(mats.filter((x) => x.estoqueItemId !== m.estoqueItemId))}>remover</Btn></td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Panel>
      )}

      {aba === "cobertura" && (
        <Panel title="Cobertura">
          {planoId === "novo" && <Empty text="Salve o plano para incluir equipamentos ou setores." />}
          {planoId !== "novo" && administra && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              {form.abrangencia === "EQUIPAMENTOS" ? (
                <EquipLookup
                  name="coberturaEquipamento"
                  codigo={alvoTag}
                  onCodigo={(codigo, item) => {
                    setAlvoTag(codigo);
                    setNovoAlvo(item?.id ?? "");
                  }}
                />
              ) : (
                <select aria-label="Setor da cobertura" value={novoAlvo} onChange={(e) => setNovoAlvo(e.target.value)} style={fieldStyle}>
                  <option value="">Setor</option>
                  {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              )}
              <BbDate value={novaData} onChange={(iso) => setNovaData(iso)} style={{ width: "100%" }} />
              <Btn size="sm" onClick={() => {
                const body = form.abrangencia === "EQUIPAMENTOS"
                  ? { equipamentoIds: [novoAlvo], proximaData: novaData }
                  : { setorIds: [novoAlvo], proximaData: novaData };
                void api<{ avisos?: string[] }>(`/planos-manutencao/${planoId}/itens`, { method: "POST", body: JSON.stringify(body) })
                  .then(async (r) => {
                    if (r.avisos?.length) setErro(r.avisos.join(" "));
                    const p = await api<{ itens: Array<Record<string, unknown>> }>(`/planos-manutencao/${planoId}`);
                    setCobertura(p.itens);
                  })
                  .catch((e: Error) => setErro(e.message));
              }}>Adicionar</Btn>
            </div>
          )}
          <DataTable>
            <thead><tr><th style={th}>Código</th><th style={th}>Descrição</th><th style={th}>Próxima data</th><th style={th}>Situação</th></tr></thead>
            <tbody>
              {cobertura.map((i) => (
                <tr key={String(i.id)}>
                  <td style={td}>{String(i.codigo ?? "—")}</td>
                  <td style={td}>{String(i.descricao ?? "—")}</td>
                  <td style={td}>{String(i.proximaData ?? "—")}</td>
                  <td style={td}><Badge>{String(i.situacao ?? "")}</Badge></td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </Panel>
      )}

      {aba === "log" && (
        <DataTable>
          <thead>
            <tr>
              <th style={th}>Data/hora</th>
              <th style={th}>Usuário</th>
              <th style={th}>Tipo</th>
              <th style={th}>Tabela</th>
              <th style={th}>Item</th>
              <th style={th}>Alterações</th>
            </tr>
          </thead>
          <tbody>
            {log.length === 0 && <tr><td style={td} colSpan={6}><Empty text="Sem lançamentos." /></td></tr>}
            {log.map((r) => (
              <tr key={String(r.id)}>
                <td style={td}>{String(r.createdAt ?? "")}</td>
                <td style={td}>{String(r.usuario ?? "Sistema")}</td>
                <td style={td}>{String(r.tipo)}</td>
                <td style={td}>{String(r.tabela)}</td>
                <td style={td}>{String(r.item ?? "—")}</td>
                <td style={td}>{textoAlteracoes(r.alteracoes)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <div data-bb-footer="" className="bb-win-footer" style={{ position: "sticky", bottom: 0, background: "var(--aion-bg)" }}>
        <div className="bb-footer-actions">
          <Btn variant="ghost" href="/gestao/planos-manutencao">Cancelar</Btn>
          {!locked && (
            <Btn data-bb-save="" disabled={!editavel || (planoId !== "novo" && carga !== "ready")} variant="secondary" onClick={() => void salvar(true)}>Salvar e fechar</Btn>
          )}
          {!locked && (
            <Btn data-bb-save="" disabled={!editavel || (planoId !== "novo" && carga !== "ready")} onClick={() => void salvar(false)}>Salvar</Btn>
          )}
        </div>
      </div>
    </div>
  );
}

function somaHoras(valores: string[]) {
  let min = 0;
  for (const v of valores) {
    const m = /^(\d+):(\d{2})$/.exec(v);
    if (m) min += Number(m[1]) * 60 + Number(m[2]);
  }
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;
}

function textoAlteracoes(v: unknown) {
  if (!Array.isArray(v)) return "—";
  return v.map((a) => {
    const x = a as { campo?: string; de?: unknown; para?: unknown };
    return `${x.campo}: ${String(x.de ?? "—")} → ${String(x.para ?? "—")}`;
  }).join("; ");
}
