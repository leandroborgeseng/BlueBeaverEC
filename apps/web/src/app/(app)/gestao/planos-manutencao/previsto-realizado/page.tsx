"use client";

import { useEffect, useState } from "react";
import { api, downloadApi } from "@/lib/api";
import { Badge, Btn, DataTable, Empty, Err, FieldLabel, KpiCard, PageHeader, Panel, fieldStyle, td, th } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";

type Oc = { data: string; status: string; realizadaEm: string | null };
type Col = { chave: string; P: number; R: number; percentual: number | null; abaixo: boolean | null; ocorrencias?: Oc[] };
type Linha = { id: string; codigo: number; descricao: string; periodicidade: string; totalItens: number; emExecucao: number; colunas: Col[] };

export default function PrevistoRealizadoPage() {
  const hoje = new Date();
  const [oficina, setOficina] = useState("");
  const [mes, setMes] = useState(String(hoje.getMonth() + 1));
  const [ano, setAno] = useState(String(hoje.getFullYear()));
  const [indice, setIndice] = useState("100");
  const [tipo, setTipo] = useState("");
  const [dados, setDados] = useState<{ indiceGeral: number | null; planosAbaixo: number; osAtrasadas: number; meses: Array<{ chave: string }>; linhas: Linha[] } | null>(null);
  const [drill, setDrill] = useState<Oc[] | null>(null);
  const [erro, setErro] = useState("");

  const qs = `oficina=${encodeURIComponent(oficina)}&mes=${mes}&ano=${ano}&indice=${indice}${tipo ? `&tipoAtividade=${tipo}` : ""}`;

  useEffect(() => {
    api<NonNullable<typeof dados>>(`/planos-manutencao/previsto-realizado?${qs}`)
      .then(setDados)
      .catch((e: Error) => setErro(e.message));
  }, [qs]);

  return (
    <TelaWs titulo="Previsto × realizado">

    <div>
      <PageHeader
        title="Previsto × realizado"
        subtitle="P é o previsto no mês. R conta a realização no mês previsto. Fechada sem laudo aprovado não entra em R."
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            <Btn variant="secondary" size="sm" onClick={() => void downloadApi(`/planos-manutencao/previsto-realizado/exportar?formato=xlsx&${qs}`)}>XLSX</Btn>
            <Btn variant="ghost" size="sm" onClick={() => void downloadApi(`/planos-manutencao/previsto-realizado/exportar?formato=pdf&${qs}`)}>PDF</Btn>
          </div>
        }
      />
      {erro && <Err>{erro}</Err>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <div><FieldLabel htmlFor="pr-oficina">Oficina</FieldLabel><input id="pr-oficina" value={oficina} onChange={(e) => setOficina(e.target.value)} style={fieldStyle} /></div>
        <div><FieldLabel htmlFor="pr-mes">Mês</FieldLabel><input id="pr-mes" type="number" min={1} max={12} value={mes} onChange={(e) => setMes(e.target.value)} style={fieldStyle} /></div>
        <div><FieldLabel htmlFor="pr-ano">Ano</FieldLabel><input id="pr-ano" type="number" value={ano} onChange={(e) => setAno(e.target.value)} style={fieldStyle} /></div>
        <div><FieldLabel htmlFor="pr-indice">Índice desejado (%)</FieldLabel><input id="pr-indice" type="number" value={indice} onChange={(e) => setIndice(e.target.value)} style={fieldStyle} /></div>
        <div>
          <FieldLabel>Tipo de atividade</FieldLabel>
          <select aria-label="Tipo de atividade" value={tipo} onChange={(e) => setTipo(e.target.value)} style={fieldStyle}>
            <option value="">Todos</option>
            <option value="PREVENTIVA">PREVENTIVA</option>
            <option value="CALIBRACAO">CALIBRACAO</option>
            <option value="TSE">TSE</option>
            <option value="QUALIFICACAO">QUALIFICACAO</option>
          </select>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 12 }}>
        <KpiCard label="Índice geral do mês" value={dados?.indiceGeral == null ? "—" : `${dados.indiceGeral}%`} />
        <KpiCard label="Planos abaixo do índice" value={String(dados?.planosAbaixo ?? 0)} />
        <KpiCard label="OS de plano atrasadas" value={String(dados?.osAtrasadas ?? 0)} />
      </div>
      <DataTable>
        <thead>
          <tr>
            <th style={th}>Plano</th>
            <th style={th}>Periodicidade</th>
            <th style={th}>Total itens</th>
            <th style={th}>Em execução</th>
            {(dados?.meses ?? []).map((m) => <th key={m.chave} style={th}>{m.chave}</th>)}
          </tr>
        </thead>
        <tbody>
          {(dados?.linhas ?? []).length === 0 && <tr><td style={td} colSpan={16}><Empty text="Nenhum plano." /></td></tr>}
          {(dados?.linhas ?? []).map((l) => (
            <tr key={l.id}>
              <td style={td}><a href={`/gestao/planos-manutencao/${l.id}`}>{l.codigo} {l.descricao}</a></td>
              <td style={td}>{l.periodicidade}</td>
              <td style={td}>{l.totalItens}</td>
              <td style={td}>{l.emExecucao}</td>
              {l.colunas.map((c) => (
                <td key={c.chave} style={{ ...td, color: c.abaixo ? "var(--aion-danger)" : c.percentual == null ? "var(--aion-muted)" : "var(--aion-success)", cursor: "pointer" }} onClick={() => setDrill(c.ocorrencias ?? [])}>
                  P {c.P} · R {c.R}<br />{c.percentual == null ? "—" : `${Math.round(c.percentual)}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </DataTable>
      {drill && (
        <Panel title="Ocorrências do mês">
          {drill.length === 0 && <Empty text="Sem ocorrências." />}
          <ul>
            {drill.map((o, i) => (
              <li key={i}>{o.data} · <Badge>{o.status === "AGUARDANDO_LAUDO" ? "Fechada – aguardando laudo" : o.status}</Badge></li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
    </TelaWs>
  );
}
