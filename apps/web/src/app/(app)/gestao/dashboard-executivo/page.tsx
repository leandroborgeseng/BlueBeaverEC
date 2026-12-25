"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatarPercentual } from "@aion/shared";
import { api } from "@/lib/api";
import { TelaWs } from "@/components/ws/tela";
import {
  Badge,
  Btn,
  Empty,
  Err,
  KpiCard,
  PageHeader,
  Panel,
} from "@/components/ui/aion-ui";

interface Dash {
  indiceMaturidadePct: number | null;
  nivelMaturidade: number | null;
  indiceConformidadePct: number | null;
  parqueEmOperacaoPct?: number | null;
  equipamentosParados?: number;
  disponibilidadePct: number | null;
  disponibilidadeNota?: string;
  riscosCriticos: { total: number; ncAbertas: number; osUrgentes: number; anvisaVencida: number };
  evolucaoPorDominio: Array<{ codigo: string; nome: string; nivel: number | null }>;
  contratosVencendo: Array<{ numero: string; fornecedor: { nome: string }; vigenciaFim: string }>;
  recomendacoes: Array<{ id: string; titulo: string; prioridade: string; origem: string }>;
  prioridadesMes: Array<{ codigo: string | null; numero: number; equipamento: { tag: string } }>;
}

export default function DashboardExecutivoPage() {
  const [d, setD] = useState<Dash | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<Dash>("/estrategico/dashboard-executivo")
      .then(setD)
      .catch((e) => setErro(e.message));
  }, []);

  const maturidade = useMemo(() => {
    const dominios = d?.evolucaoPorDominio ?? [];
    const total = dominios.length || 10;
    const avaliados = dominios.filter((x) => x.nivel != null).length;
    return { total, avaliados, pendentes: total - avaliados };
  }, [d]);

  return (
    <TelaWs titulo="Dashboard Executivo">

    <div>
      <PageHeader
        title="Dashboard Executivo"
        subtitle={
          <>
            Índice de maturidade a partir dos domínios avaliados ·{" "}
            <Link href="/gestao/indicadores">indicadores operacionais do gestor</Link>
          </>
        }
      />
      {erro && <Err>{erro}</Err>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
        <KpiCard
          label="Maturidade"
          value={d?.indiceMaturidadePct != null ? formatarPercentual(d.indiceMaturidadePct) : "—"}
          hint={d?.nivelMaturidade != null ? `Nível ${d.nivelMaturidade}` : undefined}
          tone="info"
        />
        <KpiCard
          label="Conformidade"
          value={d?.indiceConformidadePct != null ? formatarPercentual(d.indiceConformidadePct) : "—"}
          tone="success"
        />
        <KpiCard
          label="Parque em operação"
          value={d?.parqueEmOperacaoPct != null ? formatarPercentual(d.parqueEmOperacaoPct) : "dados insuficientes"}
          hint={
            d?.equipamentosParados != null
              ? `${d.equipamentosParados} parado(s) agora · situação atual (retrato do momento)`
              : d?.disponibilidadeNota ?? "situação atual do parque — não é disponibilidade medida ao longo do tempo"
          }
          tone="neutral"
        />
        <KpiCard
          label="Riscos críticos"
          value={d?.riscosCriticos.total ?? "—"}
          hint={d ? `NC ${d.riscosCriticos.ncAbertas} · Urg ${d.riscosCriticos.osUrgentes}` : undefined}
          tone="danger"
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr", gap: 14, marginTop: 16 }}>
        <Panel
          title="Avaliação de maturidade"
          action={
            <Link href="/gestao/avaliacao-maturidade" style={{ textDecoration: "none" }}>
              <Btn variant="secondary">
                {maturidade.avaliados === 0 ? "Iniciar avaliação" : maturidade.pendentes > 0 ? "Continuar avaliação" : "Revisar avaliação"}
              </Btn>
            </Link>
          }
        >
          <div style={{ marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
              <strong>
                {maturidade.avaliados} de {maturidade.total} domínios avaliados
              </strong>
              <span style={{ color: "oklch(0.5 0.02 250)" }}>
                {maturidade.pendentes > 0 ? `${maturidade.pendentes} pendente(s)` : "Completo"}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={maturidade.avaliados}
              aria-valuemin={0}
              aria-valuemax={maturidade.total}
              style={{
                height: 8,
                borderRadius: 99,
                background: "oklch(0.93 0.01 255)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${maturidade.total ? (maturidade.avaliados / maturidade.total) * 100 : 0}%`,
                  height: "100%",
                  background: "oklch(0.55 0.16 55)",
                }}
              />
            </div>
            <p style={{ margin: "8px 0 0", fontSize: 12.5, color: "oklch(0.5 0.02 250)", lineHeight: 1.4 }}>
              {maturidade.avaliados === 0
                ? "Nenhum domínio avaliado ainda. Inicie pela Avaliação de Maturidade para montar o índice institucional."
                : maturidade.pendentes > 0
                  ? "Há domínios sem nível. Continue a avaliação para fechar o índice."
                  : "Todos os domínios têm nível. Revise periodicamente ou avance na jornada de evolução."}
            </p>
          </div>
          {(d?.evolucaoPorDominio ?? []).slice(0, 4).map((x) => (
            <Row key={x.codigo} left={x.nome} right={x.nivel != null ? `Nível ${x.nivel}` : "Pendente"} />
          ))}
          {(d?.evolucaoPorDominio ?? []).length > 4 && (
            <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 8 }}>
              +{(d?.evolucaoPorDominio ?? []).length - 4} domínio(s) na tela de avaliação
            </div>
          )}
        </Panel>
        <Panel title="Recomendações institucionais">
          {(d?.recomendacoes ?? []).length === 0 && <Empty />}
          {(d?.recomendacoes ?? []).map((r) => (
            <div key={r.id} style={{ padding: "8px 0", borderBottom: "1px solid oklch(0.94 0.005 255)", fontSize: 13 }}>
              <Badge tone={r.prioridade}>{r.prioridade}</Badge> · {r.titulo}
              <div style={{ color: "oklch(0.5 0.02 250)", fontSize: 12, marginTop: 4 }}>{r.origem}</div>
            </div>
          ))}
        </Panel>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 14 }}>
        <Panel title="Prioridades do mês">
          {(d?.prioridadesMes ?? []).length === 0 && <Empty />}
          {(d?.prioridadesMes ?? []).map((p) => (
            <Row key={p.numero} left={`OS-${p.numero} · ${p.equipamento.tag}`} right={p.codigo ?? ""} />
          ))}
        </Panel>
        <Panel title="Contratos a vencer">
          {(d?.contratosVencendo ?? []).length === 0 && <Empty />}
          {(d?.contratosVencendo ?? []).map((c) => (
            <Row key={c.numero} left={`${c.numero} · ${c.fornecedor.nome}`} right={c.vigenciaFim.slice(0, 10)} />
          ))}
        </Panel>
      </div>
    </div>
    </TelaWs>
  );
}

function Row({ left, right }: { left: string; right: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid oklch(0.94 0.005 255)", fontSize: 13 }}>
      <span>{left}</span>
      <strong>{right}</strong>
    </div>
  );
}
