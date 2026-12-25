"use client";

import { useMemo, useState } from "react";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { api } from "@/lib/api";
import { useCan, useSession } from "@/lib/session";
import { podeProgramar } from "@/components/planos/programa";
import { BbEmptyState, Btn, DataTable, Err, FieldLabel, PageHeader, fieldStyle, td, th } from "@/components/ui/aion-ui";
import { TelaWs } from "@/components/ws/tela";
import { BbDate } from "@/components/ws/BbDate";

type Linha = {
  itemId: string;
  planoId: string;
  plano: string;
  tag: string;
  patrimonio: string;
  nSerie: string;
  descricao: string;
  dataPrevista: string | null;
  dataProgramada: string | null;
  situacao: string;
  os: { numero: number; codigo: string | null } | null;
};

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export default function PrevistasPage() {
  const me = useSession();
  const podeAdministrar = useCan("os", PERMISSAO_NIVEL.EDICAO_APROVACAO);
  const opera = useCan("os", PERMISSAO_NIVEL.EDICAO);
  const programa = podeProgramar(me?.perfil) && podeAdministrar;
  const hoje = new Date();
  const [de, setDe] = useState(iso(hoje));
  const [ate, setAte] = useState(iso(hoje));
  const [planoNome, setPlanoNome] = useState("");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [erro, setErro] = useState("");
  const [msg, setMsg] = useState("");

  async function buscar() {
    setErro("");
    try {
      const q = new URLSearchParams({ de, ate });
      const todas = await api<Linha[]>(`/planos-manutencao/previstas?${q}`);
      const termo = planoNome.trim().toLowerCase();
      setLinhas(termo ? todas.filter((l) => l.plano.toLowerCase().includes(termo)) : todas);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
    }
  }

  const grupos = useMemo(() => {
    const map = new Map<string, Linha[]>();
    for (const l of linhas) map.set(l.plano, [...(map.get(l.plano) ?? []), l]);
    return [...map.entries()];
  }, [linhas]);

  function atalho(qual: "hoje" | "semana" | "mes") {
    const ini = new Date();
    const fim = new Date();
    if (qual === "semana") {
      const dia = ini.getDay();
      ini.setDate(ini.getDate() - dia);
      fim.setDate(ini.getDate() + 6);
    }
    if (qual === "mes") {
      ini.setDate(1);
      fim.setMonth(fim.getMonth() + 1, 0);
    }
    setDe(iso(ini));
    setAte(iso(fim));
  }

  return (
    <TelaWs titulo="Manutenções previstas">

    <div>
      <PageHeader
        title="Manutenções previstas"
        subtitle="Procure pelo período e antecipe as OS selecionadas, ou gere as OS do dia."
        actions={
          <div style={{ display: "flex", gap: 8 }}>
            {opera && <Btn variant="secondary" onClick={() => void api("/planos-manutencao/gerar-os", { method: "POST" }).then((r) => setMsg(`Geração: ${JSON.stringify(r)}`)).catch((e: Error) => setErro(e.message))}>Gerar OS do dia</Btn>}
            {programa && (
              <Btn disabled={sel.length === 0} onClick={() => {
                const lista = linhas.filter((l) => sel.includes(l.itemId)).map((l) => `${l.tag} ${l.descricao}`).join("\n");
                if (!window.confirm(`Antecipar estas OS?\n${lista}`)) return;
                void api("/planos-manutencao/previstas/antecipar", { method: "POST", body: JSON.stringify({ itemIds: sel }) })
                  .then(() => buscar())
                  .catch((e: Error) => setErro(e.message));
              }}>Antecipar OS selecionadas</Btn>
            )}
          </div>
        }
      />
      {erro && <Err>{erro}</Err>}
      {msg && <p>{msg}</p>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 12 }}>
        <div><FieldLabel>Data inicial</FieldLabel><BbDate value={de} onChange={(iso) => setDe(iso)} style={fieldStyle} /></div>
        <div><FieldLabel>Data final</FieldLabel><BbDate value={ate} onChange={(iso) => setAte(iso)} style={fieldStyle} /></div>
        <div><FieldLabel htmlFor="prev-plano">Plano de manutenção</FieldLabel><input id="prev-plano" value={planoNome} onChange={(e) => setPlanoNome(e.target.value)} placeholder="Nome do plano" style={fieldStyle} /></div>
        <Btn variant="ghost" onClick={() => atalho("hoje")}>Hoje</Btn>
        <Btn variant="ghost" onClick={() => atalho("semana")}>Esta semana</Btn>
        <Btn variant="ghost" onClick={() => atalho("mes")}>Este mês</Btn>
        <Btn onClick={() => void buscar()}>Atualizar</Btn>
      </div>
      {grupos.length === 0 && (
        <BbEmptyState
          title="Nenhuma ocorrência no período"
          description="Informe data inicial e final e toque em Atualizar para listar as atividades previstas."
          action={
            <Btn onClick={() => void buscar()}>Atualizar período</Btn>
          }
        />
      )}
      {grupos.map(([plano, itens]) => (
        <div key={plano} style={{ marginBottom: 16 }}>
          <h3 style={{ fontSize: 16 }}>{plano}</h3>
          <DataTable>
            <thead>
              <tr>
                {programa && <th style={th}></th>}
                <th style={th}>TAG</th>
                <th style={th}>Patrimônio</th>
                <th style={th}>Nº série</th>
                <th style={th}>Descrição/Setor</th>
                <th style={th}>Data prevista</th>
                <th style={th}>Data programada</th>
                <th style={th}>Situação</th>
              </tr>
            </thead>
            <tbody>
              {itens.map((i) => (
                <tr key={i.itemId}>
                  {programa && (
                    <td style={td}>
                      <input type="checkbox" checked={sel.includes(i.itemId)} onChange={(e) => setSel(e.target.checked ? [...sel, i.itemId] : sel.filter((x) => x !== i.itemId))} />
                    </td>
                  )}
                  <td style={td}>{i.tag}</td>
                  <td style={td}>{i.patrimonio}</td>
                  <td style={td}>{i.nSerie}</td>
                  <td style={td}>{i.descricao}</td>
                  <td style={td}>{i.dataPrevista}</td>
                  <td style={td}>{i.dataProgramada}</td>
                  <td style={td}>{i.situacao}{i.os ? ` · ${i.os.codigo ?? i.os.numero}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        </div>
      ))}
    </div>
    </TelaWs>
  );
}
