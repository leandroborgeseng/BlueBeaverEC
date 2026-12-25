import assert from "node:assert/strict";
import { test } from "node:test";
import {
  descreverPrevistoRealizado,
  formatarDias,
  formatarDuracaoHoras,
  formatarMesCurto,
  formatarMoeda,
  formatarNumero,
  formatarPercentual,
  formatarPrevistoRealizado,
  formatarVigenciaContrato,
  pluralizar,
} from "./formatadores-ptbr";

test("N25 formatarMoeda pt-BR", () => {
  assert.equal(formatarMoeda(47.5), "R$\u00a047,50");
  assert.equal(formatarMoeda(null), "—");
});

test("N25 formatarPercentual com vírgula", () => {
  assert.equal(formatarPercentual(80.4), "80,4%");
  assert.equal(formatarPercentual(1, { casas: 0 }), "1%");
});

test("N25 formatarNumero sem zero à esquerda", () => {
  assert.equal(formatarNumero(9), "9");
  assert.equal(formatarNumero(1000), "1.000");
});

test("N25 pluralizar", () => {
  assert.equal(pluralizar(1, "ordem", "ordens"), "1 ordem");
  assert.equal(pluralizar(2, "ordem", "ordens"), "2 ordens");
  assert.equal(pluralizar(1, "registro"), "1 registro");
  assert.equal(pluralizar(9, "registro"), "9 registros");
});

test("N25 formatarDuracaoHoras legível", () => {
  assert.equal(formatarDuracaoHoras(840), "840 h");
  assert.equal(formatarDuracaoHoras(722.7), "722 h 42 min");
  assert.equal(formatarDuracaoHoras(0.5), "30 min");
});

test("N25 formatarDias", () => {
  assert.equal(formatarDias(1), "1 dia");
  assert.equal(formatarDias(30), "30 dias");
  assert.equal(formatarDias(30, { sufixo: "de atraso" }), "30 dias de atraso");
});

test("N36 formatarVigenciaContrato", () => {
  assert.equal(formatarVigenciaContrato(-10), "Vencido há 10 dias");
  assert.equal(formatarVigenciaContrato(-1), "Vencido há 1 dia");
  assert.equal(formatarVigenciaContrato(5), "Vence em 5 dias");
  assert.equal(formatarVigenciaContrato(1), "Vence em 1 dia");
  assert.equal(formatarVigenciaContrato(0), "Vence hoje");
});

test("N19 formatarMesCurto e previsto/realizado", () => {
  assert.equal(formatarMesCurto("2026-12"), "dez/26");
  assert.equal(formatarMesCurto("2026-01"), "jan/26");
  assert.equal(formatarPrevistoRealizado(3, 0, true), "0/3");
  assert.equal(formatarPrevistoRealizado(0, 0, false), "–");
  assert.match(descreverPrevistoRealizado(3, 0, true, 0), /Previsto 3/);
  assert.match(descreverPrevistoRealizado(0, 0, false, null), /Sem previsão/);
});
