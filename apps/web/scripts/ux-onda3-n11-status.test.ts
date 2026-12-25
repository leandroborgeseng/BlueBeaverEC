import assert from "node:assert/strict";
import { test } from "node:test";
import { STATUS_DICT, STATUS_ENUM_VALUES, labelStatus, tomStatus } from "@aion/shared";

test("N11: todos os enums conhecidos têm tradução sem underscore", () => {
  const faltando: string[] = [];
  const comUnderscore: string[] = [];
  for (const valor of STATUS_ENUM_VALUES) {
    const entrada = STATUS_DICT[valor];
    if (!entrada) {
      faltando.push(valor);
      continue;
    }
    if (entrada.label.includes("_")) comUnderscore.push(`${valor}=${entrada.label}`);
  }
  assert.deepEqual(faltando, [], `Sem tradução: ${faltando.join(", ")}`);
  assert.deepEqual(comUnderscore, [], `Label com _: ${comUnderscore.join(", ")}`);
});

test("N11: exemplos obrigatórios do dicionário", () => {
  assert.equal(labelStatus("APROVADO_COM_RESSALVAS"), "Aprovado com ressalvas");
  assert.equal(labelStatus("SEM_EVIDENCIA"), "Sem evidência");
  assert.equal(labelStatus("EM_ACAO"), "Em ação");
  assert.equal(labelStatus("PARADA_CRITICA"), "Parada crítica");
  assert.equal(labelStatus("NAO_ATRIBUIDA"), "Não atribuída");
});

test("N11: mesmo valor tem o mesmo tom semântico", () => {
  assert.equal(tomStatus("EM_ACAO"), "andamento");
  assert.equal(tomStatus("SEM_EVIDENCIA"), "atencao");
  assert.equal(tomStatus("PARADA_CRITICA"), "critico");
  assert.equal(tomStatus("CONCLUIDA"), "concluido");
  assert.equal(tomStatus("NAO_ATRIBUIDA"), "neutro");
});
