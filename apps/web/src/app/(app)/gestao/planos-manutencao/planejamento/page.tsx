"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { api, downloadApi } from "@/lib/api";
import { formatarMesCurto } from "@aion/shared";
import { Badge, Btn, DataTable, Empty, Err, FieldLabel, PageHeader, Panel, fieldStyle, td, th } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";
import { BbDate } from "@/components/ws/BbDate";

type Celula = { mes: string; total: number; ocorrencias: Array<{ itemId: string; codigo: string; data: string | null; situacao: string }> };
type Linha = { id: string; codigo: number; descricao: string; periodicidade: string; celulas: Celula[] };
type CronItem = { id: string; data: string | null; plano: string; tag: string | null; equipamento: string | null; setor: string | null; situacao: string; os?: { codigo: string } | null; href: string };

function Tela() {
  const sp = useSearchParams();
  const [aba, setAba] = useState<"planejamento" | "cronograma">(sp.get("aba") === "cronograma" ? "cronograma" : "planejamento");
  const hoje = new Date();
  const [inicio, setInicio] = useState(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`);
  const [oficina, setOficina] = useState("");
  const [dados, setDados] = useState<{ meses: string[]; linhas: Linha[]; totais: Array<{ mes: string; total: number }> } | null>(null);
  const [drill, setDrill] = useState<Celula | null>(null);
  const [escala, setEscala] = useState("semanal");
  const [agrupar, setAgrupar] = useState("nenhum");
  const [dia, setDia] = useState(hoje.toISOString().slice(0, 10));
  const [cron, setCron] = useState<CronItem[]>([]);
  const [erro, setErro] = useState("");

  useEffect(() => {
    if (aba !== "planejamento") return;
    api<NonNullable<typeof dados>>(`/planos-manutencao/planejamento?inicio=${inicio}${oficina ? `&oficina=${encodeURIComponent(oficina)}` : ""}`)
      .then(setDados)
      .catch((e: Error) => setErro(e.message));
  }, [aba, inicio, oficina]);

  useEffect(() => {
    if (aba !== "cronograma") return;
    const q = new URLSearchParams({ inicio: dia, escala, agrupar });
    api<{ itens: CronItem[] }>(`/planos-manutencao/cronograma?${q}`)
      .then((r) => setCron(r.itens))
      .catch((e: Error) => setErro(e.message));
  }, [aba, dia, escala, agrupar]);

  return (
    <div>
      <PageHeader
        title="Planejamento e cronograma"
        subtitle="Doze meses de ocorrências previstas e a escala de execução."
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <Btn href="/gestao/planos-manutencao" variant="ghost">Planos</Btn>
            <Btn size="sm" variant="secondary" onClick={() => void downloadApi(`/planos-manutencao/${aba}/exportar?formato=xlsx${aba === "planejamento" ? `&inicio=${inicio}` : `&inicio=${dia}&escala=${escala}`}`, undefined, `${aba}.xlsx`)}>XLSX</Btn>
            <Btn size="sm" variant="ghost" onClick={() => void downloadApi(`/planos-manutencao/${aba}/exportar?formato=pdf${aba === "planejamento" ? `&inicio=${inicio}` : `&inicio=${dia}&escala=${escala}`}`, undefined, `${aba}.pdf`)}>PDF</Btn>
          </div>
        }
      />
      {erro && <Err>{erro}</Err>}
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Btn variant={aba === "planejamento" ? "primary" : "ghost"} onClick={() => setAba("planejamento")}>Planejamento</Btn>
        <Btn variant={aba === "cronograma" ? "primary" : "ghost"} onClick={() => setAba("cronograma")}>Cronograma</Btn>
      </div>
      {aba === "planejamento" && (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            <div>
              <FieldLabel htmlFor="plan-oficina">Oficina</FieldLabel>
              <input id="plan-oficina" value={oficina} onChange={(e) => setOficina(e.target.value)} style={fieldStyle} />
            </div>
            <div>
              <FieldLabel>Mês inicial</FieldLabel>
              <BbDate mode="month" value={inicio} onChange={(iso) => setInicio(iso)} style={fieldStyle} />
            </div>
          </div>
          <DataTable>
            <thead>
              <tr>
                <th style={th}>Plano</th>
                <th style={th}>Periodicidade</th>
                {(dados?.meses ?? []).map((m) => <th key={m} style={{ ...th, whiteSpace: "nowrap" }}>{formatarMesCurto(m)}</th>)}
              </tr>
            </thead>
            <tbody>
              {(dados?.linhas ?? []).length === 0 && <tr><td style={td} colSpan={14}><Empty text="Nenhum plano no período." /></td></tr>}
              {(dados?.linhas ?? []).map((l) => (
                <tr key={l.id}>
                  <td style={td}><a href={`/gestao/planos-manutencao/${l.id}`}>{l.codigo} {l.descricao}</a></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{l.periodicidade}</td>
                  {l.celulas.map((c) => (
                    <td key={c.mes} style={{ ...td, cursor: "pointer", whiteSpace: "nowrap" }} onClick={() => setDrill(c)}>{c.total}</td>
                  ))}
                </tr>
              ))}
              <tr>
                <td style={td}><strong>Total</strong></td>
                <td style={td}></td>
                {(dados?.totais ?? []).map((t) => <td key={t.mes} style={td}><strong>{t.total}</strong></td>)}
              </tr>
            </tbody>
          </DataTable>
          {drill && (
            <Panel title={`Ocorrências de ${drill.mes}`}>
              {drill.ocorrencias.length === 0 && <Empty text="Sem ocorrências nesta célula." />}
              <ul>
                {drill.ocorrencias.map((o, i) => (
                  <li key={`${o.itemId}-${i}`}>{o.codigo} · {o.data} · <Badge>{o.situacao}</Badge></li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
      {aba === "cronograma" && (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <FieldLabel>Data inicial</FieldLabel>
              <BbDate value={dia} onChange={(iso) => setDia(iso)} style={fieldStyle} />
            </div>
            <div>
              <FieldLabel>Escala</FieldLabel>
              <select aria-label="Escala" value={escala} onChange={(e) => setEscala(e.target.value)} style={fieldStyle}>
                <option value="semanal">Semanal</option>
                <option value="mensal">Mensal</option>
                <option value="anual">Anual</option>
              </select>
            </div>
            <div>
              <FieldLabel>Agrupar por</FieldLabel>
              <select aria-label="Agrupar por" value={agrupar} onChange={(e) => setAgrupar(e.target.value)} style={fieldStyle}>
                <option value="nenhum">Nenhum</option>
                <option value="setor">Setor</option>
                <option value="equipamento">Equipamento</option>
              </select>
            </div>
          </div>
          <DataTable>
            <thead>
              <tr>
                <th style={th}>{agrupar === "setor" ? "Setor" : agrupar === "equipamento" ? "Equipamento" : "Data"}</th>
                <th style={th}>Plano</th>
                <th style={th}>TAG</th>
                <th style={th}>Situação</th>
                <th style={th}>OS</th>
              </tr>
            </thead>
            <tbody>
              {cron.length === 0 && <tr><td style={td} colSpan={5}><Empty text="Nada nesta escala." /></td></tr>}
              {cron.map((c) => (
                <tr key={c.id}>
                  <td style={td}>{agrupar === "setor" ? c.setor : agrupar === "equipamento" ? c.equipamento : c.data}</td>
                  <td style={td}><a href={c.href}>{c.plano}</a></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{c.tag}</td>
                  <td style={td}><Badge tone={c.situacao === "Atrasada" ? "danger" : c.situacao === "Realizada" ? "ok" : "info"}>{c.situacao}</Badge></td>
                  <td style={{ ...td, whiteSpace: "nowrap" }}>{c.os?.codigo ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </>
      )}
    </div>
  );
}

export default function PlanejamentoPage() {
  return (
    <TelaWs titulo="Planejamento e cronograma">

    <Suspense fallback={null}>
      <Tela />
    </Suspense>
    </TelaWs>
  );
}
