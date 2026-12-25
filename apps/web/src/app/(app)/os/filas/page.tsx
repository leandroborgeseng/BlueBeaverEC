"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { OsFilasNav } from "@/components/os/OsFilasNav";
import { PageHeader, Surface } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";

type AreaCounts = {
  naoAtribuidas: number;
  minhas: number;
  doOutro: number;
  emAtendimento: number;
  aguardando: number;
};

type CardStats = {
  total: number | null;
  atrasadas: number | null;
  detalhe?: string;
};

const CARDS = [
  {
    href: "/os/area",
    title: "Área de trabalho",
    body: "Fila do dia: não atribuídas, minhas, do outro, em atendimento e aguardando.",
    key: "area" as const,
  },
  {
    href: "/os/quadro-processos",
    title: "Quadro de processos",
    body: "Visão kanban por status. Use para acompanhar o fluxo e mover OS entre etapas.",
    key: "quadro" as const,
  },
  {
    href: "/os/triagem-solicitacoes",
    title: "Triagem de solicitações",
    body: "Entrada do portal do solicitante. Aprove (gera OS) ou recuse com justificativa.",
    key: "triagem" as const,
  },
  {
    href: "/os/nao-atribuidas",
    title: "Não atribuídas",
    body: "OS abertas sem técnico. Priorize atrasadas e distribua a equipe.",
    key: "naoAtribuidas" as const,
  },
] as const;

export default function OsFilasHubPage() {
  const [stats, setStats] = useState<Record<string, CardStats>>({});

  useEffect(() => {
    let cancel = false;
    async function load() {
      try {
        const [area, listAtrasadas, naoAtrib, solicitacoes] = await Promise.all([
          api<AreaCounts>("/os/area").catch(() => null),
          api<{ total?: number; items?: Array<{ atrasada?: boolean }> }>("/os?atrasada=1&pageSize=1").catch(() => null),
          api<Array<{ atrasada?: boolean; codigo?: string; numero?: number }>>("/os/nao-atribuidas").catch(() => []),
          api<Array<{ status?: string }>>("/solicitacoes").catch(() => []),
        ]);
        if (cancel) return;
        const areaTotal = area
          ? area.naoAtribuidas + area.minhas + area.doOutro + area.emAtendimento + area.aguardando
          : null;
        const atrasadasTotal = listAtrasadas?.total ?? listAtrasadas?.items?.length ?? null;
        const naoAtribList = Array.isArray(naoAtrib) ? naoAtrib : [];
        const naoAtrasadas = naoAtribList.filter((o) => o.atrasada).length;
        const maisAtrasada = naoAtribList.find((o) => o.atrasada);
        const pendentes = (Array.isArray(solicitacoes) ? solicitacoes : []).filter((s) => s.status === "PENDENTE").length;
        setStats({
          area: {
            total: areaTotal,
            atrasadas: atrasadasTotal,
            detalhe: area ? `${area.naoAtribuidas} sem técnico · ${area.emAtendimento} em atendimento` : undefined,
          },
          quadro: {
            total: areaTotal,
            atrasadas: atrasadasTotal,
            detalhe: atrasadasTotal != null ? `${atrasadasTotal} OS atrasada(s) no parque` : undefined,
          },
          triagem: {
            total: pendentes,
            atrasadas: null,
            detalhe: pendentes > 0 ? "Aguardando aprovação" : "Fila limpa",
          },
          naoAtribuidas: {
            total: naoAtribList.length,
            atrasadas: naoAtrasadas,
            detalhe: maisAtrasada
              ? `Mais atrasada: ${maisAtrasada.codigo ?? `OS-${maisAtrasada.numero}`}`
              : naoAtribList.length === 0
                ? "Todas atribuídas"
                : "Nenhuma atrasada nesta fila",
          },
        });
      } catch {
        if (!cancel) setStats({});
      }
    }
    void load();
    return () => {
      cancel = true;
    };
  }, []);

  return (
    <TelaWs titulo="Filas de OS">
      <PageHeader
        title="Filas de OS"
        subtitle="Resumo das filas com contagem e atraso — escolha a superfície conforme a tarefa"
      />
      <OsFilasNav />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 14 }}>
        {CARDS.map((card) => {
          const st = stats[card.key];
          return (
            <Link key={card.href} href={card.href} style={{ textDecoration: "none", color: "inherit" }}>
              <Surface
                style={{
                  height: "100%",
                  transition: "background 0.12s",
                }}
              >
                <strong style={{ display: "block", fontSize: 16, marginBottom: 8 }}>{card.title}</strong>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: "oklch(0.45 0.02 250)" }}>
                  {card.body}
                </p>
                {st && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: "8px 10px",
                      borderRadius: 8,
                      background: "oklch(0.97 0.01 255)",
                      fontSize: 12.5,
                      lineHeight: 1.4,
                    }}
                  >
                    {st.total != null && (
                      <div style={{ fontWeight: 700 }}>
                        {st.total} {st.total === 1 ? "item" : "itens"}
                        {st.atrasadas != null && st.atrasadas > 0 ? (
                          <span style={{ color: "oklch(0.5 0.16 25)", marginLeft: 6 }}>
                            · {st.atrasadas} atrasada{st.atrasadas === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </div>
                    )}
                    {st.detalhe && (
                      <div style={{ color: "oklch(0.45 0.02 250)", marginTop: 2 }}>{st.detalhe}</div>
                    )}
                  </div>
                )}
                <span
                  style={{
                    display: "inline-block",
                    marginTop: 14,
                    fontSize: 13,
                    fontWeight: 700,
                    color: "oklch(0.45 0.14 255)",
                  }}
                >
                  Abrir →
                </span>
              </Surface>
            </Link>
          );
        })}
      </div>
    </TelaWs>
  );
}
