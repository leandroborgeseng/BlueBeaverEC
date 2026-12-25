"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { api } from "@/lib/api";
import { destacarTrecho, lookupSugestoes, lookupTecla } from "@/store/workspace-logic.mjs";

export type EquipEscolha = { id: string; codigo: string; descricao: string };

type Linha = { id: string; tag: string; nome: string };

const RECENTES = "bbec.lookup.equip.v1";

function lerRecentes(): EquipEscolha[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENTES) || "[]") as EquipEscolha[];
    return Array.isArray(raw) ? raw.filter((r) => r?.codigo).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function gravarRecente(item: EquipEscolha) {
  const prev = lerRecentes().filter((r) => r.codigo !== item.codigo);
  localStorage.setItem(RECENTES, JSON.stringify([item, ...prev].slice(0, 5)));
}

export function EquipLookup({
  name = "equipamentoTag",
  codigo,
  onCodigo,
  required,
  disabled,
  codeId,
  ariaInvalid,
  ariaDescribedBy,
}: {
  name?: string;
  codigo: string;
  onCodigo: (codigo: string, item: EquipEscolha | null) => void;
  required?: boolean;
  disabled?: boolean;
  /** id do input de código (foco / aria em formulários) */
  codeId?: string;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}) {
  const listId = useId();
  const [descricao, setDescricao] = useState("");
  const [aberto, setAberto] = useState(false);
  const [avancada, setAvancada] = useState(false);
  const [indice, setIndice] = useState(-1);
  const [sugestoes, setSugestoes] = useState<EquipEscolha[]>([]);
  const [recentes, setRecentes] = useState<EquipEscolha[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [consulta, setConsulta] = useState("");
  const [buscaAvancada, setBuscaAvancada] = useState("");
  const timer = useRef<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const pedido = useRef(0);

  const visiveis = aberto ? (consulta.trim().length >= 2 ? sugestoes : recentes) : [];

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      abort.current?.abort();
    };
  }, []);

  async function buscar(q: string, signal: AbortSignal) {
    const data = await api<{ items: Linha[] }>(`/equipamentos?q=${encodeURIComponent(q)}&pageSize=8`, { signal });
    return lookupSugestoes(data.items.map((e) => ({ id: e.id, tag: e.tag, nome: e.nome })), q, 8).map((s) => ({
      id: s.id || "",
      codigo: s.codigo,
      descricao: s.descricao,
    }));
  }

  function cancelarBusca() {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    abort.current?.abort();
    abort.current = null;
    pedido.current += 1;
    setOcupado(false);
  }

  function agendar(q: string) {
    setConsulta(q);
    setErro(null);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    abort.current?.abort();
    abort.current = null;
    const id = ++pedido.current;
    const texto = q.trim();
    setOcupado(false);
    setAberto(true);
    if (texto.length < 2) {
      setSugestoes([]);
      return;
    }
    timer.current = window.setTimeout(() => {
      if (pedido.current !== id) return;
      const ctrl = new AbortController();
      abort.current = ctrl;
      setOcupado(true);
      void buscar(texto, ctrl.signal)
        .then((lista) => {
          if (pedido.current !== id || ctrl.signal.aborted) return;
          setSugestoes(lista);
          setIndice(lista.length ? 0 : -1);
          setOcupado(false);
        })
        .catch(() => {
          if (pedido.current !== id || ctrl.signal.aborted) return;
          setSugestoes([]);
          setOcupado(false);
          setErro("Não foi possível buscar. Tente de novo.");
        });
    }, 250);
  }

  function escolher(item: EquipEscolha) {
    cancelarBusca();
    gravarRecente(item);
    setDescricao(item.descricao);
    setAberto(false);
    setAvancada(false);
    setIndice(-1);
    setErro(null);
    onCodigo(item.codigo, item);
  }

  function tecla(e: ReactKeyboardEvent) {
    if (e.key === "F4") {
      e.preventDefault();
      e.stopPropagation();
      const q = descricao || codigo;
      setAvancada(true);
      setBuscaAvancada(q);
      if (q.trim().length >= 2) agendar(q);
      return;
    }
    if (!aberto && e.key === "Escape") return;
    const passo = lookupTecla(indice, visiveis.length, e.key);
    if (passo.acao === "fechar") {
      e.preventDefault();
      e.stopPropagation();
      setAberto(false);
      setAvancada(false);
      return;
    }
    if (passo.acao === "mover") {
      e.preventDefault();
      setIndice(passo.index);
      return;
    }
    if (passo.acao === "escolher") {
      e.preventDefault();
      escolher(visiveis[passo.index]);
    }
  }

  async function resolverCodigo(valor: string) {
    const tag = valor.trim();
    if (!tag) {
      setDescricao("");
      onCodigo("", null);
      return;
    }
    try {
      const data = await api<{ items: Linha[] }>(`/equipamentos?tag=${encodeURIComponent(tag)}&pageSize=8`);
      const exato = data.items.find((e) => e.tag.toLowerCase() === tag.toLowerCase());
      if (!exato) {
        setDescricao("");
        setErro(`Código ${tag} não encontrado`);
        onCodigo(tag, null);
        return;
      }
      escolher({ id: exato.id, codigo: exato.tag, descricao: exato.nome });
    } catch {
      setErro("Não foi possível buscar. Tente de novo.");
    }
  }

  return (
    <div className="bb-lookup-wrap">
    <div className={`bb-lookup${ocupado ? " is-busy" : ""}${required ? " is-required" : ""}`} aria-busy={ocupado}>
      <input
        id={codeId}
        name={name}
        className="bb-lookup-code"
        aria-label="Código do equipamento"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={aberto}
        aria-invalid={ariaInvalid ? "true" : undefined}
        aria-describedby={ariaDescribedBy}
        value={codigo}
        required={required}
        aria-required={required || undefined}
        disabled={disabled}
        placeholder="Ex.: ZZ-0001"
        autoComplete="off"
        onFocus={() => {
          setRecentes(lerRecentes());
          setAberto(true);
        }}
        onChange={(e) => {
          onCodigo(e.target.value, null);
          agendar(e.target.value);
        }}
        onBlur={(e) => {
          const raiz = e.currentTarget.parentElement;
          window.setTimeout(() => {
            if (raiz && document.activeElement && raiz.contains(document.activeElement)) return;
            setAberto(false);
            if (e.target.value.trim()) void resolverCodigo(e.target.value);
          }, 150);
        }}
        onKeyDown={tecla}
      />
      <input
        className="bb-lookup-desc"
        aria-label="Descrição do equipamento"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={aberto}
        value={descricao}
        aria-required={required || undefined}
        disabled={disabled}
        placeholder="Digite código ou nome"
        autoComplete="off"
        onFocus={() => {
          setRecentes(lerRecentes());
          setAberto(true);
        }}
        onChange={(e) => {
          setDescricao(e.target.value);
          agendar(e.target.value);
        }}
        onBlur={() => window.setTimeout(() => setAberto(false), 150)}
        onKeyDown={tecla}
      />
      <button
        type="button"
        className="bb-lookup-lupa"
        data-bb-lookup=""
        aria-label="Pesquisa avançada (F4)"
        title="Pesquisa avançada (F4)"
        disabled={disabled}
        onClick={() => {
          const q = descricao || codigo;
          setAvancada(true);
          setBuscaAvancada(q);
          if (q.trim().length >= 2) agendar(q);
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M10.4 10.4 13.5 13.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      {aberto && visiveis.length > 0 && (
        <ul id={listId} className="bb-lookup-list" role="listbox" aria-label="Sugestões de equipamento">
          {visiveis.map((item, i) => (
            <li
              key={`${item.codigo}-${item.id}`}
              role="option"
              aria-selected={i === indice}
              className={`bb-lookup-item${i === indice ? " is-on" : ""}`}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(item);
              }}
            >
              {destacarTrecho(item.codigo, consulta).map((p, n) =>
                p.hit ? <mark key={n}>{p.t}</mark> : <span key={n}>{p.t}</span>,
              )}
              {" — "}
              {destacarTrecho(item.descricao, consulta).map((p, n) =>
                p.hit ? <mark key={`d${n}`}>{p.t}</mark> : <span key={`d${n}`}>{p.t}</span>,
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
      {erro && (
        <div className="bb-lookup-erro" style={{ position: "static" }}>
          {erro}{" "}
          {consulta.trim().length >= 2 && (
            <button type="button" className="bb-btn" onClick={() => agendar(consulta)}>
              Tentar de novo
            </button>
          )}
        </div>
      )}
      {avancada && (
        <div className="bb-lookup-avancada" role="dialog" aria-label="Pesquisa avançada de equipamento">
          <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
            <input
              aria-label="Buscar equipamento"
              value={buscaAvancada}
              autoFocus
              onChange={(e) => setBuscaAvancada(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  setAvancada(false);
                }
                if (e.key === "Enter") {
                  e.preventDefault();
                  agendar(buscaAvancada);
                }
              }}
              style={{ flex: 1, height: 26 }}
            />
            <button type="button" className="bb-btn" onClick={() => agendar(buscaAvancada)}>
              Procurar
            </button>
            <button type="button" className="bb-btn" onClick={() => setAvancada(false)}>
              Cancelar
            </button>
          </div>
          <ul className="bb-lookup-list" style={{ position: "static" }} role="listbox" aria-label="Resultado da pesquisa">
            {sugestoes.map((item) => (
              <li key={item.id || item.codigo} role="option" className="bb-lookup-item" onMouseDown={() => escolher(item)}>
                {item.codigo} — {item.descricao}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
