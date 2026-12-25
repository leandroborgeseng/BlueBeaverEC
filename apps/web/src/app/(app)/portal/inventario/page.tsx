"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { EstadoDados, TelaWs, contagemOuTraco, estadoDe } from "@/components/ws/tela";
import {
  Badge,
  DataTable,
  PageHeader,
  td,
  th,
} from "@/components/ui/aion-ui";

interface InventarioRow {
  tag: string;
  nome: string;
  situacao: string;
  setor: string;
  fabricante: string;
  modelo: string;
  tipo: string;
  criticidade: string;
}

export default function InventarioPage() {
  const [items, setItems] = useState<InventarioRow[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregar = useCallback(() => {
    setCarregando(true);
    setErro(null);
    api<InventarioRow[]>("/portal/inventario-setor")
      .then(setItems)
      .catch((e) => setErro(e instanceof Error ? e.message : "Erro"))
      .finally(() => setCarregando(false));
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const estado = estadoDe(carregando, erro, items.length === 0);

  return (
    <TelaWs titulo="Inventário do Setor" onAtualizar={carregar}>

    <div>
      <PageHeader
        title="Inventário do Setor"
        subtitle="Equipamentos vinculados ao(s) seu(s) setor(es)"
      />

      <div style={{ fontSize: 13, fontWeight: 600, color: "oklch(0.5 0.02 250)", margin: "0 0 10px" }}>
        {contagemOuTraco(estado, items.length)} equipamento(s)
      </div>

      <EstadoDados
        estado={estado}
        erro={erro}
        onRetry={carregar}
        textoErro="Não foi possível carregar o inventário do setor."
        textoVazio="Nenhum equipamento no inventário."
      >
      <DataTable>
        <thead>
          <tr>
            <th style={th}>TAG</th>
            <th style={th}>Equipamento</th>
            <th style={th}>Setor</th>
            <th style={th}>Fabricante / Modelo</th>
            <th style={th}>Tipo</th>
            <th style={th}>Criticidade</th>
            <th style={th}>Situação</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={row.tag}>
              <td style={{ ...td, whiteSpace: "nowrap" }}>
                <strong>{row.tag}</strong>
              </td>
              <td style={td}>{row.nome}</td>
              <td style={td}>{row.setor}</td>
              <td style={td}>
                {row.fabricante} / {row.modelo}
              </td>
              <td style={td}>{row.tipo}</td>
              <td style={td}>
                <Badge tone={row.criticidade}>{row.criticidade}</Badge>
              </td>
              <td style={td}>
                <Badge tone={row.situacao}>{row.situacao.replace(/_/g, " ")}</Badge>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      </EstadoDados>
    </div>
    </TelaWs>
  );
}
