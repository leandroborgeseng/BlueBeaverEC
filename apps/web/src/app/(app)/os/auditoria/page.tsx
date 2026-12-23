"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Badge,
  DataTable,
  Empty,
  FieldLabel,
  FilterBar,
  PageHeader,
  ResultCount,
  fieldStyle,
  td,
  th,
} from "@/components/ui/aion-ui";
import { ChipsBar, ErroCarga, TelaWs } from "@/components/ws/tela";

interface LogRow {
  id: string;
  acao: string;
  justificativa?: string | null;
  createdAt: string;
  usuario?: { nome: string } | null;
  ordemServico: { numero: number; codigo: string | null };
}

const ACOES = [
  "ABERTURA",
  "ATRIBUICAO",
  "FECHAMENTO",
  "FECHAMENTO_MOBILE",
  "CANCELAMENTO",
  "REABERTURA",
  "SERVICO_EXECUTADO",
];

export default function OsAuditoriaPage() {
  const [items, setItems] = useState<LogRow[]>([]);
  const [acao, setAcao] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function load(filtro = acao) {
    const q = filtro ? `?acao=${encodeURIComponent(filtro)}` : "";
    setItems(await api<LogRow[]>(`/os/auditoria${q}`));
  }

  useEffect(() => {
    void load().catch((e) => setErro(e.message));
  }, []);

  function limpar() {
    setAcao("");
    void load("").catch((err) => setErro(err.message));
  }

  return (
    <TelaWs titulo="Auditoria de OS" onAtualizar={() => void load().catch((err) => setErro(err.message))}>
      <PageHeader title="Auditoria de OS" subtitle="Trilha imutável · somente leitura" />
      {erro && <ErroCarga texto={`Não foi possível carregar a auditoria. ${erro}`} onRetry={() => void load().catch((err) => setErro(err.message))} />}

      <FilterBar>
        <div>
          <FieldLabel htmlFor="aud-acao">Ação</FieldLabel>
          <select
            id="aud-acao"
            aria-label="Ação"
            value={acao}
            onChange={(e) => {
              setAcao(e.target.value);
              void load(e.target.value).catch((err) => setErro(err.message));
            }}
            style={fieldStyle}
          >
            <option value="">Todas as ações</option>
            {ACOES.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel>&nbsp;</FieldLabel>
          <button type="button" className="bb-btn" onClick={limpar}>
            Limpar
          </button>
        </div>
      </FilterBar>
      <ChipsBar filtros={acao ? { acao } : {}} onClear={limpar} onRemove={limpar} />

      <ResultCount n={items.length} />

      <DataTable>
        <thead>
          <tr>
            <th style={th}>Quando</th>
            <th style={th}>OS</th>
            <th style={th}>Ação</th>
            <th style={th}>Usuário</th>
            <th style={th}>Detalhe</th>
          </tr>
        </thead>
        <tbody>
          {items.map((l) => (
            <tr key={l.id}>
              <td style={td}>{new Date(l.createdAt).toLocaleString("pt-BR")}</td>
              <td style={td}>
                <strong>{l.ordemServico.codigo ?? `OS-${l.ordemServico.numero}`}</strong>
              </td>
              <td style={td}>
                <Badge>{l.acao}</Badge>
              </td>
              <td style={td}>{l.usuario?.nome ?? "—"}</td>
              <td style={{ ...td, color: "oklch(0.45 0.02 250)", maxWidth: 360 }}>{l.justificativa ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {items.length === 0 && <Empty text={acao ? "Nenhum resultado para os filtros aplicados." : "Nenhum registro encontrado."} />}
    </TelaWs>
  );
}
