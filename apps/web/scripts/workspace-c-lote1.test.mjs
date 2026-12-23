import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));

function ler(rel) {
  return readFileSync(new URL(rel, `file://${src}`), "utf8");
}

test("lote 1 registra as telas mais usadas no KeepAlive", () => {
  const reg = ler("components/ws/screen-registry.tsx");
  for (const rota of [
    "/dashboard",
    "/pessoas",
    "/config",
    "/gestao/relatorios",
    "/cadastros?tab=setores",
    "/cadastros?tab=fabricantes",
    "/cadastros?tab=modelos",
    "/cadastros?tab=planos",
    "/cadastros?tab=localizacoes",
    "/cadastros?tab=fornecedores",
    "/os/area",
    "/os/auditoria",
    "/os/dominios",
    "/os/filas",
    "/os/nao-atribuidas",
    "/os/quadro-processos",
    "/os/triagem-solicitacoes",
    "/equipamentos/relatorios",
    "/equipamentos/custo-substituicao",
    "/equipamentos/transporte",
    "/equipamentos/obsolescencia",
    "/equipamentos/sem-instalacao",
    "/equipamentos/ficha-vida",
    "/equipamentos/novos-modelos",
    "/equipamentos/padroes-preferenciais",
  ]) {
    assert.match(reg, new RegExp(rota.replace(/[?]/g, "\\?")));
  }
});

test("cadastros usa a toolbar do workspace e não inventa select-name", () => {
  const tela = ler("components/screens/CadastrosScreen.tsx");
  for (const rotulo of ["Novo", "Alterar", "Consultar", "Log", "Propriedades", "Limpar"]) {
    assert.match(tela, new RegExp(rotulo));
  }
  assert.match(tela, /onRetry=/);
  assert.match(ler("components/equipamentos/eq-win-ui.tsx"), /Tentar de novo/);
  assert.doesNotMatch(tela, /select-name/);
  assert.match(tela, /aria-label="No campo"/);
  assert.match(tela, /aria-label="Fabricante"/);
  assert.match(tela, /aria-label="Criticidade"/);
  assert.match(tela, /aria-label="Setor"/);
});

test("pessoas, usuários, dashboard e relatórios entram no shell", () => {
  assert.match(ler("app/(app)/pessoas/page.tsx"), /TelaWs/);
  assert.match(ler("app/(app)/pessoas/page.tsx"), /Limpar/);
  assert.match(ler("app/(app)/config/page.tsx"), /TelaWs/);
  assert.match(ler("app/(app)/config/page.tsx"), /aria-label="Procurar usuário"/);
  assert.match(ler("app/(app)/dashboard/page.tsx"), /TelaWs/);
  assert.match(ler("app/(app)/dashboard/page.tsx"), /ErroCarga/);
  assert.match(ler("components/ws/tela.tsx"), /Tentar de novo/);
  assert.match(ler("app/(app)/gestao/relatorios/page.tsx"), /aria-label="Template"/);
  assert.match(ler("app/(app)/gestao/relatorios/page.tsx"), /aria-label="Frequência"/);
  assert.doesNotMatch(ler("app/(app)/gestao/relatorios/page.tsx"), /select-name/);
});
