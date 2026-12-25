"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Badge, Btn, PageHeader, Surface } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";

const LABELS: Record<string, string> = {
  DIAGNOSTICO: "Diagnóstico",
  PRIORIZACAO: "Priorização",
  PLANO: "Plano",
  IMPLANTACAO: "Implantação",
  EVIDENCIAS: "Evidências",
  AVALIACAO: "Avaliação",
  MELHORIA_CONTINUA: "Melhoria Contínua",
};

const ETAPA_ACAO: Record<string, { descricao: string; href: string; cta: string }> = {
  DIAGNOSTICO: {
    descricao: "Avalie os domínios de maturidade e identifique lacunas institucionais.",
    href: "/gestao/avaliacao-maturidade",
    cta: "Abrir avaliação de maturidade",
  },
  PRIORIZACAO: {
    descricao: "Priorize riscos e recomendações no painel executivo.",
    href: "/gestao/dashboard-executivo",
    cta: "Ver dashboard executivo",
  },
  PLANO: {
    descricao: "Organize o CAPEX e o plano diretor a partir das prioridades.",
    href: "/gestao/capex",
    cta: "Abrir CAPEX e Plano Diretor",
  },
  IMPLANTACAO: {
    descricao: "Vincule planos aos equipamentos e avance a implantação gradual.",
    href: "/gestao/mapeamento-planos",
    cta: "Abrir mapeamento de planos",
  },
  EVIDENCIAS: {
    descricao: "Registre evidências dos requisitos na central de conformidade.",
    href: "/gestao/conformidade",
    cta: "Abrir conformidade",
  },
  AVALIACAO: {
    descricao: "Acompanhe indicadores e o retrato atual do parque.",
    href: "/gestao/indicadores",
    cta: "Abrir indicadores",
  },
  MELHORIA_CONTINUA: {
    descricao: "Revise recomendações e prioridades do mês para o próximo ciclo.",
    href: "/gestao/dashboard-executivo",
    cta: "Voltar ao dashboard executivo",
  },
};

export default function JornadaPage() {
  const [etapa, setEtapa] = useState<string>("DIAGNOSTICO");
  const [etapas, setEtapas] = useState<string[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api<{ etapaAtual: string; etapas: string[] }>("/estrategico/jornada")
      .then((j) => {
        setEtapa(j.etapaAtual);
        setEtapas(j.etapas);
      })
      .catch((e) => setMsg(e.message));
  }, []);

  const lista = etapas.length ? etapas : Object.keys(LABELS);
  const idxAtual = Math.max(0, lista.indexOf(etapa));
  const progresso = useMemo(
    () => ({ feitos: idxAtual, total: lista.length || 7 }),
    [idxAtual, lista.length],
  );

  async function ir(e: string) {
    await api("/estrategico/jornada", { method: "PATCH", body: JSON.stringify({ etapaAtual: e }) });
    setEtapa(e);
    setMsg(`Etapa atual: ${LABELS[e] ?? e}`);
  }

  const acao = ETAPA_ACAO[etapa] ?? ETAPA_ACAO.DIAGNOSTICO;

  return (
    <TelaWs titulo="Jornada de Evolução">

    <div>
      <PageHeader
        title="Jornada de Evolução"
        subtitle={`${progresso.feitos} de ${progresso.total} etapas concluídas (etapa atual conta como em andamento)`}
      />
      {msg && <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600 }}>{msg}</div>}

      <div
        role="progressbar"
        aria-valuenow={progresso.feitos}
        aria-valuemin={0}
        aria-valuemax={progresso.total}
        style={{ height: 8, borderRadius: 99, background: "oklch(0.93 0.01 255)", overflow: "hidden", marginBottom: 16 }}
      >
        <div
          style={{
            width: `${progresso.total ? ((progresso.feitos + 0.5) / progresso.total) * 100 : 0}%`,
            height: "100%",
            background: "oklch(0.55 0.16 55)",
          }}
        />
      </div>

      <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
        {lista.map((e, i) => {
          const situacao = i < idxAtual ? "Concluída" : i === idxAtual ? "Em andamento" : "Próxima";
          const meta = ETAPA_ACAO[e];
          return (
            <Surface key={e} style={{ display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <div>
                  <strong style={{ fontSize: 14 }}>
                    {i + 1}. {LABELS[e] ?? e}
                  </strong>
                  <div style={{ fontSize: 12.5, color: "oklch(0.5 0.02 250)", marginTop: 4 }}>
                    {meta?.descricao}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <Badge tone={i === idxAtual ? "ATIVO" : i < idxAtual ? "CONCLUIDA" : "INATIVO"}>
                    {situacao}
                  </Badge>
                  <Btn variant={i === idxAtual ? "primary" : "ghost"} onClick={() => void ir(e)}>
                    {i === idxAtual ? "Atual" : "Definir como atual"}
                  </Btn>
                </div>
              </div>
              {i === idxAtual && meta && (
                <Link href={meta.href} style={{ fontSize: 13, fontWeight: 700, color: "oklch(0.45 0.14 255)" }}>
                  {meta.cta} →
                </Link>
              )}
            </Surface>
          );
        })}
      </div>

      <Surface>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>{LABELS[etapa]}</h2>
        <p style={{ fontSize: 13, color: "oklch(0.5 0.02 250)", margin: "0 0 12px" }}>
          {acao.descricao}
        </p>
        <Link href={acao.href} style={{ textDecoration: "none" }}>
          <Btn>{acao.cta}</Btn>
        </Link>
      </Surface>
    </div>
    </TelaWs>
  );
}
