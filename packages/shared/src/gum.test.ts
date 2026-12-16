/**
 * Exemplos numéricos A–D da seção 6.10 do SPEC de laudos.
 * Tolerâncias explícitas: incertezas do exemplo A em 1e-3; k tabelado exato.
 * Dados sintéticos (termômetro e analisador fictícios). Nenhum registro do Effort.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  AVISO_LEITURA_UNICA,
  calcularMedicaoGum,
  decidirConformidade,
  divisorDistribuicao,
  kDeVeff,
  kTabelaGum,
  limitesEfetivos,
} from "./gum";

const TOL_A = 1e-3;

function perto(obtido: number | null, esperado: number, tol: number, nome: string) {
  assert.ok(obtido != null && Number.isFinite(obtido), `${nome}: obtido ${obtido}`);
  assert.ok(Math.abs(obtido - esperado) <= tol, `${nome}: obtido ${obtido} vs esperado ${esperado} (tol ${tol})`);
}

const pontosBanho = [
  { id: "p35", unidade: "°C", grandeza: "temperatura", valorNominal: 35, incertezaExpandida: 0.12, fatorK: 2 },
  { id: "p40", unidade: "°C", grandeza: "temperatura", valorNominal: 40, incertezaExpandida: 0.2, fatorK: 2 },
];

describe("GUM — tabela de k (D11) e divisores", () => {
  it("tabela 95,45 % e k = 2,00 a partir de ν_eff 100", () => {
    const tabela: Array<[number, number]> = [
      [1, 13.97], [2, 4.53], [3, 3.31], [4, 2.87], [5, 2.65], [6, 2.52], [7, 2.43],
      [8, 2.37], [9, 2.32], [10, 2.28], [12, 2.23], [20, 2.13], [50, 2.05], [100, 2.03],
    ];
    for (const [nu, k] of tabela) assert.equal(kTabelaGum(nu), k, `ν ${nu}`);
    assert.equal(kDeVeff(126), 2);
    assert.equal(kDeVeff(100), 2);
    assert.equal(kDeVeff(null), 2);
    assert.equal(kDeVeff(12.1), 2.23);
    assert.equal(kDeVeff(9.36), 2.32);
  });
  it("divisor: informado prevalece; senão √3, √6, √2 ou 1", () => {
    assert.equal(divisorDistribuicao("RETANGULAR"), Math.sqrt(3));
    assert.equal(divisorDistribuicao("TRIANGULAR"), Math.sqrt(6));
    assert.equal(divisorDistribuicao("U"), Math.sqrt(2));
    assert.equal(divisorDistribuicao("NORMAL"), 1);
    assert.equal(divisorDistribuicao("RETANGULAR", 4), 4);
  });
});

describe("GUM — exemplo A (termômetro fictício, 37,0 °C, ±1,5 % , Considerando U)", () => {
  const r = calcularMedicaoGum({
    leituras: [36.95, 36.9, 37],
    valorNominal: 37,
    resolucao: 0.01,
    unidade: "°C",
    grandeza: "temperatura",
    pontosCertificado: pontosBanho,
    limite: { tipo: "NOM_PCT", a: 1.5 },
    base: "NOMINAL",
    regra: "CONSIDERANDO_U",
  });

  it("média, s, u_A, U_p, u_c, k, U_k, erro e CONFORME (tol 1e-3 nas incertezas)", () => {
    perto(r.media, 36.95, 1e-9, "média");
    perto(r.desvioPadrao, 0.05, 1e-9, "s");
    perto(r.uA, 0.02887, TOL_A, "u_A");
    assert.equal(r.nuA, 2);
    perto(r.Up, 0.152, TOL_A, "U_p");
    assert.equal(r.interpolado, true);
    perto(r.uPadrao, 0.076, TOL_A, "u_p");
    perto(r.uResolucao, 0.00289, TOL_A, "u_res");
    perto(r.uc, 0.08135, TOL_A, "u_c");
    assert.ok((r.veff ?? 0) >= 100, `ν_eff obtido ${r.veff}`);
    assert.equal(r.fatorK, 2);
    perto(r.uk, 0.163, TOL_A, "U_k");
    perto(r.erro, -0.05, 1e-9, "erro");
    perto(r.erroRelativoPct, -0.135, TOL_A, "erro relativo");
    perto(r.limiteMin, 36.445, TOL_A, "mín");
    perto(r.limiteMax, 37.555, TOL_A, "máx");
    assert.equal(r.conformidade, "CONFORME");
    assert.equal(r.zonaIncerteza, false);
  });
});

describe("GUM — exemplo B (corrente de fuga fictícia, ≤ 500 µA)", () => {
  const r = calcularMedicaoGum({
    leituras: [120, 125, 118],
    valorNominal: null,
    resolucao: 1,
    unidade: "µA",
    pontosCertificado: [{ id: "fuga", unidade: "µA", incertezaExpandida: 5, fatorK: 2 }],
    limite: { tipo: "MAX_LE", b: 500 },
    regra: "CONSIDERANDO_U",
  });
  it("ν_eff 12, k 2,23, U_k 7,28 µA, CONFORME", () => {
    perto(r.media, 121, 1e-9, "média");
    perto(r.desvioPadrao, 3.6056, 1e-3, "s");
    perto(r.uA, 2.0817, 1e-3, "u_A");
    perto(r.uc, 3.266, 1e-3, "u_c");
    perto(r.veff, 12.1, 0.15, "ν_eff");
    assert.equal(kDeVeff(r.veff), 2.23);
    assert.equal(r.fatorK, 2.23);
    perto(r.uk, 7.28, 0.02, "U_k");
    assert.equal(r.erro, null);
    assert.equal(r.conformidade, "CONFORME");
    assert.ok((r.mediaCorrigida ?? 0) + r.uk <= 500);
  });
});

describe("GUM — exemplo C (mesmo ponto; zona de incerteza = NÃO CONFORME, D7)", () => {
  const base = {
    valorNominal: null as number | null,
    resolucao: 1,
    unidade: "µA",
    pontosCertificado: [{ id: "fuga", unidade: "µA", incertezaExpandida: 5, fatorK: 2 }],
    limite: { tipo: "MAX_LE" as const, b: 500 },
  };
  it("leituras 485; 490; 482 → U_k ≈ 7,962 e CONFORME", () => {
    const r = calcularMedicaoGum({ ...base, leituras: [485, 490, 482], regra: "CONSIDERANDO_U" });
    perto(r.media, 485.667, 1e-3, "média");
    perto(r.desvioPadrao, 4.0415, 1e-3, "s");
    perto(r.uA, 2.3333, 1e-3, "u_A");
    perto(r.uc, 3.4319, 1e-3, "u_c");
    perto(r.veff, 9.36, 0.05, "ν_eff");
    assert.equal(r.fatorK, 2.32);
    perto(r.uk, 7.962, 0.01, "U_k");
    assert.equal(r.conformidade, "CONFORME");
    assert.equal(r.zonaIncerteza, false);
    assert.ok((r.mediaCorrigida ?? 0) + r.uk <= 500);
  });
  it("leituras 494; 496; 493 → U_k ≈ 5,333 e CONFORME", () => {
    const r = calcularMedicaoGum({ ...base, leituras: [494, 496, 493], regra: "CONSIDERANDO_U" });
    perto(r.media, 494.333, 1e-3, "média");
    perto(r.uk, 5.333, 0.01, "U_k");
    assert.equal(r.conformidade, "CONFORME");
    assert.equal(r.zonaIncerteza, false);
    assert.ok((r.mediaCorrigida ?? 0) + r.uk <= 500);
  });
  it("leituras 496; 499; 493 → NÃO CONFORME (zona) em Considerando U e CONFORME em Direta", () => {
    const zona = calcularMedicaoGum({ ...base, leituras: [496, 499, 493], regra: "CONSIDERANDO_U" });
    const direta = calcularMedicaoGum({ ...base, leituras: [496, 499, 493], regra: "DIRETA" });
    assert.equal(zona.conformidade, "NAO_CONFORME");
    assert.equal(zona.zonaIncerteza, true);
    assert.ok((zona.mediaCorrigida ?? 0) <= 500);
    assert.ok((zona.mediaCorrigida ?? 0) + zona.uk > 500);
    assert.equal(direta.conformidade, "CONFORME");
    assert.equal(direta.zonaIncerteza, false);
  });
});

describe("GUM — exemplo D (VN com mínimo 0, pelo motor)", () => {
  it("[0,50; 0,70] dentro de 0 a 100 → CONFORME", () => {
    const r = calcularMedicaoGum({
      leituras: [0.6],
      valorNominal: 0.6,
      unidade: "µA",
      pontosCertificado: [{ id: "zz-d", unidade: "µA", valorNominal: 0.6, incertezaExpandida: 0.1, fatorK: 2 }],
      limite: { tipo: "INTERVALO", a: 0, b: 100 },
      regra: "CONSIDERANDO_U",
    });
    perto(r.mediaCorrigida, 0.6, 1e-9, "média");
    perto(r.uk, 0.1, 1e-9, "U_k");
    perto((r.mediaCorrigida ?? 0) - r.uk, 0.5, 1e-9, "banda inferior");
    perto((r.mediaCorrigida ?? 0) + r.uk, 0.7, 1e-9, "banda superior");
    assert.equal(r.limiteMin, 0);
    assert.equal(r.limiteMax, 100);
    assert.equal(r.conformidade, "CONFORME");
    assert.equal(r.zonaIncerteza, false);
  });
});

describe("GUM — bordas da seção 6", () => {
  it("n = 1: s ausente, u_A = 0, k = 2,00 e aviso de leitura única", () => {
    const r = calcularMedicaoGum({
      leituras: [10],
      valorNominal: 10,
      resolucao: 0.1,
      pontosCertificado: [{ unidade: "V", valorNominal: 10, incertezaExpandida: 0.02, fatorK: 2 }],
      unidade: "V",
      limite: { tipo: "NOM_ABS", a: 1 },
      regra: "CONSIDERANDO_U",
    });
    assert.equal(r.desvioPadrao, null);
    assert.equal(r.uA, 0);
    assert.equal(r.fatorK, 2);
    assert.ok(r.avisos.includes(AVISO_LEITURA_UNICA));
  });
  it("VN = 0: erro relativo ausente (exibido como —)", () => {
    const r = calcularMedicaoGum({
      leituras: [0.1, 0.0, -0.1],
      valorNominal: 0,
      resolucao: 0.01,
      limite: { tipo: "NOM_ABS", a: 1 },
      regra: "DIRETA",
    });
    assert.equal(r.erroRelativoPct, null);
    perto(r.erro, r.media, 1e-12, "erro = média − 0");
  });
  it("± p % do VVC e ± a pontos", () => {
    const pct = limitesEfetivos({ tipo: "NOM_PCT", a: 1.5 }, 37, "NOMINAL", null);
    perto(pct.min, 37 * (1 - 1.5 / 100), 1e-12, "mín %");
    perto(pct.max, 37 * (1 + 1.5 / 100), 1e-12, "máx %");
    const abs = limitesEfetivos({ tipo: "NOM_ABS", a: 0.2 }, 40, "VVC", 40);
    perto(abs.min, 39.8, 1e-12, "mín pontos");
    perto(abs.max, 40.2, 1e-12, "máx pontos");
  });
  it("limite estrito < b e ponto sem limite não reprova", () => {
    const estrito = limitesEfetivos({ tipo: "MAX_LT", b: 10 }, 9, "NOMINAL", null);
    assert.equal(decidirConformidade(10, 0, estrito, "DIRETA").conformidade, "NAO_CONFORME");
    assert.equal(decidirConformidade(9.9, 0, estrito, "DIRETA").conformidade, "CONFORME");
    const sem = limitesEfetivos({ tipo: "SEM_LIMITE" }, 5, "NOMINAL", null);
    assert.equal(decidirConformidade(999, 1, sem, "CONSIDERANDO_U").conformidade, "NAO_AVALIADO");
  });
  it("k ausente no ponto do certificado fica marcado; sem ponto na unidade também", () => {
    const semK = calcularMedicaoGum({
      leituras: [1, 1, 1],
      valorNominal: 1,
      unidade: "V",
      pontosCertificado: [{ unidade: "V", valorNominal: 1, incertezaExpandida: 0.1, fatorK: null }],
      regra: "CONSIDERANDO_U",
    });
    assert.equal(semK.kPadraoAusente, true);
    assert.equal(semK.uPadrao, null);
    const semU = calcularMedicaoGum({
      leituras: [1, 1],
      valorNominal: 1,
      unidade: "kPa",
      pontosCertificado: [{ unidade: "V", valorNominal: 1, incertezaExpandida: 0.1, fatorK: 2 }],
    });
    assert.equal(semU.semPontoUnidade, true);
  });
  it("correção desligada por padrão (D5); ligada soma C", () => {
    const off = calcularMedicaoGum({
      leituras: [10, 10],
      valorNominal: 10,
      aplicarCorrecao: false,
      correcao: 0.5,
      limite: { tipo: "NOM_ABS", a: 0.1 },
      regra: "DIRETA",
    });
    assert.equal(off.correcao, 0);
    assert.equal(off.mediaCorrigida, 10);
    const on = calcularMedicaoGum({
      leituras: [10, 10],
      valorNominal: 10,
      aplicarCorrecao: true,
      correcao: 0.5,
      limite: { tipo: "NOM_ABS", a: 0.1 },
      regra: "DIRETA",
    });
    assert.equal(on.correcao, 0.5);
    assert.equal(on.mediaCorrigida, 10.5);
    assert.equal(on.conformidade, "NAO_CONFORME");
  });
});
