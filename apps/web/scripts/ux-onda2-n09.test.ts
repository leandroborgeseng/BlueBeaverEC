import assert from "node:assert/strict";
import { test } from "node:test";
import { ERRO_HTTP, mensagemAmigavel } from "../src/lib/erros-http";
import { validarEmail, validarSenha } from "../src/lib/form-validacao";

test("N09: catálogo HTTP em português", () => {
  assert.equal(mensagemAmigavel("anything", 401), ERRO_HTTP[401]);
  assert.equal(mensagemAmigavel("anything", 403), ERRO_HTTP[403]);
  assert.equal(mensagemAmigavel("Internal server error", 500), ERRO_HTTP[500]);
  assert.equal(mensagemAmigavel("email must be an email", 400), ERRO_HTTP[422]);
  assert.equal(mensagemAmigavel("Erro 500", 500), ERRO_HTTP[500]);
  assert.ok(!/\/api\//.test(mensagemAmigavel("GET /api/os failed", 500)));
  assert.ok(!/must be an email/i.test(mensagemAmigavel("email must be an email", 400)));
});

test("N09: mensagens PT do backend passam", () => {
  assert.equal(mensagemAmigavel("E-mail ou senha incorretos.", 401), ERRO_HTTP[401]);
  assert.match(mensagemAmigavel("Campo obrigatório não informado."), /Campo obrigatório/);
});

test("N09: validação de login em português", () => {
  assert.equal(validarEmail(""), "Informe seu e-mail.");
  assert.equal(validarEmail("nao-email"), "Informe um e-mail válido.");
  assert.equal(validarEmail("ana@aion.local"), null);
  assert.equal(validarSenha(""), "Informe sua senha.");
  assert.equal(validarSenha("abcd"), null);
});
