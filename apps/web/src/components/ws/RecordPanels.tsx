"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type LogRow = {
  id: string;
  createdAt: string;
  usuario: string;
  tipo: string;
  tabela: string;
  item: string;
  resumo: string;
};

function fmt(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function resumoDe(alteracoes: unknown) {
  if (!Array.isArray(alteracoes)) return alteracoes ? String(alteracoes) : "";
  return alteracoes
    .map((a) => {
      if (!a || typeof a !== "object") return String(a);
      const row = a as { campo?: string; para?: unknown };
      const campo = row.campo ?? "campo";
      const para = row.para == null ? "" : String(row.para);
      return para ? `${campo}: ${para}` : campo;
    })
    .join(" · ");
}

export function LogPanel({
  ownerKind,
  ownerId,
}: {
  ownerKind: string;
  ownerId: string;
}) {
  const [rows, setRows] = useState<LogRow[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    async function load() {
      try {
        if (ownerKind === "os") {
          const data = await api<Array<{ id: string; acao: string; createdAt: string; justificativa?: string | null; usuario?: { nome?: string } | null }>>(
            `/os/${ownerId}/log`,
          );
          if (cancel) return;
          setRows(
            data.map((r) => ({
              id: r.id,
              createdAt: r.createdAt,
              usuario: r.usuario?.nome ?? "Sistema",
              tipo: r.acao,
              tabela: "Ordem de serviço",
              item: ownerId,
              resumo: r.justificativa ?? "",
            })),
          );
        } else if (ownerKind === "procedimento") {
          const data = await api<{ items: Array<{ id: string; createdAt: string; acao: string; autor: string; campo: string; antes: unknown; depois: unknown; versao: unknown }> }>(
            `/procedimentos-laudo/${ownerId}/log`,
          );
          if (cancel) return;
          setRows(
            data.items.map((r) => ({
              id: r.id,
              createdAt: r.createdAt,
              usuario: r.autor,
              tipo: r.acao,
              tabela: "Procedimento",
              item: r.versao != null ? `v${String(r.versao)}` : ownerId,
              resumo: [r.campo, r.depois != null ? String(r.depois) : ""].filter(Boolean).join(": "),
            })),
          );
        } else if (ownerKind === "plano") {
          const data = await api<{ items: Array<{ id: string; createdAt: string; usuario: string; tipo: string; tabela: string; item: string | null; alteracoes: unknown }> }>(
            `/planos-manutencao/${ownerId}/log`,
          );
          if (cancel) return;
          setRows(
            data.items.map((r) => ({
              id: r.id,
              createdAt: r.createdAt,
              usuario: r.usuario,
              tipo: r.tipo,
              tabela: r.tabela,
              item: r.item ?? "—",
              resumo: resumoDe(r.alteracoes),
            })),
          );
        } else {
          setRows([]);
        }
        setErro(null);
      } catch (e) {
        if (!cancel) setErro(e instanceof Error ? e.message : "Erro");
      }
    }
    void load();
    return () => {
      cancel = true;
    };
  }, [ownerKind, ownerId]);

  if (erro) {
    return (
      <p>
        Não foi possível carregar o log. {erro}
      </p>
    );
  }
  if (!rows) return <p>Carregando…</p>;
  if (rows.length === 0) return <p>Nenhuma alteração registrada para este item.</p>;

  return (
    <table className="bb-grid-log">
      <thead>
        <tr>
          <th>Data</th>
          <th>Usuário</th>
          <th>Tipo</th>
          <th>Tabela</th>
          <th>Item</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="bb-mono">{fmt(r.createdAt)}</td>
            <td>{r.usuario}</td>
            <td>{r.tipo}</td>
            <td>{r.tabela}</td>
            <td>
              {r.item}
              {r.resumo ? <div style={{ color: "var(--bb-text-muted)" }}>{r.resumo}</div> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PropriedadesPanel({
  ownerKind,
  ownerId,
}: {
  ownerKind: string;
  ownerId: string;
}) {
  const [linhas, setLinhas] = useState<Array<[string, string]> | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    async function load() {
      try {
        let pairs: Array<[string, string]> = [];
        if (ownerKind === "os") {
          const os = await api<{ codigo?: string; status?: string; prioridade?: string; equipamento?: { tag?: string; nome?: string } | null; responsavel?: { nome?: string } | null }>(
            `/os/${ownerId}`,
          );
          pairs = [
            ["Número", ownerId],
            ["Código", os.codigo ?? "—"],
            ["Situação", os.status ?? "—"],
            ["Prioridade", os.prioridade ?? "—"],
            ["TAG", os.equipamento?.tag ?? "—"],
            ["Equipamento", os.equipamento?.nome ?? "—"],
            ["Responsável", os.responsavel?.nome ?? "—"],
          ];
        } else if (ownerKind === "equipamento") {
          const eq = await api<{ tag?: string; nome?: string; patrimonio?: string | null; nSerie?: string | null; situacao?: string }>(
            `/equipamentos/${encodeURIComponent(ownerId)}`,
          );
          pairs = [
            ["TAG", eq.tag ?? ownerId],
            ["Equipamento", eq.nome ?? "—"],
            ["Patrimônio", eq.patrimonio ?? "—"],
            ["Nº de série", eq.nSerie ?? "—"],
            ["Situação", eq.situacao ?? "—"],
          ];
        } else if (ownerKind === "procedimento") {
          const pr = await api<{ codigo?: string | null; nome?: string; tipo?: string; ativo?: boolean }>(`/procedimentos-laudo/${ownerId}`);
          pairs = [
            ["Código", pr.codigo ?? "—"],
            ["Nome", pr.nome ?? "—"],
            ["Tipo", pr.tipo ?? "—"],
            ["Situação", pr.ativo === false ? "Inativo" : "Ativo"],
          ];
        } else if (ownerKind === "padrao") {
          const pd = await api<{ nome?: string; nSerie?: string; tipoAnalisador?: string | null; statusCertificado?: string }>(
            `/instrumentos-padroes/${ownerId}`,
          );
          pairs = [
            ["Padrão", pd.nome ?? "—"],
            ["Nº de série", pd.nSerie ?? "—"],
            ["Tipo", pd.tipoAnalisador ?? "—"],
            ["Certificado", pd.statusCertificado ?? "—"],
          ];
        } else if (ownerKind === "plano") {
          const pl = await api<{ codigo?: number; descricao?: string; status?: string; oficina?: string; periodicidade?: string }>(
            `/planos-manutencao/${ownerId}`,
          );
          pairs = [
            ["Código", String(pl.codigo ?? "—")],
            ["Descrição", pl.descricao ?? "—"],
            ["Situação", pl.status ?? "—"],
            ["Oficina", pl.oficina ?? "—"],
            ["Periodicidade", pl.periodicidade ?? "—"],
          ];
        }
        if (!cancel) {
          setLinhas(pairs);
          setErro(null);
        }
      } catch (e) {
        if (!cancel) setErro(e instanceof Error ? e.message : "Erro");
      }
    }
    void load();
    return () => {
      cancel = true;
    };
  }, [ownerKind, ownerId]);

  if (erro) return <p>Não foi possível abrir as propriedades. {erro}</p>;
  if (!linhas) return <p>Carregando…</p>;
  return (
    <table className="bb-grid-log">
      <tbody>
        {linhas.map(([k, v]) => (
          <tr key={k}>
            <th style={{ width: 140 }}>{k}</th>
            <td className={k === "TAG" || k === "Código" || k === "Número" ? "bb-mono" : undefined}>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
