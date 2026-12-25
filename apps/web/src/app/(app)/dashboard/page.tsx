"use client";

import { formatarDataCivil, formatarDuracaoHoras, labelStatus } from "@aion/shared";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { SlaChip } from "@/components/os/SlaChip";
import { Badge, EstadoVazio, KpiCard, PageHeader, Panel } from "@/components/ui/aion-ui";
import { ErroCarga, GradeSkeleton, TelaWs, type EstadoCarga } from "@/components/ws/tela";

interface Kpis {
  equipamentosAtivos: number;
  osAbertas: number;
  osSemResponsavel?: number;
  equipamentosParados?: number;
  osSlaEstourado?: number;
  duracaoMediaOsHoras?: number | null;
  mttrMedioHoras: number | null;
  mttrStatus?: string;
  mttrMotivo?: string | null;
  parqueEmOperacaoPct?: number | null;
  disponibilidadePct: number | null;
  atualizadoEm?: string;
}

interface OsSlaRow {
  numero: number;
  codigo: string;
  status: string;
  prioridade: string;
  tag: string;
  nome?: string;
  slaLimite?: string;
  slaEstourado?: boolean;
}

interface PadroesAlertas {
  diasAlerta: number;
  resumo: { vencidos: number; aVencer: number; semCertificado: number; total: number };
  itens: Array<{
    instrumentoId: string;
    nome: string;
    nSerie: string;
    certificadoNumero: string | null;
    certificadoValidade: string | null;
    status: "VENCIDO" | "A_VENCER" | "SEM_CERTIFICADO";
    dias: number | null;
  }>;
}

