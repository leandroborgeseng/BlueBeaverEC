"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState, type CSSProperties } from "react";
import { api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { LABEL_PROPRIEDADE, type PropriedadeEquipamento } from "@aion/shared";
import { Overlay, WinForm, fld, disabledFld } from "@/components/os/os-win-ui";
import { BbDate } from "@/components/ws/BbDate";

interface Lookup {
  id: string;
  nome: string;
  setorAreaId?: string | null;
  setorArea?: { id: string; nome: string } | null;
}

interface Centro extends Lookup {
  codigo?: string;
}

interface Modelo extends Lookup {
  fabricanteId: string;
  fabricante: { id: string; nome: string };
}

type CriticidadeEq = "BAIXA" | "MEDIA" | "ALTA";

const CRIT: Array<{ id: CriticidadeEq | ""; nome: string }> = [
  { id: "", nome: "<Nenhum>" },
  { id: "BAIXA", nome: "Baixa" },
  { id: "MEDIA", nome: "Média" },
  { id: "ALTA", nome: "Alta" },
];

function money(v: string) {
  const t = v.replace(/\./g, "").replace(",", ".").trim();
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function proximaGrade(inicio: string, n: number) {
  const m = /^(.*?)(\d+)$/.exec(inicio.trim());
  if (!m) {
    return Array.from({ length: n }, (_, i) => (i === 0 ? inicio : `${inicio}-${i + 1}`));
  }
  const prefix = m[1];
  const digits = m[2];
  const base = Number(digits);
  return Array.from({ length: n }, (_, i) => `${prefix}${String(base + i).padStart(digits.length, "0")}`);
}

function filtra(lista: Lookup[], q: string) {
  const t = q.trim().toLowerCase();
  if (!t) return lista;
  return lista.filter((x) => x.nome.toLowerCase().includes(t));
}

export function EquipamentoNovoDialog({
  multiplos,
  onClose,
  onCreated,
}: {
  multiplos?: boolean;
  onClose: () => void;
  onCreated: (tag: string, continuar: boolean) => void;
}) {
  const verValores = Boolean(useSession()?.permissoes?.verValoresFinanceiros);
  const [tab, setTab] = useState<"geral" | "obs">("geral");
  const [setores, setSetores] = useState<Lookup[]>([]);
  const [setorAreas, setSetorAreas] = useState<Lookup[]>([]);
  const [planos, setPlanos] = useState<Lookup[]>([]);
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [fornecedores, setFornecedores] = useState<Lookup[]>([]);
  const [centros, setCentros] = useState<Centro[]>([]);
  const [proxima, setProxima] = useState("");

  const [propriedade, setPropriedade] = useState<PropriedadeEquipamento>("PROPRIO");
  const [propriedadeOutra, setPropriedadeOutra] = useState("");
  const [descricaoId, setDescricaoId] = useState("");
  const [modeloId, setModeloId] = useState("");
  const [setorId, setSetorId] = useState("");
  const [setorAreaId, setSetorAreaId] = useState("");
  const [fornecedorId, setFornecedorId] = useState("");
  const [centroCustoId, setCentroCustoId] = useState("");
  const [nome, setNome] = useState("");
  const [nomeManual, setNomeManual] = useState(false);
  const [tag, setTag] = useState("");
  const [nSerie, setNSerie] = useState("");
  const [patrimonio, setPatrimonio] = useState("");
  const [localizacao, setLocalizacao] = useState("");
  const [registroAnvisa, setRegistroAnvisa] = useState("");
  const [validadeAnvisa, setValidadeAnvisa] = useState("");
  const [criticidade, setCriticidade] = useState<CriticidadeEq | "">("");
  const [valorSubst, setValorSubst] = useState("");
  const [valorAq, setValorAq] = useState("");
  const [dataAquisicao, setDataAquisicao] = useState("");
  const [dataInstalacao, setDataInstalacao] = useState("");
  const [garantiaInicio, setGarantiaInicio] = useState("");
  const [garantiaFim, setGarantiaFim] = useState("");
  const [observacao, setObservacao] = useState("");
  const [continuar, setContinuar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [qtd, setQtd] = useState(2);
  const [grade, setGrade] = useState<Array<{ tag: string; nSerie: string; patrimonio: string }>>([]);
  const [faltas, setFaltas] = useState<Array<{ id: string; nome: string }>>([]);
  const [filtroDesc, setFiltroDesc] = useState("");
  const [filtroModelo, setFiltroModelo] = useState("");
  const [filtroSetor, setFiltroSetor] = useState("");

  const modelo = modelos.find((m) => m.id === modeloId);
  const fabricanteNome = modelo?.fabricante.nome ?? "";
  const planosVis = useMemo(() => filtra(planos, filtroDesc), [planos, filtroDesc]);
  const modelosVis = useMemo(() => {
    const t = filtroModelo.trim().toLowerCase();
    if (!t) return modelos;
    return modelos.filter(
      (m) => m.nome.toLowerCase().includes(t) || m.fabricante.nome.toLowerCase().includes(t),
    );
  }, [modelos, filtroModelo]);
  const setoresVis = useMemo(() => {
    const base = setorAreaId
      ? setores.filter((s) => (s.setorAreaId ?? s.setorArea?.id) === setorAreaId)
      : setores;
    return filtra(base, filtroSetor);
  }, [setores, setorAreaId, filtroSetor]);

  useEffect(() => {
    void Promise.all([
      api<Lookup[]>("/setores"),
      api<Lookup[]>("/setor-areas"),
      api<Lookup[]>("/planos-descricao"),
      api<Modelo[]>("/modelos"),
      api<Lookup[]>("/fornecedores"),
      api<Lookup[]>("/centros-custo"),
    ])
      .then(([s, a, p, m, fo, c]) => {
        setSetores(s);
        setSetorAreas(a);
        setPlanos(p);
        setModelos(m);
        setFornecedores(fo);
        setCentros(c);
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Não foi possível carregar os cadastros"));
  }, []);

  useEffect(() => {
    if (!setorId) return;
    void api<{ tag: string }>(`/equipamentos/proxima-tag?setorId=${encodeURIComponent(setorId)}`)
      .then((t) => {
        setProxima(t.tag);
        setTag(t.tag);
      })
      .catch(() => undefined);
  }, [setorId]);

  function aplicarDescricao(id: string) {
    setDescricaoId(id);
    const plano = planos.find((p) => p.id === id);
    if (plano && !nomeManual) setNome(plano.nome);
  }

  function aplicarModelo(id: string) {
    setModeloId(id);
    const mod = modelos.find((m) => m.id === id);
    if (mod && !nomeManual && !descricaoId) setNome(mod.nome);
  }

  function payloadComum() {
    return {
      nome: nome.trim(),
      tag: tag.trim() || undefined,
      descricaoId: descricaoId || undefined,
      fabricanteId: modelo?.fabricanteId || undefined,
      modeloId: modeloId || undefined,
      setorId,
      fornecedorId: fornecedorId || undefined,
      centroCustoId: centroCustoId || undefined,
      patrimonio: patrimonio.trim() || undefined,
      nSerie: nSerie.trim() || undefined,
      localizacaoFisica: localizacao.trim() || undefined,
      propriedade,
      propriedadeOutra: propriedade === "OUTRO" ? propriedadeOutra.trim() || undefined : undefined,
      dataAquisicao: dataAquisicao || undefined,
      dataInstalacao: dataInstalacao || undefined,
      valorAquisicao: verValores ? money(valorAq) : undefined,
      valorSubstituicao: verValores ? money(valorSubst) : undefined,
      garantiaInicio: garantiaInicio || undefined,
      garantiaFim: garantiaFim || undefined,
      registroAnvisa: registroAnvisa.trim() || undefined,
      validadeAnvisa: validadeAnvisa || undefined,
      observacao: observacao.trim() || undefined,
      criticidadeEquipamento: criticidade || undefined,
    };
  }

  function validar() {
    const itens: Array<{ id: string; nome: string }> = [];
    if (!multiplos && !tag.trim()) itens.push({ id: "eq-tag", nome: "TAG" });
    if (!nome.trim()) itens.push({ id: "eq-nome", nome: "Equipamento" });
    if (!descricaoId) itens.push({ id: "eq-descricao", nome: "Descrição" });
    if (!modeloId) itens.push({ id: "eq-modelo", nome: "Modelo" });
    if (!setorId) itens.push({ id: "eq-local", nome: "Localização" });
    if (propriedade === "OUTRO" && !propriedadeOutra.trim()) itens.push({ id: "eq-outra", nome: "Situação" });
    setFaltas(itens);
    if (!itens.length) return null;
    return `Corrija ${itens.length} ${itens.length === 1 ? "campo" : "campos"}: ${itens.map((i) => i.nome).join(", ")}`;
  }

  async function salvar(fechar: boolean, e?: FormEvent) {
    e?.preventDefault();
    const v = validar();
    if (v) {
      setErro(v);
      return;
    }
    setBusy(true);
    setErro(null);
    try {
      if (multiplos) {
        const itens = (grade.length ? grade : [{ tag: tag.trim(), nSerie, patrimonio }]).filter((r) => r.tag.trim());
        if (!itens.length) {
          setErro("Gere a grade ou informe ao menos uma TAG");
          setBusy(false);
          return;
        }
        const res = await api<{ ok: number; tags: string[]; erros: Array<{ tag: string; erro: string }> }>(
          "/equipamentos/lote",
          { method: "POST", body: JSON.stringify({ ...payloadComum(), tag: undefined, itens }) },
        );
        if (res.erros?.length) {
          setErro(
            `${res.ok} criado(s). Falhas: ${res.erros.map((x) => `${x.tag}: ${x.erro}`).join(" · ")}`.replace(
              /^0 criado\(s\)\. Falhas: /,
              "",
            ),
          );
          if (res.ok) setGrade((g) => g.filter((r) => !res.tags.includes(r.tag)));
          return;
        }
        onCreated(res.tags[0] ?? "", continuar && !fechar);
        if (continuar && !fechar) resetParcial();
      } else {
        const created = await api<{ tag: string }>("/equipamentos", {
          method: "POST",
          body: JSON.stringify(payloadComum()),
        });
        onCreated(created.tag, continuar && !fechar);
        if (continuar && !fechar) resetParcial();
      }
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao cadastrar");
    } finally {
      setBusy(false);
    }
  }

  function resetParcial() {
    setNSerie("");
    setPatrimonio("");
    setObservacao("");
    setGrade([]);
    void api<{ tag: string }>(
      `/equipamentos/proxima-tag${setorId ? `?setorId=${encodeURIComponent(setorId)}` : ""}`,
    ).then((t) => {
      setProxima(t.tag);
      setTag(t.tag);
    });
  }

  function gerarGrade() {
    const n = Math.min(40, Math.max(1, Number(qtd) || 1));
    const tags = proximaGrade(tag || proxima, n);
    setGrade(tags.map((t) => ({ tag: t, nSerie: "", patrimonio: "" })));
  }

  return (
    <WinForm
      workspace
      title={multiplos ? "Cadastro de Múltiplos Equipamentos" : "Novo Equipamento"}
      width="min(1120px, calc(100% - 48px))"
      onSubmit={(e) => void salvar(false, e)}
      onSubmitAndClose={() => void salvar(true)}
      onCancel={onClose}
      busy={busy}
      continuar={continuar}
      setContinuar={setContinuar}
      showContinuar={!multiplos}
      erro={erro}
      submitLabel="Salvar"
      submitAndCloseLabel="Salvar e Fechar"
    >
      <div className="bb-eq-body">
      {faltas.length > 0 && (
        <div className="bb-banner-erro" role="alert">
          Corrija {faltas.length} {faltas.length === 1 ? "campo" : "campos"}:{" "}
          {faltas.map((f, i) => (
            <span key={f.id}>
              {i > 0 ? ", " : ""}
              <button type="button" onClick={() => document.getElementById(f.id)?.focus()}>
                {f.nome}
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="bb-eq-tabs" role="tablist" aria-label="Seções do equipamento">
        <button type="button" role="tab" aria-selected={tab === "geral"} className={`bb-eq-tab${tab === "geral" ? " is-on" : ""}`} onClick={() => setTab("geral")}>
          Geral
        </button>
        <button type="button" role="tab" aria-selected={tab === "obs"} className={`bb-eq-tab${tab === "obs" ? " is-on" : ""}`} onClick={() => setTab("obs")}>
          Observação
        </button>
      </div>

      {tab === "geral" && (
        <div className="bb-eq-grid">
          <h2 className="bb-section-title">Identificação</h2>
          {!multiplos && (
            <label className="bb-field-stack bb-span-3">
              <span className="bb-label bb-req-label">TAG</span>
              <input id="eq-tag" aria-required="true" value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Ex.: ZZ-0001" className="bb-field" style={fld} />
            </label>
          )}
          <label className={`bb-field-stack ${multiplos ? "bb-span-6" : "bb-span-6"}`}>
            <span className="bb-label bb-req-label">Equipamento</span>
            <input
              id="eq-nome"
              aria-required="true"
              value={nome}
              onChange={(e) => {
                setNomeManual(true);
                setNome(e.target.value);
              }}
              placeholder="Ex.: Bomba de infusão"
              className="bb-field"
              style={fld}
            />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Criticidade</span>
            <select id="eq-criticidade" aria-label="Criticidade" value={criticidade} onChange={(e) => setCriticidade(e.target.value as CriticidadeEq | "")} className="bb-field" style={fld}>
              {CRIT.map((c) => (
                <option key={c.id || "n"} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>

          <h2 className="bb-section-title">Classificação</h2>
          <label className="bb-field-stack bb-span-4">
            <span className="bb-label bb-req-label">Descrição</span>
            <input aria-label="Filtrar descrição" value={filtroDesc} onChange={(e) => setFiltroDesc(e.target.value)} placeholder="Ex.: bomba" className="bb-field" style={{ ...fld, marginBottom: 4 }} />
            <select id="eq-descricao" aria-label="Descrição" aria-required="true" value={descricaoId} onChange={(e) => aplicarDescricao(e.target.value)} className="bb-field" style={fld}>
              <option value="">Selecione…</option>
              {planosVis.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </select>
          </label>
          <label className="bb-field-stack bb-span-4">
            <span className="bb-label bb-req-label">Modelo</span>
            <input aria-label="Filtrar modelo" value={filtroModelo} onChange={(e) => setFiltroModelo(e.target.value)} placeholder="Ex.: Infusomat" className="bb-field" style={{ ...fld, marginBottom: 4 }} />
            <select id="eq-modelo" aria-label="Modelo" aria-required="true" value={modeloId} onChange={(e) => aplicarModelo(e.target.value)} className="bb-field" style={fld}>
              <option value="">Selecione…</option>
              {modelosVis.map((m) => (
                <option key={m.id} value={m.id}>{m.nome} — {m.fabricante.nome}</option>
              ))}
            </select>
          </label>
          <label className="bb-field-stack bb-span-4">
            <span className="bb-label bb-req-label">Fabricante</span>
            <input aria-label="Fabricante" value={fabricanteNome} readOnly className="bb-field" style={disabledFld} />
          </label>
          {!multiplos && (
            <>
              <label className="bb-field-stack bb-span-2">
                <span className="bb-label">Nº Série</span>
                <input aria-label="Número de série" value={nSerie} onChange={(e) => setNSerie(e.target.value)} placeholder="Ex.: SN-1000" className="bb-field" style={fld} />
              </label>
              <label className="bb-field-stack bb-span-2">
                <span className="bb-label">Patrimônio</span>
                <input aria-label="Patrimônio" value={patrimonio} onChange={(e) => setPatrimonio(e.target.value)} placeholder="Ex.: 45021" className="bb-field" style={fld} />
              </label>
            </>
          )}

          <h2 className="bb-section-title">Localização</h2>
          <div className="bb-field-stack bb-span-6" style={{ gap: 8 }}>
            <label className="bb-field-stack">
              <span className="bb-label">Setor</span>
              <select aria-label="Setor" value={setorAreaId} onChange={(e) => { setSetorAreaId(e.target.value); setSetorId(""); }} className="bb-field" style={fld}>
                <option value="">Todos</option>
                {setorAreas.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
            </label>
            <label className="bb-field-stack">
              <span className="bb-label bb-req-label">Localização</span>
              <input aria-label="Filtrar localização" value={filtroSetor} onChange={(e) => setFiltroSetor(e.target.value)} placeholder="Ex.: UTI" className="bb-field" style={{ ...fld, marginBottom: 4 }} />
              <select id="eq-local" aria-label="Localização" aria-required="true" value={setorId} onChange={(e) => setSetorId(e.target.value)} className="bb-field" style={fld}>
                <option value="">Selecione…</option>
                {setoresVis.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="bb-field-stack bb-span-6">
            <span className="bb-label">Centro de Custo</span>
            {centros.length === 0 ? (
              <>
                <select aria-label="Centro de Custo" disabled className="bb-field" style={disabledFld}>
                  <option>Nenhum centro de custo cadastrado</option>
                </select>
                <Link href="/cadastros" style={{ fontSize: 12, marginTop: 4 }}>Cadastrar</Link>
              </>
            ) : (
              <select id="eq-centro" aria-label="Centro de Custo" value={centroCustoId} onChange={(e) => setCentroCustoId(e.target.value)} className="bb-field" style={fld}>
                <option value="">&lt;Nenhum&gt;</option>
                {centros.map((c) => (
                  <option key={c.id} value={c.id}>{c.codigo ? `${c.codigo} — ${c.nome}` : c.nome}</option>
                ))}
              </select>
            )}
          </label>
          <label className="bb-field-stack bb-span-6">
            <span className="bb-label">Localização física</span>
            <input aria-label="Localização física" value={localizacao} onChange={(e) => setLocalizacao(e.target.value)} placeholder="Ex.: Sala 2, leito 4" className="bb-field" style={fld} />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Situação</span>
            <select id="eq-situacao" aria-label="Situação" value={propriedade} onChange={(e) => setPropriedade(e.target.value as PropriedadeEquipamento)} className="bb-field" style={fld}>
              {(Object.keys(LABEL_PROPRIEDADE) as PropriedadeEquipamento[]).map((k) => (
                <option key={k} value={k}>{LABEL_PROPRIEDADE[k]}</option>
              ))}
            </select>
          </label>
          {propriedade === "OUTRO" && (
            <label className="bb-field-stack bb-span-3">
              <span className="bb-label bb-req-label">Qual situação</span>
              <input id="eq-outra" aria-required="true" aria-label="Situação informada" value={propriedadeOutra} onChange={(e) => setPropriedadeOutra(e.target.value)} placeholder="Ex.: Comodato de teste" className="bb-field" style={fld} />
            </label>
          )}
          <label className="bb-field-stack bb-span-6">
            <span className="bb-label">Fornecedor</span>
            <select aria-label="Fornecedor" value={fornecedorId} onChange={(e) => setFornecedorId(e.target.value)} className="bb-field" style={fld}>
              <option value="">&lt;Nenhum&gt;</option>
              {fornecedores.map((f) => (
                <option key={f.id} value={f.id}>{f.nome}</option>
              ))}
            </select>
          </label>

          <h2 className="bb-section-title">Registro ANVISA</h2>
          <label className="bb-field-stack bb-span-4">
            <span className="bb-label">Reg. ANVISA</span>
            <input aria-label="Registro ANVISA" value={registroAnvisa} onChange={(e) => setRegistroAnvisa(e.target.value)} placeholder="Ex.: 80123450001" className="bb-field" style={fld} />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Validade</span>
            <BbDate id="eq-validade" aria-label="Validade ANVISA" value={validadeAnvisa} onChange={setValidadeAnvisa} />
          </label>
          <label className="bb-field-stack bb-span-5">
            <span className="bb-label">Fabricante no registro</span>
            <input aria-label="Fabricante no registro ANVISA" value={fabricanteNome} readOnly className="bb-field" style={disabledFld} />
          </label>

          <h2 className="bb-section-title">Datas e garantia</h2>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Aquisição</span>
            <BbDate aria-label="Data de aquisição" value={dataAquisicao} onChange={setDataAquisicao} />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Instalação</span>
            <BbDate aria-label="Data de instalação" value={dataInstalacao} onChange={setDataInstalacao} />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Garantia início</span>
            <BbDate aria-label="Início da garantia" value={garantiaInicio} onChange={setGarantiaInicio} />
          </label>
          <label className="bb-field-stack bb-span-3">
            <span className="bb-label">Garantia fim</span>
            <BbDate aria-label="Fim da garantia" value={garantiaFim} onChange={setGarantiaFim} />
          </label>

          {verValores && (
            <>
              <h2 className="bb-section-title">Valores</h2>
              <label className="bb-field-stack bb-span-3">
                <span className="bb-label">Valor de aquisição</span>
                <input aria-label="Valor de aquisição" value={valorAq} onChange={(e) => setValorAq(e.target.value)} className="bb-field bb-num" style={fld} />
              </label>
              <label className="bb-field-stack bb-span-3">
                <span className="bb-label">Valor de substituição</span>
                <input aria-label="Valor de substituição" value={valorSubst} onChange={(e) => setValorSubst(e.target.value)} className="bb-field bb-num" style={fld} />
              </label>
            </>
          )}

          {multiplos && (
            <>
              <h2 className="bb-section-title">Múltiplos</h2>
              <label className="bb-field-stack bb-span-2">
                <span className="bb-label bb-req-label">Quantidade</span>
                <input aria-label="Quantidade" type="number" min={1} max={40} value={qtd} onChange={(e) => setQtd(Number(e.target.value))} className="bb-field" style={fld} />
              </label>
              <label className="bb-field-stack bb-span-3">
                <span className="bb-label">TAG inicial</span>
                <input aria-label="TAG inicial" value={tag} onChange={(e) => setTag(e.target.value)} className="bb-field" style={fld} />
              </label>
              <div className="bb-field-stack bb-span-3">
                <span className="bb-label" aria-hidden="true">&nbsp;</span>
                <button type="button" className="bb-btn" onClick={gerarGrade}>Gerar grade</button>
              </div>
              {grade.length > 0 && (
                <div className="bb-span-12">
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr>
                        <th style={thGrade}>TAG</th>
                        <th style={thGrade}>Nº Série</th>
                        <th style={thGrade}>Patrimônio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grade.map((r, i) => (
                        <tr key={r.tag || i}>
                          <td style={tdGrade}>
                            <input aria-label={`TAG ${i + 1}`} value={r.tag} onChange={(e) => setGrade((g) => g.map((x, j) => (j === i ? { ...x, tag: e.target.value } : x)))} className="bb-field" style={fld} />
                          </td>
                          <td style={tdGrade}>
                            <input aria-label={`Número de série ${i + 1}`} value={r.nSerie} onChange={(e) => setGrade((g) => g.map((x, j) => (j === i ? { ...x, nSerie: e.target.value } : x)))} className="bb-field" style={fld} />
                          </td>
                          <td style={tdGrade}>
                            <input aria-label={`Patrimônio ${i + 1}`} value={r.patrimonio} onChange={(e) => setGrade((g) => g.map((x, j) => (j === i ? { ...x, patrimonio: e.target.value } : x)))} className="bb-field" style={fld} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {tab === "obs" && (
        <label className="bb-field-stack">
          <span className="bb-label">Observação</span>
          <textarea aria-label="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} rows={8} placeholder="Ex.: recebido sem manual" className="bb-field" style={{ ...fld, width: "100%" }} />
        </label>
      )}
      </div>
    </WinForm>
  );
}

export function EquipamentoNovoOverlay({
  multiplos,
  onClose,
  onCreated,
}: {
  multiplos?: boolean;
  onClose: () => void;
  onCreated: (tag: string, continuar: boolean) => void;
}) {
  return (
    <Overlay onClose={onClose} fixed>
      <EquipamentoNovoDialog multiplos={multiplos} onClose={onClose} onCreated={onCreated} />
    </Overlay>
  );
}

const thGrade: CSSProperties = {
  background: "var(--bb-header)",
  color: "var(--bb-text)",
  textAlign: "left",
  padding: "4px 8px",
  fontSize: 12,
  fontWeight: 600,
};
const tdGrade: CSSProperties = { padding: 4, borderBottom: "1px solid var(--bb-border)" };
