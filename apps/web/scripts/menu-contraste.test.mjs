// Contraste do menu lateral com os tokens Aion (WCAG AA).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tokens = readFileSync(fileURLToPath(new URL("../src/styles/workspace-tokens.css", import.meta.url)), "utf8");
const globals = readFileSync(fileURLToPath(new URL("../src/app/globals.css", import.meta.url)), "utf8");
const rail = readFileSync(fileURLToPath(new URL("../src/components/shell/SideRail.tsx", import.meta.url)), "utf8");
const css = readFileSync(fileURLToPath(new URL("../src/styles/workspace.css", import.meta.url)), "utf8");

function hex(nome) {
  const re = new RegExp(`--${nome}\\s*:\\s*(#[0-9a-fA-F]{6})`);
  const m = tokens.match(re) || globals.match(re);
  assert.ok(m, `token --${nome}`);
  return m[1].toLowerCase();
}

function lin(c) {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
}

function lum(h) {
  const n = h.replace("#", "");
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a, b) {
  const L1 = lum(a);
  const L2 = lum(b);
  const hi = Math.max(L1, L2);
  const lo = Math.min(L1, L2);
  return (hi + 0.05) / (lo + 0.05);
}

test("tokens Aion do menu têm os mesmos valores do AionScope", () => {
  assert.equal(hex("aion-azul"), "#2c66ab");
  assert.equal(hex("aion-azul-escuro"), "#1d4a80");
  assert.equal(hex("aion-azul-claro"), "#dce8f7");
  assert.equal(hex("aion-verde"), "#97c752");
  assert.equal(hex("aion-verde-texto"), "#3e7a1e");
  assert.match(tokens, /--faixa-topo:\s*linear-gradient\(90deg,\s*#97c752,\s*#2c66ab\)/i);
});

test("contraste AA do menu: texto ≥ 4.5:1, ícones e indicador ≥ 3:1", () => {
  const texto = "#ffffff";
  const fundo = hex("aion-azul-escuro");
  const ativo = hex("aion-azul");
  const hover = hex("aion-rail-hover");
  const verde = hex("aion-verde");

  const paresTexto = [
    ["texto no fundo", texto, fundo],
    ["texto no item ativo", texto, ativo],
    ["texto no hover", texto, hover],
  ];
  for (const [nome, a, b] of paresTexto) {
    const c = contrast(a, b);
    assert.ok(c >= 4.5, `${nome} ${a} sobre ${b} = ${c.toFixed(2)}`);
  }
  // Ícones usam a mesma cor do texto (currentColor branco).
  for (const [nome, a, b] of paresTexto) {
    assert.ok(contrast(a, b) >= 3, `ícone ${nome}`);
  }
  // O verde encosta no azul-escuro (faixa de respiro), não direto no azul ativo.
  const indicador = contrast(verde, fundo);
  assert.ok(indicador >= 3, `indicador verde sobre azul-escuro = ${indicador.toFixed(2)}`);
  assert.match(css, /inset 4px 0 0 var\(--aion-verde\)/);
  assert.match(css, /inset 7px 0 0 var\(--aion-azul-escuro\)/);
});

test("o menu lateral usa os tokens Aion e não o azul antigo", () => {
  assert.match(rail, /bb-rail/);
  assert.match(css, /var\(--aion-azul-escuro\)/);
  assert.match(css, /var\(--aion-azul\)/);
  assert.match(css, /var\(--aion-verde\)/);
  assert.match(css, /var\(--faixa-topo\)/);
  assert.doesNotMatch(rail, /rgb\(\s*0\s*,\s*102\s*,\s*178\s*\)/);
  assert.doesNotMatch(rail, /#0066b2/i);
});
