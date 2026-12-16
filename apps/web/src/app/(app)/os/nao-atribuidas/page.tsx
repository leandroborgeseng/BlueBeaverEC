"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { labelResponsavel } from "@/lib/session";
import { OsFilasNav } from "@/components/os/OsFilasNav";
import { TelaWs } from "@/components/ws/tela";
import { SlaChip } from "@/components/os/SlaChip";
import {
  Badge,
  Btn,
  Empty,
  Err,
  FieldLabel,
  PageHeader,
  PriorityBar,
  Surface,
  fieldStyle,
} from "@/components/ui/aion-ui";

interface OsRow {
  id: string;
  numero: number;
  codigo: string;
  prioridade: string;
  atrasada: boolean;
  slaLimite?: string | null;
  slaEstourado?: boolean;
  status?: string;
  equipamento?: { tag: string; nome: string } | null;
}

interface Colab {
  id: string;
  nome: string;
  matricula: string;
  funcao?: string | null;
  cargo?: string | null;
}

export default function NaoAtribuidasPage() {
  const [items, setItems] = useState<OsRow[]>([]);
  const [colabs, setColabs] = useState<Colab[]>([]);
  const [sel, setSel] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function load() {
    const [os, c] = await Promise.all([
      api<OsRow[]>("/os/nao-atribuidas"),
      api<Colab[]>("/os/responsaveis"),
    ]);
    setItems(os);
    setColabs(c);
  }

  useEffect(() => {
    void load().catch((e) => setErro(e.message));
  }, []);

  async function atribuir(numero: number) {
    const responsavelId = sel[String(numero)];
    if (!responsavelId) {
      setErro("Selecione um colaborador");
      return;
    }
    try {
      await api(`/os/${numero}/atribuir`, {
        method: "PATCH",
        body: JSON.stringify({ responsavelId, expectedResponsavelId: null }),
      });
      setMsg(`OS-${numero} atribuída`);
      setErro(null);
      await load();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao atribuir");
    }
  }

  return (
    <TelaWs titulo="Não atribuídas" onAtualizar={() => void load().catch((e) => setErro(e.message))}>
      <PageHeader
        title="Não atribuídas"
        subtitle={
          <span>
            Fila · ordenada por prioridade e abertura · <strong>{items.length}</strong> na fila
          </span>
        }
      />
      <OsFilasNav />

      {erro && <Err>{erro}</Err>}
      {msg && (
        <div style={{ marginBottom: 12, fontSize: 13, fontWeight: 600, color: "oklch(0.45 0.13 150)" }}>{msg}</div>
      )}

      <div style={{ display: "grid", gap: 10 }}>
        {items.map((os) => (
          <Surface
            key={os.id}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr minmax(180px, 220px) auto",
              gap: 12,
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", minWidth: 0 }}>
              <PriorityBar prioridade={os.prioridade} />
              <div>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <strong>{os.codigo}</strong>
                  <Badge tone={os.prioridade}>{os.prioridade}</Badge>
                  <SlaChip slaLimite={os.slaLimite} slaEstourado={os.slaEstourado} status={os.status} />
                  {os.atrasada && <Badge tone="ATRASADA">ATRASADA</Badge>}
                </div>
                <div style={{ fontSize: 13, color: "oklch(0.5 0.02 250)", marginTop: 4 }}>
                  {os.equipamento?.tag ?? "—"} — {os.equipamento?.nome ?? "Chamado do setor"}
                </div>
              </div>
            </div>
            <div>
              <FieldLabel>Responsável</FieldLabel>
              <select
                aria-label={`Responsável da OS ${os.codigo}`}
                value={sel[String(os.numero)] ?? ""}
                onChange={(e) => setSel((s) => ({ ...s, [String(os.numero)]: e.target.value }))}
                style={fieldStyle}
              >
                <option value="">Selecionar…</option>
                {colabs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {labelResponsavel(c)}
                  </option>
                ))}
              </select>
            </div>
            <Btn onClick={() => void atribuir(os.numero)}>Atribuir</Btn>
          </Surface>
        ))}
        {items.length === 0 && <Empty text="Fila vazia — todas as OS estão atribuídas." />}
      </div>
    </TelaWs>
  );
}
