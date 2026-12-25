import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { formatarMoeda } from "@aion/shared";
import { ordenarTriagemSolicitacoes } from "../src/app/(app)/os/triagem-ordenacao";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Exibe valor unitário da coluna Médio (Estoque › Itens) — espelha a célula da tabela. */
function exibirValorMedio(valorUnitario: number | null | undefined): string {
  return valorUnitario == null ? "—" : formatarMoeda(valorUnitario);
}

test('N25 QA: coluna Médio formata valorUnitario como moeda (47.5 → "R$ 47,50")', () => {
  // toLocaleString pt-BR usa NBSP entre símbolo e valor
  assert.equal(exibirValorMedio(47.5), "R$\u00a047,50");
  assert.equal(exibirValorMedio(Number("47.50")), "R$\u00a047,50");
  assert.equal(exibirValorMedio(null), "—");
  assert.equal(exibirValorMedio(undefined), "—");

  const estoque = fs.readFileSync(path.join(rootDir, "src/app/(app)/estoque/page.tsx"), "utf8");
  assert.match(
    estoque,
    /valorUnitario == null \? "—" : formatarMoeda\(i\.valorUnitario\)/,
    "Estoque › Itens deve formatar valorUnitario com formatarMoeda",
  );
  assert.doesNotMatch(
    estoque,
    /\{i\.valorUnitario \?\? "—"\}/,
    "valorUnitario não pode ser exibido cru na tabela de itens",
  );
});

test("N33 QA: PARADA_CRITICA pendente fica no topo antes de ALTA/MEDIA/BAIXA e de recusadas", () => {
  const items = [
    { id: "1", status: "PENDENTE", urgencia: "BAIXA", protocolo: "SOL-001" },
    { id: "2", status: "RECUSADA", urgencia: "PARADA_CRITICA", protocolo: "SOL-002" },
    { id: "3", status: "PENDENTE", urgencia: "MEDIA", protocolo: "SOL-003" },
    { id: "4", status: "PENDENTE", urgencia: "ALTA", protocolo: "SOL-004" },
    { id: "5", status: "PENDENTE", urgencia: "PARADA_CRITICA", protocolo: "SOL-005" },
    { id: "6", status: "APROVADA", urgencia: "ALTA", protocolo: "SOL-006" },
  ];

  const ordenados = ordenarTriagemSolicitacoes(items);
  assert.deepEqual(
    ordenados.map((s) => s.id),
    ["5", "4", "3", "1", "2", "6"],
    "ordem: pendentes PARADA_CRITICA→ALTA→MEDIA→BAIXA, depois recusadas/tratadas",
  );

  const page = fs.readFileSync(path.join(rootDir, "src/app/(app)/os/triagem-solicitacoes/page.tsx"), "utf8");
  assert.match(page, /ordenarTriagemSolicitacoes/);
  const helper = fs.readFileSync(path.join(rootDir, "src/app/(app)/os/triagem-ordenacao.ts"), "utf8");
  assert.match(helper, /PARADA_CRITICA:\s*0/);
});
