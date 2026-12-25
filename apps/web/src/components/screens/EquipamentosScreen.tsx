"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, downloadApi } from "@/lib/api";
import { useCan } from "@/lib/session";
import { LABEL_SITUACAO_CICLO } from "@aion/shared";
import { useWindowStore, useWorkspaceStore } from "@/store/windows";
import { useListF2 } from "@/components/ws/useListF2";
import { formatDataBr, gridMove, matchShortcut, parseDataBr } from "@/store/workspace-logic.mjs";
import { BbDate } from "@/components/ws/BbDate";
import { BbFileUpload } from "@/components/ws/BbFileUpload";
import { ErroCarga, contagemOuTraco, estadoDe } from "@/components/ws/tela";
import { BbFilterActions, BbFilterBar, BbFilterField } from "@/components/ws/BbFilterBar";
import { Overlay, WinForm, fld } from "@/components/os/os-win-ui";
import { EquipEtiquetaDialog } from "@/components/equipamentos/EquipEtiquetaDialog";
import { EquipamentoNovoOverlay } from "@/components/equipamentos/EquipamentoNovoDialog";
import {
  ToolBtn,
  WinScreen,
  ZebraTable,
  padCount,
  td,
  winFld,
  zebraRow,
} from "@/components/equipamentos/eq-win-ui";

interface Lookup {
  id: string;
  nome: string;
  codigo?: string;
  fabricanteId?: string;
  fabricante?: { id: string; nome: string };
  setorAreaId?: string | null;
  setorArea?: { id: string; nome: string } | null;
}

interface EquipamentoRow {
  id: string;
  tag: string;
  nome: string;
  situacao: string;
  condicaoUso?: string;
  patrimonio?: string | null;
  nSerie?: string | null;
  criticidadeEquipamento?: string | null;
  checklistRecebimentoPendente: boolean;
  setor: { nome: string; setorArea?: { id: string; nome: string } | null };
  fabricante: { nome: string };
  modelo: { nome: string };
  descricao: { nome: string; criticidade: string };
  tipoEquipamentoPlano?: { id: string; nome: string } | null;
}

