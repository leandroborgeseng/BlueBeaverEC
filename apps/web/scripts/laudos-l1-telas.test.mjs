import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));

function ler(rel) {
  return readFileSync(join(src, rel), "utf8");
}

test("tela de procedimentos no workspace: árvore, toolbar e F2", () => {
  const tela = ler("components/screens/ProcedimentosScreen.tsx");
  assert.match(tela, /Procedimentos de Manutenção/);
  assert.match(tela, /Novo/);
  assert.match(tela, /Alterar/);
  assert.match(tela, /Consultar/);
  assert.match(tela, /Log/);
  assert.match(tela, /Propriedades/);
  assert.match(tela, /Duplicar/);
  assert.match(tela, /useListF2\("\/procedimentos-laudo"/);
  assert.match(tela, /somenteNaoPublicados/);
  assert.match(tela, /kind: "procedimento"/);
  const reg = ler("components/ws/screen-registry.tsx");
  assert.match(reg, /\/procedimentos-laudo": ProcedimentosScreen/);
  assert.match(reg, /\/instrumentos": InstrumentosPage/);
});

test("padrão: grade do certificado, rastreabilidade e janela", () => {
  const grade = ler("components/laudos/PadraoConsulta.tsx");
  assert.match(grade, /Pontos do certificado/);
  assert.match(grade, /Rastreabilidade/);
  assert.match(grade, /Emissor/);
  const ficha = ler("app/(app)/instrumentos/[id]/page.tsx");
  assert.match(ficha, /name="rastreabilidade"/);
  assert.match(ficha, /name="emissorFornecedorId"/);
  const lista = ler("app/(app)/instrumentos/page.tsx");
  assert.match(lista, /kind: "padrao"/);
  assert.match(lista, /useListF2\("\/instrumentos"/);
  const item = ler("components/procedimentos/ItemPainel.tsx");
  assert.match(item, /NÃO CONFORME/);
  assert.match(item, /Componentes de incerteza/);
  assert.doesNotMatch(item, /INCONCLUSIVO/);
});
