import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../src/app/(app)/", import.meta.url));

function ler(rel) {
  return readFileSync(new URL(rel, `file://${raiz}`), "utf8");
}

test("telas novas de planos existem com os títulos da entrega", () => {
  const lista = readFileSync(fileURLToPath(new URL("../src/components/screens/PlanosManutencaoScreen.tsx", import.meta.url)), "utf8");
  assert.match(lista, /Planos de Manutenção/);
  assert.match(lista, /Novo plano/);
  assert.match(lista, /Cobertura/);
  assert.match(lista, /Sem responsável/);

  const form = readFileSync(fileURLToPath(new URL("../src/components/planos/PlanoForm.tsx", import.meta.url)), "utf8");
  for (const aba of ["Geral", "Periodicidade", "Recursos humanos", "Materiais", "Cobertura", "Log"]) {
    assert.match(form, new RegExp(aba));
  }
  assert.match(form, /Salvar e fechar/);
  assert.match(form, /destinoAposSalvarPlano/);
  assert.match(form, /onDone/);
  assert.match(form, /closeTab/);
  assert.match(form, /Disponível em versão futura|disponível em versão futura/i);

  const floating = readFileSync(
    fileURLToPath(new URL("../src/components/shell/FloatingWindow.tsx", import.meta.url)),
    "utf8",
  );
  assert.match(floating, /PlanoForm[\s\S]*onDone=\{onClose\}/);
  assert.match(form, /Cadastro de feriados/);
  assert.match(form, /A primeira é a próxima data gravada do item/);
  assert.match(form, /Indisponível: a próxima data só avança com laudo aprovado/);

  const plan = ler("gestao/planos-manutencao/planejamento/page.tsx");
  assert.match(plan, /Planejamento/);
  assert.match(plan, /Cronograma/);

  const prev = ler("gestao/planos-manutencao/previsto-realizado/page.tsx");
  assert.match(prev, /Previsto × realizado/);
  assert.match(prev, /Fechada – aguardando laudo/);

  const previstas = ler("gestao/planos-manutencao/previstas/page.tsx");
  assert.match(previstas, /Antecipar OS selecionadas/);
  assert.match(previstas, /Gerar OS do dia/);

  const feriados = ler("config/feriados/page.tsx");
  assert.match(feriados, /Repete anualmente/);
  assert.match(feriados, /Não há carga inicial/);
});