interface EquipListResponse {
  items: EquipamentoRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface CentroCusto {
  id: string;
  codigo: string;
  nome: string;
}

function criticidadeDe(eq: EquipamentoRow) {
  return eq.criticidadeEquipamento || eq.descricao.criticidade;
}

export default function EquipamentosScreen() {
  const podeCadastrar = useCan("equipamentos", 3);
  const podeAbrirOs = useCan("os", 3);
  const [items, setItems] = useState<EquipamentoRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(100);
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [patrimonio, setPatrimonio] = useState("");
  const [nSerie, setNSerie] = useState("");
  const [situacao, setSituacao] = useState("");
  const [criticidade, setCriticidade] = useState("");
  const [setorId, setSetorId] = useState("");
  const [setorAreaId, setSetorAreaId] = useState("");
  const [fabricanteId, setFabricanteId] = useState("");
  const [modeloId, setModeloId] = useState("");
  const [centroCustoId, setCentroCustoId] = useState("");
  const [inativos, setInativos] = useState(false);
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [dataErro, setDataErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregouOk, setCarregouOk] = useState(false);
  const [applied, setApplied] = useState({
    q: "",
    tag: "",
    patrimonio: "",
    nSerie: "",
    situacao: "",
    criticidade: "",
    setorId: "",
    setorAreaId: "",
    fabricanteId: "",
    modeloId: "",
    centroCustoId: "",
    inativos: false,
    instalacaoDe: "",
    instalacaoAte: "",
  });
  const [setores, setSetores] = useState<Lookup[]>([]);
  const [setorAreas, setSetorAreas] = useState<Lookup[]>([]);
  const [fabricantes, setFabricantes] = useState<Lookup[]>([]);
  const [modelos, setModelos] = useState<Lookup[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [maisFiltros, setMaisFiltros] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsv, setImportCsv] = useState("");
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<{
    total: number;
    ok: number;
    erros: Array<{ linha?: number; tag: string; erro?: string }>;
    resultados?: Array<{ ok: boolean; linha: number; tag: string; erro?: string }>;
  } | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [etiquetaAberta, setEtiquetaAberta] = useState(false);
  const [cadastro, setCadastro] = useState<"um" | "multiplos" | null>(null);
  const router = useRouter();
  const openWin = useWindowStore((s) => s.open);

  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("q");
    if (inicial?.trim()) {
      setQ(inicial);
      setApplied((a) => ({ ...a, q: inicial }));
    }
  }, []);

  useEffect(() => {
    Promise.all([
      api<Lookup[]>("/setores"),
      api<Lookup[]>("/setor-areas"),
      api<Lookup[]>("/fabricantes"),
      api<Lookup[]>("/modelos"),
      api<CentroCusto[]>("/centros-custo"),
    ])
      .then(([s, a, f, m, c]) => {
        setSetores(s);
        setSetorAreas(a);
        setFabricantes(f);
        setModelos(m);
        setCentros(c);
      })
      .catch(() => undefined);
  }, []);

  const modelosFiltrados = useMemo(
    () =>
      fabricanteId
        ? modelos.filter((m) => (m.fabricanteId ?? m.fabricante?.id) === fabricanteId)
        : modelos,
    [modelos, fabricanteId],
  );

  const localizacoesFiltradas = useMemo(
    () =>
      setorAreaId
        ? setores.filter((s) => (s.setorAreaId ?? s.setorArea?.id) === setorAreaId)
        : setores,
    [setores, setorAreaId],
  );

  const load = useCallback(
    async (pageOverride?: number) => {
      const currentPage = pageOverride ?? page;
      const params = new URLSearchParams();
      if (applied.q.trim()) params.set("q", applied.q.trim());
      if (applied.tag.trim()) params.set("tag", applied.tag.trim());
      if (applied.patrimonio.trim()) params.set("patrimonio", applied.patrimonio.trim());
      if (applied.nSerie.trim()) params.set("nSerie", applied.nSerie.trim());
      if (applied.situacao) params.set("situacao", applied.situacao);
      if (applied.criticidade) params.set("criticidade", applied.criticidade);
      if (applied.setorAreaId) params.set("setorArea", applied.setorAreaId);
      if (applied.setorId) params.set("setor", applied.setorId);
      if (applied.fabricanteId) params.set("fabricante", applied.fabricanteId);
      if (applied.modeloId) params.set("modelo", applied.modeloId);
      if (applied.centroCustoId) params.set("centroCusto", applied.centroCustoId);
      if (applied.inativos) params.set("inativos", "1");
      else params.set("inativos", "0");
      if (applied.instalacaoDe) params.set("instalacaoDe", applied.instalacaoDe);
      if (applied.instalacaoAte) params.set("instalacaoAte", applied.instalacaoAte);
      params.set("page", String(currentPage));
      params.set("pageSize", String(pageSize));

      setCarregando(true);
      setErro(null);
      try {
        const data = await api<EquipListResponse>(`/equipamentos?${params.toString()}`);
        setItems(data.items);
        setTotal(data.total);
        setErro(null);
        setCarregouOk(true);
        setSelectedId((cur) => (data.items.some((i) => i.id === cur) ? cur : data.items[0]?.id ?? null));
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Não foi possível carregar os equipamentos");
        setCarregouOk(false);
        setItems([]);
      } finally {
        setCarregando(false);
      }
    },
    [applied, page, pageSize],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const atualizar = () => void load();
    window.addEventListener("bb-equipamento-atualizado", atualizar);
    return () => window.removeEventListener("bb-equipamento-atualizado", atualizar);
  }, [load]);

  function isoDe(valor: string) {
    const t = valor.trim();
    if (!t) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    return parseDataBr(t)?.iso ?? null;
  }

  function aplicarFiltros() {
    const inicio = isoDe(de);
    const fim = isoDe(ate);
    if (inicio === null || fim === null) {
      setDataErro("Use a data no formato DD/MM/AAAA.");
      return;
    }
    setDataErro(null);
    setPage(1);
    setApplied({
      q,
      tag,
      patrimonio,
      nSerie,
      situacao,
      criticidade,
      setorId,
      setorAreaId,
      fabricanteId,
      modeloId,
      centroCustoId,
      inativos,
      instalacaoDe: inicio,
      instalacaoAte: fim,
    });
  }

  function limparFiltros() {
    setQ("");
    setTag("");
    setPatrimonio("");
    setNSerie("");
    setSituacao("");
    setCriticidade("");
    setSetorId("");
    setSetorAreaId("");
    setFabricanteId("");
    setModeloId("");
    setCentroCustoId("");
    setInativos(false);
    setDe("");
    setAte("");
    setDataErro(null);
    setPage(1);
    setApplied({
      q: "",
      tag: "",
      patrimonio: "",
      nSerie: "",
      situacao: "",
      criticidade: "",
      setorId: "",
      setorAreaId: "",
      fabricanteId: "",
      modeloId: "",
      centroCustoId: "",
      inativos: false,
      instalacaoDe: "",
      instalacaoAte: "",
    });
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const estado = estadoDe(!carregouOk, erro, items.length === 0);
  const contagem = (n: number) => {
    const v = contagemOuTraco(estado, n);
    return v === "—" ? v : padCount(v);
  };
  const selected = items.find((i) => i.id === selectedId) ?? null;
  const nomeDe = (lista: Lookup[], id: string) => lista.find((x) => x.id === id)?.nome ?? id;
  const chips = [
    applied.q ? { key: "q", label: `Busca: ${applied.q}` } : null,
    applied.tag ? { key: "tag", label: `TAG: ${applied.tag}` } : null,
    applied.patrimonio ? { key: "patrimonio", label: `Patrimônio: ${applied.patrimonio}` } : null,
    applied.nSerie ? { key: "nSerie", label: `Série: ${applied.nSerie}` } : null,
    applied.situacao ? { key: "situacao", label: `Situação: ${applied.situacao}` } : null,
    applied.criticidade ? { key: "criticidade", label: `Criticidade: ${applied.criticidade}` } : null,
    applied.setorAreaId ? { key: "setorAreaId", label: `Setor: ${nomeDe(setorAreas, applied.setorAreaId)}` } : null,
    applied.setorId ? { key: "setorId", label: `Localização: ${nomeDe(setores, applied.setorId)}` } : null,
    applied.fabricanteId ? { key: "fabricanteId", label: `Fabricante: ${nomeDe(fabricantes, applied.fabricanteId)}` } : null,
    applied.modeloId ? { key: "modeloId", label: `Modelo: ${nomeDe(modelos, applied.modeloId)}` } : null,
    applied.centroCustoId ? { key: "centroCustoId", label: `Centro: ${centros.find((c) => c.id === applied.centroCustoId)?.nome ?? applied.centroCustoId}` } : null,
    applied.inativos ? { key: "inativos", label: "Inclui inativos" } : null,
    applied.instalacaoDe ? { key: "instalacaoDe", label: `Instalação de ${formatDataBr(applied.instalacaoDe)}` } : null,
    applied.instalacaoAte ? { key: "instalacaoAte", label: `Instalação até ${formatDataBr(applied.instalacaoAte)}` } : null,
  ].filter((c): c is { key: string; label: string } => Boolean(c));
  const temFiltro = chips.length > 0;

  function tirarChip(key: string) {
    const proximo = { ...applied, [key]: key === "inativos" ? false : "" };
    if (key === "q") setQ("");
    if (key === "tag") setTag("");
    if (key === "patrimonio") setPatrimonio("");
    if (key === "nSerie") setNSerie("");
    if (key === "situacao") setSituacao("");
    if (key === "criticidade") setCriticidade("");
    if (key === "setorAreaId") setSetorAreaId("");
    if (key === "setorId") setSetorId("");
    if (key === "fabricanteId") setFabricanteId("");
    if (key === "modeloId") setModeloId("");
    if (key === "centroCustoId") setCentroCustoId("");
    if (key === "inativos") setInativos(false);
    if (key === "instalacaoDe") setDe("");
    if (key === "instalacaoAte") setAte("");
    setPage(1);
    setApplied(proximo);
  }

  const abrirFicha = useCallback(
    (eq: EquipamentoRow, mode: "consultar" | "alterar" = "alterar") => {
      openWin({
        kind: "equipamento",
        title: eq.tag,
        payload: { tag: eq.tag },
        mode,
        returnFocusId: `eq-row-${eq.tag}`,
      });
    },
    [openWin],
  );

  const onF2 = useCallback(() => {
    if (!selected) return;
    const st = useWorkspaceStore.getState();
    const existing = st.windows.find((w) => w.key === `equipamento:${selected.tag}`);
    if (existing) st.toggleMode(existing.id);
    else abrirFicha(selected, "alterar");
  }, [selected, abrirFicha]);
  useListF2("/equipamentos", onF2);

  function parseCsv(text: string) {
    const lines = text.trim().split(/\r?\n/).filter(Boolean);
    if (!lines.length) return [];
    const first = lines[0];
    const sep = first.includes(";") ? ";" : ",";
    const headers = first.split(sep).map((h) => h.trim());
    const looksHeader = /tag|nome|setor|nSerie|patrimonio/i.test(first);
    const dataLines = looksHeader ? lines.slice(1) : lines;
    const headerKeys = looksHeader
      ? headers
      : ["tag", "nome", "planoDescricao", "fabricante", "modelo", "setor", "patrimonio", "nSerie"];
    return dataLines.map((line) => {
      const cols = line.split(sep).map((c) => c.trim());
      const row: Record<string, string> = {};
      headerKeys.forEach((h, i) => {
        row[h] = cols[i] ?? "";
      });
      if (!looksHeader) {
        return {
          tag: cols[0] ?? "",
          nome: cols[1] ?? "",
          planoDescricao: cols[2] ?? "",
          fabricante: cols[3] ?? "",
          modelo: cols[4] ?? "",
          setor: cols[5] ?? "",
          patrimonio: cols[6] || undefined,
          nSerie: cols[7] || undefined,
        };
      }
      return row;
    });
  }

  async function fileToBase64(file: File) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary);
  }

  async function gerarPrevia() {
    setImportMsg(null);
    setImportPreview(null);
    try {
      let body: Record<string, unknown>;
      if (importFile) {
        body = { filename: importFile.name, contentBase64: await fileToBase64(importFile) };
      } else {
        const rows = parseCsv(importCsv);
        if (!rows.length) {
          setImportMsg("Cole CSV ou escolha um arquivo XLSX/CSV");
          return;
        }
        body = { rows };
      }
      const res = await api<{
        total: number;
        ok: number;
        erros: Array<{ linha?: number; tag: string; erro?: string }>;
        resultados: Array<{ ok: boolean; linha: number; tag: string; erro?: string }>;
      }>("/equipamentos/import/preview", { method: "POST", body: JSON.stringify(body) });
      setImportPreview(res);
      setImportMsg(`Prévia: ${res.ok} linha(s) pronta(s), ${res.erros.length} com erro. Nada foi gravado.`);
    } catch (e) {
      setImportMsg(e instanceof Error ? e.message : "Erro na prévia");
    }
  }

  async function executarImport() {
    setImportMsg(null);
    const rows = parseCsv(importCsv);
    if (!importFile && rows.length === 0) {
      setImportMsg("Gere a prévia antes. Importação não sobrescreve TAG existente.");
      return;
    }
    try {
      let payload: Record<string, unknown>;
      if (importFile && !importCsv.trim()) {
        const parsed = await api<{
          resultados: Array<{ ok: boolean; row?: Record<string, unknown> }>;
        }>("/equipamentos/import/preview", {
          method: "POST",
          body: JSON.stringify({ filename: importFile.name, contentBase64: await fileToBase64(importFile) }),
        });
        const okRows = (parsed.resultados ?? []).filter((r) => r.ok && r.row).map((r) => r.row);
        payload = { rows: okRows };
      } else {
        payload = { rows };
      }
      const res = await api<{
        total: number;
        ok: number;
        erros: Array<{ tag: string; erro?: string }>;
      }>("/equipamentos/import", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setImportMsg(`${res.ok} de ${res.total} criado(s). Linhas existentes não foram alteradas.`);
      setImportPreview({ total: res.total, ok: res.ok, erros: res.erros ?? [] });
      if (res.ok > 0) await load();
    } catch (e) {
      setImportMsg(e instanceof Error ? e.message : "Erro na importação");
    }
  }

  async function exportInventario(formato: "pdf" | "xlsx") {
    setExportBusy(true);
    setErro(null);
    try {
      await downloadApi(
        "/relatorios/gerar",
        {
          method: "POST",
          body: JSON.stringify({ template: "inventario_equipamentos", formato }),
        },
        `inventario_equipamentos.${formato}`,
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro no export");
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <div
      className="bb-screen"
      onKeyDown={(e) => {
        if (e.defaultPrevented) return;
        const target = e.target as HTMLElement;
        const inField = target.tagName === "INPUT" || target.tagName === "SELECT" || target.tagName === "TEXTAREA";
        if ((e.key === "Enter" || (e.ctrlKey && e.key === "Enter")) && inField) {
          e.preventDefault();
          e.stopPropagation();
          aplicarFiltros();
          return;
        }
        const action = matchShortcut({ key: e.key, alt: e.altKey, ctrl: e.ctrlKey, shift: e.shiftKey, inField });
        if (action === "grade-baixo" || action === "grade-cima") {
          e.preventDefault();
          const next = gridMove(items.findIndex((eq) => eq.id === selectedId), items.length, action);
          if (next >= 0) setSelectedId(items[next].id);
        } else if (action === "grade-alterar" && selected) {
          e.preventDefault();
          abrirFicha(selected, "alterar");
        } else if (action === "grade-consultar" && selected) {
          e.preventDefault();
          abrirFicha(selected, "consultar");
        }
      }}
    >
      <WinScreen
        title="Equipamentos"
        error={null}
        toolbar={
          <>
            {podeCadastrar && <ToolBtn onClick={() => setCadastro("um")} title="Novo">Novo</ToolBtn>}
            {podeCadastrar && <ToolBtn onClick={() => setCadastro("multiplos")} title="Múltiplos">Múltiplos</ToolBtn>}
            <ToolBtn disabled={!selected} title={selected ? "Alterar Registro (F2)" : "Selecione um equipamento na grade"} onClick={() => selected && abrirFicha(selected, "alterar")}>
              Alterar
            </ToolBtn>
            <ToolBtn disabled={!selected} title={selected ? "Consultar" : "Selecione um equipamento na grade"} onClick={() => selected && abrirFicha(selected, "consultar")}>
              Consultar
            </ToolBtn>
            <ToolBtn
              disabled={!selected}
              title={selected ? "Log" : "Selecione um equipamento na grade"}
              onClick={() =>
                selected &&
                openWin({
                  kind: "log",
                  title: `Log · ${selected.tag}`,
                  payload: { ownerKind: "equipamento", ownerId: selected.tag },
                })
              }
            >
              Log
            </ToolBtn>
            <ToolBtn
              disabled={!selected}
              title={selected ? "Propriedades" : "Selecione um equipamento na grade"}
              onClick={() =>
                selected &&
                openWin({
                  kind: "propriedades",
                  title: `Propriedades · ${selected.tag}`,
                  payload: { ownerKind: "equipamento", ownerId: selected.tag },
                })
              }
            >
              Propriedades
            </ToolBtn>
            <ToolBtn disabled={!selected} onClick={() => selected && setEtiquetaAberta(true)}>
              QR Code
            </ToolBtn>
            <ToolBtn disabled={!selected} onClick={() => selected && setEtiquetaAberta(true)}>
              Etiqueta
            </ToolBtn>
            {podeCadastrar && (
              <>
                <ToolBtn onClick={() => setImportOpen(true)}>Importar</ToolBtn>
                <ToolBtn
                  onClick={() =>
                    void downloadApi("/equipamentos/import/template", { method: "GET" }, "template-equipamentos.xlsx").catch(
                      (e) => setErro(e instanceof Error ? e.message : "Erro"),
                    )
                  }
                >
                  Template
                </ToolBtn>
              </>
            )}
            <ToolBtn disabled={exportBusy} onClick={() => void exportInventario("pdf")}>
              Exportar PDF
            </ToolBtn>
            <ToolBtn disabled={exportBusy} onClick={() => void exportInventario("xlsx")}>
              Exportar XLSX
            </ToolBtn>
            {podeAbrirOs && (
              <ToolBtn onClick={() => router.push("/os/rapida")}>+ OS Rápida</ToolBtn>
            )}
          </>
        }
        filters={
          <>
            <BbFilterBar aria-label="Filtros de equipamentos">
              <BbFilterField label="Equipamento" span={4}>
                <input aria-label="Equipamento" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()} placeholder="Ex.: bomba ou TAG" className="bb-field" style={winFld} />
              </BbFilterField>
              <BbFilterField label="Criticidade" span={2}>
                <select aria-label="Criticidade" value={criticidade} onChange={(e) => setCriticidade(e.target.value)} className="bb-field" style={winFld}>
                  <option value="">&lt;Nenhum&gt;</option>
                  <option value="ALTA">Alta</option>
                  <option value="MEDIA">Média</option>
                  <option value="BAIXA">Baixa</option>
                </select>
              </BbFilterField>
              <BbFilterField label="Setor" span={3}>
                <select aria-label="Setor" value={setorAreaId} onChange={(e) => { setSetorAreaId(e.target.value); setSetorId(""); }} className="bb-field" style={winFld}>
                  <option value="">Todos</option>
                  {setorAreas.map((s) => (
                    <option key={s.id} value={s.id}>{s.nome}</option>
                  ))}
                </select>
              </BbFilterField>
              <BbFilterField label="Status" span={2}>
                <select aria-label="Status" value={situacao} onChange={(e) => setSituacao(e.target.value)} className="bb-field" style={winFld}>
                  <option value="">Todos</option>
                  <option value="ATIVO">Em operação</option>
                  <option value="EM_GARANTIA">Em garantia</option>
                  <option value="EM_GARANTIA_ESTENDIDA">Em garantia estendida</option>
                  <option value="INATIVO">Desativado</option>
                  <option value="ARQUIVADO">Arquivado</option>
                </select>
              </BbFilterField>
              <BbFilterActions>
                <button type="button" className="bb-btn is-primary" onClick={aplicarFiltros}>Filtrar</button>
                <button type="button" className="bb-btn" onClick={limparFiltros}>Limpar</button>
              </BbFilterActions>
              {(() => {
                const avancadosAtivos = [
                  modeloId,
                  fabricanteId,
                  de,
                  ate,
                  setorId,
                  centroCustoId,
                  tag,
                  patrimonio,
                  nSerie,
                  inativos ? "1" : "",
                  pageSize !== 100 ? String(pageSize) : "",
                ].filter(Boolean).length;
                return (
                  <div className="bb-mais-filtros-toggle">
                    <button
                      type="button"
                      className="bb-btn"
                      aria-expanded={maisFiltros}
                      onClick={() => setMaisFiltros((v) => !v)}
                    >
                      {maisFiltros ? "Menos filtros" : "Mais filtros"}
                      {avancadosAtivos > 0 ? ` (${avancadosAtivos})` : ""}
                    </button>
                  </div>
                );
              })()}
              {maisFiltros ? (
                <>
              <BbFilterField label="Modelo" span={3}>
                <select aria-label="Modelo" value={modeloId} onChange={(e) => setModeloId(e.target.value)} className="bb-field" style={winFld}>
                  <option value="">Todos</option>
                  {modelosFiltrados.map((m) => (
                    <option key={m.id} value={m.id}>{m.nome}</option>
                  ))}
                </select>
              </BbFilterField>
              <BbFilterField label="Fabricante" span={3}>
                <select aria-label="Fabricante" value={fabricanteId} onChange={(e) => { setFabricanteId(e.target.value); setModeloId(""); }} className="bb-field" style={winFld}>
                  <option value="">Todos</option>
                  {fabricantes.map((f) => (
                    <option key={f.id} value={f.id}>{f.nome}</option>
                  ))}
                </select>
              </BbFilterField>
              <BbFilterField label="Instalação de" span={2}>
                <BbDate aria-label="Instalação de" value={de} onChange={setDe} />
              </BbFilterField>
              <BbFilterField label="até" span={2}>
                <BbDate aria-label="Instalação até" value={ate} onChange={setAte} />
              </BbFilterField>
              <BbFilterField label="Localização" span={3}>
                <select aria-label="Localização" value={setorId} onChange={(e) => setSetorId(e.target.value)} className="bb-field" style={winFld}>
                  <option value="">Todas</option>
                  {localizacoesFiltradas.map((s) => (
                    <option key={s.id} value={s.id}>{s.nome}</option>
                  ))}
                </select>
              </BbFilterField>
              <BbFilterField label="Centro de Custo" span={3}>
                <select aria-label="Centro de Custo" value={centroCustoId} onChange={(e) => setCentroCustoId(e.target.value)} className="bb-field" style={winFld}>
                  <option value="">&lt;Nenhum&gt;</option>
                  {centros.map((c) => (
                    <option key={c.id} value={c.id}>{c.codigo} — {c.nome}</option>
                  ))}
                </select>
              </BbFilterField>
              <BbFilterField label="TAG" span={2}>
                <input aria-label="TAG" value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()} placeholder="Ex.: ZZ-0001" className="bb-field" style={winFld} />
              </BbFilterField>
              <BbFilterField label="Patrimônio" span={2}>
                <input aria-label="Patrimônio" value={patrimonio} onChange={(e) => setPatrimonio(e.target.value)} onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()} placeholder="Ex.: 45021" className="bb-field" style={winFld} />
              </BbFilterField>
              <BbFilterField label="Nº Série" span={2}>
                <input aria-label="Número de série" value={nSerie} onChange={(e) => setNSerie(e.target.value)} onKeyDown={(e) => e.key === "Enter" && aplicarFiltros()} placeholder="Ex.: SN-1000" className="bb-field" style={winFld} />
              </BbFilterField>
              <BbFilterField label="Visualizar" span={2}>
                <select aria-label="Registros por página" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} className="bb-field" style={winFld}>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </BbFilterField>
              <label className="bb-span-4" style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, minHeight: "var(--bb-ctl-h)" }}>
                <input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} />
                Exibir equipamentos inativos
              </label>
                </>
              ) : null}
            </BbFilterBar>
            {dataErro && <div style={{ color: "#a00", fontSize: 12, marginBottom: 6 }}>{dataErro}</div>}
            {chips.length > 0 && (
              <div className="bb-chips" role="group" aria-label="Filtros aplicados">
                {chips.map((chip) => (
                  <span key={chip.key} className="bb-chip">
                    {chip.label}
                    <button type="button" aria-label={`Remover ${chip.label}`} onClick={() => tirarChip(chip.key)}>
                      ×
                    </button>
                  </span>
                ))}
                <button type="button" className="bb-btn" onClick={limparFiltros}>
                  Limpar
                </button>
              </div>
            )}
          </>
        }
        footer={
          <>
            <button type="button" style={navBtn} disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              ◀ Anterior
            </button>
            <button
              type="button"
              style={navBtn}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Próximo ▶
            </button>
            <span style={{ display: "flex", alignItems: "center", gap: 6, marginLeft: 12 }}>
              <span style={{ width: 10, height: 10, background: "#7cb87c", display: "inline-block" }} />
              Em Garantia
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ width: 10, height: 10, background: "#4a9e4a", display: "inline-block" }} />
              Em Garantia Estendida
            </span>
            <span style={{ marginLeft: "auto" }}>Exibindo {contagem(items.length)} de {contagem(total)} registros</span>
          </>
        }
      >
        {erro && (
          <div style={{ padding: 16, color: "#a00" }}>
            <ErroCarga texto={`Não foi possível carregar os equipamentos. (${erro})`} onRetry={() => void load()} />
          </div>
        )}
        <ZebraTable
          columns={[
            { key: "tag", label: "TAG", width: 110 },
            { key: "nome", label: "Equipamento" },
            { key: "setor", label: "Setor" },
            { key: "loc", label: "Localização" },
            { key: "fab", label: "Fabricante" },
            { key: "mod", label: "Modelo" },
            { key: "pat", label: "Patrimônio", width: 110 },
            { key: "serie", label: "Nº Série", width: 120 },
            { key: "crit", label: "Criticidade", width: 90 },
            { key: "sit", label: "Situação", width: 160 },
          ]}
        >
          {carregando && items.length === 0 &&
            Array.from({ length: 8 }, (_, i) => (
              <tr key={`sk-${i}`} aria-busy="true">
                <td colSpan={10} style={td}>
                  <div className="bb-skel" />
                </td>
              </tr>
            ))}
          {items.map((eq, i) => {
            const garantia =
              eq.situacao === "EM_GARANTIA" ? "#7cb87c" : eq.situacao === "EM_GARANTIA_ESTENDIDA" ? "#4a9e4a" : null;
            return (
              <tr
                key={eq.id}
                id={`eq-row-${eq.tag}`}
                tabIndex={0}
                className={eq.id === selectedId ? "is-sel" : undefined}
                style={zebraRow(i, eq.id === selectedId)}
                onClick={() => setSelectedId(eq.id)}
                onDoubleClick={() => abrirFicha(eq, "alterar")}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    abrirFicha(eq, "alterar");
                  }
                }}
              >
                <td style={td}>
                  {garantia && (
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        background: garantia,
                        display: "inline-block",
                        marginRight: 6,
                      }}
                    />
                  )}
                  <strong>{eq.tag}</strong>
                </td>
                <td style={td}>{eq.nome}</td>
                <td style={td}>{eq.setor.setorArea?.nome ?? "—"}</td>
                <td style={td}>{eq.setor.nome}</td>
                <td style={td}>{eq.fabricante.nome}</td>
                <td style={td}>{eq.modelo.nome}</td>
                <td style={td}>{eq.patrimonio ?? ""}</td>
                <td style={td}>{eq.nSerie ?? ""}</td>
                <td style={td}>{criticidadeDe(eq)}</td>
                <td style={td}>
                  {LABEL_SITUACAO_CICLO[eq.situacao as keyof typeof LABEL_SITUACAO_CICLO] ?? eq.situacao.replace(/_/g, " ")}
                </td>
              </tr>
            );
          })}
          {!carregando && estado === "empty" && (
            <tr>
              <td colSpan={10} style={{ ...td, textAlign: "center", color: "#777", padding: 24 }}>
                {temFiltro ? "Nenhum resultado para os filtros aplicados." : "Nenhum registro encontrado."}
                {temFiltro && (
                  <button type="button" style={{ ...procurarBtn, marginLeft: 8 }} onClick={limparFiltros}>
                    Limpar
                  </button>
                )}
              </td>
            </tr>
          )}
        </ZebraTable>
      </WinScreen>

      {cadastro && (
        <EquipamentoNovoOverlay
          multiplos={cadastro === "multiplos"}
          onClose={() => setCadastro(null)}
          onCreated={(tag, continuar) => {
            void load();
            if (continuar) return;
            setCadastro(null);
            if (tag) openWin({ kind: "equipamento", title: tag, payload: { tag }, mode: "alterar" });
          }}
        />
      )}

      <EquipEtiquetaDialog open={etiquetaAberta} tag={selected?.tag} onClose={() => setEtiquetaAberta(false)} />

      {importOpen && (
        <Overlay onClose={() => setImportOpen(false)} fixed>
          <WinForm
            title="Importar equipamentos"
            width="min(640px, 96vw)"
            onCancel={() => setImportOpen(false)}
            showContinuar={false}
            hideSubmit
            extraRight={
              <>
                <button type="button" style={procurarBtn} onClick={() => void gerarPrevia()}>
                  Prévia
                </button>
                <button type="button" style={procurarBtn} onClick={() => void executarImport()}>
                  Importar válidos
                </button>
              </>
            }
          >
            <p style={{ margin: "0 0 12px", fontSize: 12, color: "#444" }}>
              Baixe o modelo, gere a prévia e confira erros por linha. TAG existente não é sobrescrita. TAG vazia gera
              HEF-NNNN.
            </p>
            <div style={{ marginBottom: 10 }}>
              <BbFileUpload
                accept=".csv,.xlsx,.xls"
                file={importFile}
                onChange={(list) => setImportFile(list?.[0] ?? null)}
                onClear={() => setImportFile(null)}
              />
            </div>
            <textarea
              value={importCsv}
              onChange={(e) => setImportCsv(e.target.value)}
              rows={8}
              placeholder={"tag;nome;planoDescricao;fabricante;modelo;setor;patrimonio;nSerie"}
              style={{ ...fld, width: "100%", height: 140, fontFamily: "monospace", fontSize: 12 }}
            />
            {importMsg && <div style={{ marginTop: 10, fontSize: 13, fontWeight: 600 }}>{importMsg}</div>}
            {importPreview && importPreview.erros.length > 0 && (
              <div style={{ marginTop: 10, fontSize: 12, color: "#a00" }}>
                {importPreview.erros.map((e, i) => (
                  <div key={`${e.tag}-${i}`}>
                    Linha {e.linha ?? "—"} · {e.tag}: {e.erro}
                  </div>
                ))}
              </div>
            )}
          </WinForm>
        </Overlay>
      )}
    </div>
  );
}

const procurarBtn = {
  height: "var(--bb-ctl-h)",
  backgroundColor: "var(--bb-surface)",
  border: "1px solid var(--bb-border-control)",
  borderRadius: "var(--bb-radius)",
  padding: "0 12px",
  fontSize: "var(--bb-fs-base)",
  fontWeight: 600,
  cursor: "pointer" as const,
  boxSizing: "border-box" as const,
  color: "var(--bb-text)",
};

const navBtn = {
  ...procurarBtn,
  height: 26,
};
