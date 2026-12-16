import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));

function ler(rel) {
  return readFileSync(new URL(rel, `file://${src}`), "utf8");
}

const REGISTRADAS = [
  "/portal/abrir-solicitacao",
  "/portal/cronograma",
  "/portal/documentos",
  "/portal/inventario",
  "/portal/os-abertas",
  "/qualidade",
  "/qualidade/alertas",
  "/qualidade/documentos",
  "/qualidade/ocorrencias",
  "/qualidade/treinamentos",
  "/gestao/avaliacao-maturidade",
  "/gestao/capex",
  "/gestao/conformidade",
  "/gestao/cronograma-manutencao",
  "/gestao/dashboard-executivo",
  "/gestao/indicadores",
  "/gestao/jornada-evolucao",
  "/gestao/mapeamento-planos",
  "/gestao/planos-manutencao/previstas",
  "/gestao/planos-manutencao/previsto-realizado",
  "/estoque",
  "/financeiro",
  "/contratos",
  "/fornecedores",
  "/atendimentos-externos",
  "/auditorias",
  "/config/feriados",
  "/biblioteca-pops",
  "/laudos",
  "/laudos/novo",
  "/certificados",
];

const MOLDURA = [
  ...REGISTRADAS.map((rota) => `app/(app)${rota}/page.tsx`),
  "app/(app)/gestao/planos-manutencao/planejamento/page.tsx",
  "app/(app)/gestao/planos-manutencao/[id]/page.tsx",
  "app/(app)/fornecedores/[id]/page.tsx",
  "app/(app)/instrumentos/[id]/page.tsx",
  "app/(app)/portal/os/[numero]/page.tsx",
];

test("lote 2 registra as rotas estáticas no KeepAlive", () => {
  const reg = ler("components/ws/screen-registry.tsx");
  for (const rota of REGISTRADAS) {
    assert.match(reg, new RegExp(`"${rota.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`));
  }
  assert.doesNotMatch(reg, /planos-manutencao\/\[id\]/);
  assert.doesNotMatch(reg, /fornecedores\/\[id\]/);
  assert.doesNotMatch(reg, /instrumentos\/\[id\]/);
});

test("lote 2 usa a moldura e não inventa select-name", () => {
  for (const rel of MOLDURA) {
    const tela = ler(rel);
    assert.match(tela, /TelaWs/);
    assert.doesNotMatch(tela, /select-name/);
    const selects = tela.match(/<select\b[^>]*>/gs) ?? [];
    for (const tag of selects) {
      assert.match(tag, /aria-label=|id=/, rel);
    }
  }
});

test("o plano por id só ganha a moldura em volta do formulário", () => {
  const tela = ler("app/(app)/gestao/planos-manutencao/[id]/page.tsx");
  assert.match(tela, /<PlanoForm planoId=\{params\.id\} \/>/);
  assert.doesNotMatch(ler("components/planos/PlanoForm.tsx"), /TelaWs/);
});