export default function DashboardPage() {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [osSituacao, setOsSituacao] = useState<Array<{ situacao: string; total: number }>>([]);
  const [equipStatus, setEquipStatus] = useState<Array<{ situacao: string; total: number }>>([]);
  const [recentes, setRecentes] = useState<
    Array<{
      codigo: string;
      status: string;
      slaLimite?: string;
      equipamento: { tag: string; nome?: string };
    }>
  >([]);
  const [contratos, setContratos] = useState<
    Array<{ numero: string; alertaSeveridade: string | null; vigenciaFim: string; fornecedor: { nome: string } }>
  >([]);
  const [atrasadas, setAtrasadas] = useState<OsSlaRow[]>([]);
  const [slaAbertas, setSlaAbertas] = useState<OsSlaRow[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [padroes, setPadroes] = useState<PadroesAlertas | null>(null);
  const [padroesErro, setPadroesErro] = useState<string | null>(null);

  async function load() {
    setCarregando(true);
    setErro(null);
    try {
      const [k, s, es, r, c, a, sla, p] = await Promise.all([
        api<Kpis>("/dashboard/kpis"),
        api<Array<{ situacao: string; total: number }>>("/dashboard/os-por-situacao"),
        api<Array<{ situacao: string; total: number }>>("/dashboard/equipamentos-status"),
        api<
          Array<{
            codigo: string;
            status: string;
            slaLimite?: string;
            equipamento: { tag: string; nome?: string };
          }>
        >("/dashboard/os-recentes?limit=5"),
        api<
          Array<{ numero: string; alertaSeveridade: string | null; vigenciaFim: string; fornecedor: { nome: string } }>
        >("/dashboard/contratos-vencendo?dias=30"),
        api<OsSlaRow[]>("/dashboard/os-atrasadas"),
        api<OsSlaRow[]>("/dashboard/os-sla"),
        api<PadroesAlertas>("/dashboard/padroes-alertas").then(
          (v) => ({ ok: true as const, v }),
          (e: unknown) => ({ ok: false as const, e: e instanceof Error ? e.message : "Erro" }),
        ),
      ]);
      setKpis(k);
      setOsSituacao(s);
      setEquipStatus(es);
      setRecentes(r);
      setContratos(c);
      setAtrasadas(a);
      setSlaAbertas(sla);
      setPadroes(p.ok ? p.v : null);
      setPadroesErro(p.ok ? null : p.e);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const estado: EstadoCarga = erro ? "error" : carregando || !kpis ? "loading" : "ready";
  const pronto = estado === "ready";
  const valor = <T,>(v: T | undefined) => (pronto && v != null ? v : "—");
  const maxBar = Math.max(1, ...osSituacao.map((x) => x.total));
  const maxEquip = Math.max(1, ...equipStatus.map((x) => x.total));
  const totalEquip = equipStatus.reduce((s, x) => s + x.total, 0);
  const hoje = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <TelaWs titulo="Início" onAtualizar={() => void load()}>
      <PageHeader
        title="Visão geral"
        subtitle={
          <>
            {hoje.charAt(0).toUpperCase() + hoje.slice(1)}
            {kpis?.atualizadoEm ? ` · atualizado ${new Date(kpis.atualizadoEm).toLocaleString("pt-BR")}` : ""}
            {" · "}
            <Link href="/gestao/indicadores">Indicadores do gestor</Link>
          </>
        }
      />
      {erro && <ErroCarga texto={`Não foi possível carregar o início. (${erro})`} onRetry={() => void load()} />}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16, marginBottom: 22 }}>
        <KpiCard
          label="Equipamentos ativos"
          value={valor(kpis?.equipamentosAtivos)}
          hint={
            !pronto
              ? ""
              : kpis?.parqueEmOperacaoPct != null
                ? `${kpis.parqueEmOperacaoPct}% do parque · situação atual (retrato do momento)`
                : "parque vazio — não é 100%"
          }
          tone="info"
        />
        <KpiCard
          label="OS abertas"
          value={valor(kpis?.osAbertas)}
          hint={
            !pronto
              ? ""
              : (kpis?.osSlaEstourado ?? atrasadas.length) > 0
              ? `${kpis?.osSlaEstourado ?? atrasadas.length} com SLA estourado · ${kpis?.osSemResponsavel ?? 0} sem responsável`
              : `${kpis?.osSemResponsavel ?? 0} sem responsável`
          }
          tone={pronto && (kpis?.osSlaEstourado ?? atrasadas.length) > 0 ? "danger" : "neutral"}
        />
        <KpiCard
          label="MTTR"
          value={
            !pronto
              ? "—"
              : kpis?.mttrStatus === "medido" && kpis.mttrMedioHoras != null
                ? formatarDuracaoHoras(kpis.mttrMedioHoras)
                : "dados insuficientes"
          }
          hint={
            !pronto
              ? ""
              : kpis?.mttrStatus === "medido"
              ? "paradas registradas encerradas"
              : kpis?.mttrMotivo ?? "duração da OS não é MTTR"
          }
          tone="info"
        />
        <KpiCard
          label="Equipamentos parados"
          value={valor(kpis?.equipamentosParados)}
          hint={
            !pronto
              ? ""
              : kpis?.duracaoMediaOsHoras != null
              ? `duração média das OS concluídas: ${formatarDuracaoHoras(kpis.duracaoMediaOsHoras)} (não é MTTR)`
              : "condição de uso PARADO"
          }
          tone={pronto && (kpis?.equipamentosParados ?? 0) > 0 ? "danger" : "neutral"}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Panel title="Equipamentos por situação">
          <Bloco estado={estado} vazio={equipStatus.length === 0} textoVazio="Nenhum registro no momento.">
            <div style={{ display: "grid", gap: 10 }}>
              {equipStatus.map((row) => (
                <div key={row.situacao} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div style={{ width: 100, fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
                    {prettyStatus(row.situacao)}
                  </div>
                  <div style={{ flex: 1, height: 22, background: "oklch(0.94 0.003 255)", borderRadius: 5, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${(row.total / maxEquip) * 100}%`,
                        height: "100%",
                        background: equipBarColor(row.situacao),
                        borderRadius: 5,
                        minWidth: row.total > 0 ? 4 : 0,
                      }}
                    />
                  </div>
                  <div style={{ width: 36, textAlign: "right", fontSize: 13, fontWeight: 700 }}>{row.total}</div>
                </div>
              ))}
              <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)", marginTop: 4 }}>
                Total: {totalEquip} equipamento(s)
              </div>
            </div>
          </Bloco>
        </Panel>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 16, marginBottom: 16 }}>
        <Panel title="Ordens de Serviço por situação">
          <Bloco estado={estado} vazio={osSituacao.length === 0} textoVazio="Nenhum registro no momento.">
            <div style={{ display: "grid", gap: 10 }} data-bb-chart="os-situacao-horizontal">
              {osSituacao.map((row) => (
                <div key={row.situacao} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div
                    style={{
                      width: 140,
                      fontSize: 12,
                      fontWeight: 600,
                      flexShrink: 0,
                      lineHeight: 1.25,
                      whiteSpace: "normal",
                    }}
                    title={prettyStatus(row.situacao)}
                  >
                    {prettyStatus(row.situacao)}
                  </div>
                  <div style={{ flex: 1, height: 22, background: "oklch(0.94 0.003 255)", borderRadius: 5, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${(row.total / maxBar) * 100}%`,
                        height: "100%",
                        background: barColor(row.situacao),
                        borderRadius: 5,
                        minWidth: row.total > 0 ? 4 : 0,
                      }}
                      aria-hidden
                    />
                  </div>
                  <div style={{ width: 36, textAlign: "right", fontSize: 13, fontWeight: 700 }}>{row.total}</div>
                </div>
              ))}
            </div>
          </Bloco>
        </Panel>
        <Panel title="SLA das OS abertas">
          <Bloco estado={estado} vazio={slaAbertas.length === 0} textoVazio="Nenhuma OS aberta.">
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {slaAbertas.slice(0, 8).map((os) => (
                <li
                  key={`${os.codigo}-${os.tag}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    padding: "11px 0",
                    borderBottom: "1px solid oklch(0.945 0.004 255)",
                    fontSize: 13,
                  }}
                >
                  <span>
                    <div style={{ fontWeight: 600 }}>{os.codigo} · {os.tag}</div>
                    <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>{os.nome ?? ""}</div>
                  </span>
                  <SlaChip slaLimite={os.slaLimite} slaEstourado={os.slaEstourado} status={os.status} />
                </li>
              ))}
            </ul>
          </Bloco>
        </Panel>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Panel
          title="Ordens de Serviço recentes"
          action={
            <Link href="/os" style={{ fontSize: 13, fontWeight: 600 }}>
              Ver todas →
            </Link>
          }
        >
          <Bloco estado={estado} vazio={recentes.length === 0} textoVazio="Nenhum registro no momento.">
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {recentes.map((os) => (
                <li
                  key={os.codigo}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "10px 0",
                    borderBottom: "1px solid oklch(0.94 0.005 255)",
                    fontSize: 13,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>{os.equipamento?.nome ?? os.equipamento?.tag ?? "Chamado do setor"}</div>
                    <div style={{ fontSize: 12, color: "oklch(0.5 0.02 250)" }}>
                      {os.codigo} · {os.equipamento?.tag ?? "—"}
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                    <Badge tone={os.status}>{prettyStatus(os.status)}</Badge>
                    <SlaChip slaLimite={os.slaLimite} status={os.status} />
                  </div>
                </li>
              ))}
            </ul>
          </Bloco>
        </Panel>
        <Panel title="Contratos a vencer">
          <Bloco estado={estado} vazio={contratos.length === 0} textoVazio="Nenhum contrato nos próximos 30 dias.">
            <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
              {contratos.map((c) => (
                <li
                  key={c.numero}
                  style={{
                    padding: "10px 0",
                    borderBottom: "1px solid oklch(0.94 0.005 255)",
                    fontSize: 13,
                  }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {c.fornecedor.nome} — {c.numero}
                  </div>
                  <div style={{ fontSize: 12, color: "oklch(0.55 0.12 85)", fontWeight: 600, marginTop: 2 }}>
                    vence em {new Date(c.vigenciaFim).toLocaleDateString("pt-BR")}
                  </div>
                </li>
              ))}
            </ul>
          </Bloco>
        </Panel>
        <Panel title="Certificados de padrões">
          {pronto && padroesErro ? (
            <ErroCarga texto={`Não foi possível carregar os certificados de padrões. (${padroesErro})`} onRetry={() => void load()} />
          ) : !pronto || !padroes || padroes.itens.length === 0 ? (
            <Bloco estado={estado} vazio textoVazio={`Nenhum certificado de padrão vencido ou a vencer nos próximos ${padroes?.diasAlerta ?? 60} dias.`}>
              {null}
            </Bloco>
          ) : (
            <>
              <div style={{ fontSize: 12, marginBottom: 8 }} data-testid="padroes-resumo">
                {padroes.resumo.vencidos} vencido(s) · {padroes.resumo.aVencer} a vencer em {padroes.diasAlerta} dias
                {padroes.resumo.semCertificado ? ` · ${padroes.resumo.semCertificado} sem certificado` : ""}
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {padroes.itens.map((a) => (
                  <li key={a.instrumentoId} style={{ padding: "10px 0", borderBottom: "1px solid oklch(0.94 0.005 255)", fontSize: 13 }}>
                    <div style={{ fontWeight: 600 }}>
                      <Link href={`/instrumentos/${a.instrumentoId}`}>
                        {a.nome} — {a.nSerie}
                      </Link>
                    </div>
                    <div style={{ fontSize: 12, marginTop: 2 }}>
                      <Badge tone={a.status === "VENCIDO" ? "VENCIDO" : "A_VENCER"}>
                        {a.status === "VENCIDO" ? "Vencido" : a.status === "A_VENCER" ? "A vencer" : "Sem certificado"}
                      </Badge>{" "}
                      {a.certificadoValidade
                        ? `${a.certificadoNumero ?? ""} · validade ${formatarDataCivil(a.certificadoValidade)}`
                        : ""}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Panel>
      </div>
    </TelaWs>
  );
}

/** Vazio só depois de resposta OK; em erro o painel fica com "—" (o alerta fica no topo). */
function Bloco({
  estado,
  vazio,
  textoVazio,
  children,
}: {
  estado: EstadoCarga;
  vazio: boolean;
  textoVazio: string;
  children: ReactNode;
}) {
  if (estado === "loading") return <GradeSkeleton linhas={3} />;
  if (estado === "error") return <span aria-hidden="true">—</span>;
  return vazio ? <EstadoVazio texto={textoVazio} /> : <>{children}</>;
}

function prettyStatus(s: string) {
  return labelStatus(s);
}

function barColor(situacao: string) {
  const s = situacao.toUpperCase();
  if (s.includes("ATRAS")) return "oklch(0.55 0.18 25)";
  if (s.includes("ANDAMENTO")) return "oklch(0.75 0.14 85)";
  if (s.includes("PECA") || s.includes("PEÇA")) return "oklch(0.55 0.14 300)";
  if (s.includes("CONCLU")) return "oklch(0.55 0.14 150)";
  return "oklch(0.55 0.14 255)";
}

function equipBarColor(situacao: string) {
  const s = situacao.toUpperCase();
  if (s.includes("ATIVO")) return "oklch(0.55 0.14 150)";
  if (s.includes("GARANTIA")) return "oklch(0.55 0.14 255)";
  if (s.includes("INATIVO")) return "oklch(0.65 0.01 250)";
  if (s.includes("ARQUIV")) return "oklch(0.55 0.18 25)";
  return "oklch(0.55 0.14 255)";
}
