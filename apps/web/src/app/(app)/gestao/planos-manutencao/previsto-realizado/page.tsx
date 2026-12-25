"use client";

import { useEffect, useMemo, useState } from "react";
import {
  descreverPrevistoRealizado,
  formatarMesCurto,
  formatarPrevistoRealizado,
} from "@aion/shared";
import { api, downloadApi } from "@/lib/api";
import { Badge, Btn, Empty, Err, FieldLabel, KpiCard, PageHeader, fieldStyle } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";

type Oc = { data: string; status: string; realizadaEm: string | null };
type Col = {
  chave: string;
  P: number;
  R: number;
  percentual: number | null;
  abaixo: boolean | null;
  ocorrencias?: Oc[];
};
type Linha = {
  id: string;
  codigo: number;
  descricao: string;
  periodicidade: string;
  totalItens: number;
  emExecucao: number;
  colunas: Col[];
};

function mesAtualChave(mes: string, ano: string) {
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

export default function PrevistoRealizadoPage() {
  const hoje = new Date();
  const [oficina, setOficina] = useState("");
  const [mes, setMes] = useState(String(hoje.getMonth() + 1));
  const [ano, setAno] = useState(String(hoje.getFullYear()));
  const [indice, setIndice] = useState("100");
  const [tipo, setTipo] = useState("");
  const [dados, setDados] = useState<{
    indiceGeral: number | null;
    planosAbaixo: number;
    osAtrasadas: number;
    meses: Array<{ chave: string }>;
    linhas: Linha[];
  } | null>(null);
  const [drill, setDrill] = useState<{ titulo: string; itens: Oc[] } | null>(null);
  const [erro, setErro] = useState("");

  const qs = `oficina=${encodeURIComponent(oficina)}&mes=${mes}&ano=${ano}&indice=${indice}${tipo ? `&tipoAtividade=${tipo}` : ""}`;
  const chaveMesAtual = useMemo(() => mesAtualChave(mes, ano), [mes, ano]);

  useEffect(() => {
    api<NonNullable<typeof dados>>(`/planos-manutencao/previsto-realizado?${qs}`)
      .then(setDados)
      .catch((e: Error) => setErro(e.message));
  }, [qs]);

  const leftStickyMes = 220;

  return (
    <TelaWs titulo="Previsto × realizado">
      <div>
        <PageHeader
          title="Previsto × realizado"
          subtitle="P é o previsto no mês. R conta a realização no mês previsto. Fechada sem laudo aprovado não entra em R."
          secondary={
            <>
              <Btn variant="secondary" size="sm" onClick={() => void downloadApi(`/planos-manutencao/previsto-realizado/exportar?formato=xlsx&${qs}`)}>
                XLSX
              </Btn>
              <Btn variant="ghost" size="sm" onClick={() => void downloadApi(`/planos-manutencao/previsto-realizado/exportar?formato=pdf&${qs}`)}>
                PDF
              </Btn>
            </>
          }
        />
        {erro && <Err>{erro}</Err>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <div>
            <FieldLabel htmlFor="pr-oficina">Oficina</FieldLabel>
            <input id="pr-oficina" value={oficina} onChange={(e) => setOficina(e.target.value)} style={fieldStyle} />
          </div>
          <div>
            <FieldLabel htmlFor="pr-mes">Mês</FieldLabel>
            <input id="pr-mes" type="number" min={1} max={12} value={mes} onChange={(e) => setMes(e.target.value)} style={fieldStyle} />
          </div>
          <div>
            <FieldLabel htmlFor="pr-ano">Ano</FieldLabel>
            <input id="pr-ano" type="number" value={ano} onChange={(e) => setAno(e.target.value)} style={fieldStyle} />
          </div>
          <div>
            <FieldLabel htmlFor="pr-indice">Índice desejado (%)</FieldLabel>
            <input id="pr-indice" type="number" value={indice} onChange={(e) => setIndice(e.target.value)} style={fieldStyle} />
          </div>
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

        <div className="bb-pr-wrap">
          <div className="bb-pr-table-scroll">
            <table className="bb-pr-table">
              <thead>
                <tr>
                  <th className="bb-pr-sticky-plan">Plano</th>
                  <th className="bb-nowrap">Periodicidade</th>
                  <th className="bb-nowrap">Total itens</th>
                  <th className="bb-nowrap">Em execução</th>
                  {(dados?.meses ?? []).map((m) => {
                    const atual = m.chave === chaveMesAtual;
                    return (
                      <th
                        key={m.chave}
                        className={`bb-nowrap${atual ? " bb-pr-sticky-mes" : ""}`}
                        style={atual ? { left: leftStickyMes } : undefined}
                      >
                        {formatarMesCurto(m.chave)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {(dados?.linhas ?? []).length === 0 && (
                  <tr>
                    <td colSpan={16}>
                      <Empty text="Nenhum plano." />
                    </td>
                  </tr>
                )}
                {(dados?.linhas ?? []).map((l) => {
                  const nome = `${l.codigo} ${l.descricao}`;
                  return (
                    <tr key={l.id}>
                      <td className="bb-pr-sticky-plan">
                        <a href={`/gestao/planos-manutencao/${l.id}`} className="bb-pr-plan-nome" title={nome}>
                          {nome}
                        </a>
                      </td>
                      <td className="bb-nowrap">{l.periodicidade}</td>
                      <td className="bb-nowrap">{l.totalItens}</td>
                      <td className="bb-nowrap">{l.emExecucao}</td>
                      {l.colunas.map((c) => {
                        const temPrevisao = c.percentual != null || c.P > 0;
                        const texto = formatarPrevistoRealizado(c.P, c.R, temPrevisao);
                        const desc = descreverPrevistoRealizado(c.P, c.R, temPrevisao, c.percentual);
                        const atual = c.chave === chaveMesAtual;
                        const cls = !temPrevisao
                          ? "bb-pr-cell is-vazio"
                          : c.abaixo
                            ? "bb-pr-cell is-abaixo"
                            : "bb-pr-cell is-ok";
                        return (
                          <td
                            key={c.chave}
                            className={`${cls}${atual ? " bb-pr-sticky-mes" : ""}`}
                            style={atual ? { left: leftStickyMes } : undefined}
                            title={desc}
                            aria-label={desc}
                            role={temPrevisao ? "button" : undefined}
                            tabIndex={temPrevisao ? 0 : undefined}
                            onClick={() => {
                              if (!temPrevisao) return;
                              setDrill({
                                titulo: `${nome} · ${formatarMesCurto(c.chave)}`,
                                itens: c.ocorrencias ?? [],
                              });
                            }}
                            onKeyDown={(e) => {
                              if (!temPrevisao) return;
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setDrill({
                                  titulo: `${nome} · ${formatarMesCurto(c.chave)}`,
                                  itens: c.ocorrencias ?? [],
                                });
                              }
                            }}
                          >
                            {texto}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {drill ? (
            <aside className="bb-pr-side" aria-label="Detalhe do plano no mês">
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "start" }}>
                <h3>{drill.titulo}</h3>
                <Btn variant="ghost" size="sm" onClick={() => setDrill(null)} aria-label="Fechar painel">
                  Fechar
                </Btn>
              </div>
              {drill.itens.length === 0 ? (
                <Empty text="Sem ocorrências." />
              ) : (
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {drill.itens.map((o, i) => (
                    <li key={i} style={{ marginBottom: 6 }}>
                      {o.data} ·{" "}
                      <Badge>{o.status === "AGUARDANDO_LAUDO" ? "Fechada – aguardando laudo" : o.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </aside>
          ) : null}
        </div>
      </div>
    </TelaWs>
  );
}
