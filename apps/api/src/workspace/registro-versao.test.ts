import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { conflitoSeVersao, linhasAuditoria, mensagemConflito } from "./registro-versao";

describe("conflito de versão", () => {
  it("devolve 409 quando a versão enviada é mais antiga", () => {
    const body = conflitoSeVersao(3, 2, {
      nome: "ZZTESTE Auditor",
      em: new Date("2026-12-16T15:42:00"),
    });
    assert.ok(body);
    assert.equal(body.statusCode, 409);
    assert.equal(body.code, "VERSAO");
    assert.equal(body.versaoAtual, 3);
    assert.equal(body.alteradoPor, "ZZTESTE Auditor");
    assert.match(body.message, /ZZTESTE Auditor/);
    assert.match(body.message, /15:42/);
  });

  it("aceita a mesma versão e ignora cliente antigo sem versão", () => {
    assert.equal(conflitoSeVersao(2, 2, { nome: "ZZTESTE" }), null);
    assert.equal(conflitoSeVersao(2, undefined, { nome: "ZZTESTE" }), null);
    assert.equal(conflitoSeVersao(2, null, { nome: "ZZTESTE" }), null);
  });

  it("forçar grava por cima não gera 409", () => {
    assert.equal(conflitoSeVersao(4, 1, { nome: "ZZTESTE", forcar: true }), null);
  });
});

describe("valor anterior na auditoria", () => {
  it("guarda o valor anterior e o novo", () => {
    const linhas = linhasAuditoria(
      { descricao: "ZZTESTE antigo", oficina: "Elétrica" },
      { descricao: "ZZTESTE novo", oficina: "Elétrica" },
      ["descricao", "oficina"],
    );
    assert.equal(linhas.length, 1);
    assert.equal(linhas[0].campo, "descricao");
    assert.equal(linhas[0].valorAnterior, "ZZTESTE antigo");
    assert.equal(linhas[0].valorNovo, "ZZTESTE novo");
    assert.equal(linhas[0].de, "ZZTESTE antigo");
  });

  it("a mensagem cita quem alterou", () => {
    assert.match(mensagemConflito("ZZTESTE Auditor", "2026-12-16T08:05:00"), /ZZTESTE Auditor às 08:05/);
  });
});
