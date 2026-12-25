import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createState,
  isNewRecord,
  modeBadgeLabel,
  openWindow,
  resetIds,
  windowAriaLabel,
  matchShortcut,
} from "../src/store/workspace-logic.mjs";

function fresh() {
  resetIds();
  return createState();
}

test("N07: laudo sem id abre em ALTERAR com etiqueta NOVO (não CONSULTAR)", () => {
  const s = fresh();
  const opened = openWindow(s, {
    kind: "laudo",
    title: "Novo Laudo · PREVENTIVA",
    payload: { tipo: "PREVENTIVA" },
  });
  assert.equal(opened.window.mode, "alterar");
  assert.equal(modeBadgeLabel(opened.window), "NOVO");
  assert.equal(isNewRecord(opened.window), true);
  assert.notEqual(modeBadgeLabel(opened.window), "CONSULTAR");
});

test("N07: laudo com id abre em CONSULTAR", () => {
  const opened = openWindow(fresh(), {
    kind: "laudo",
    title: "Laudo ZZTESTE",
    payload: { id: "laudo-zz-1", tipo: "PREVENTIVA" },
  });
  assert.equal(opened.window.mode, "consultar");
  assert.equal(modeBadgeLabel(opened.window), "CONSULTAR");
});

test("N16: aria-label anuncia nome e modo", () => {
  const opened = openWindow(fresh(), {
    kind: "equipamento",
    title: "Equipamento EQ-0001",
    payload: { tag: "EQ-0001" },
  });
  assert.match(windowAriaLabel(opened.window), /Equipamento EQ-0001 — Consultar/);
  const novo = openWindow(fresh(), {
    kind: "laudo",
    title: "Novo Laudo",
    payload: { tipo: "PREVENTIVA" },
    mode: "alterar",
  });
  assert.match(windowAriaLabel(novo.window), /Novo Laudo — Novo/);
});

test("N16: Ctrl+Tab cicla janelas; Ctrl+/ abre atalhos", () => {
  assert.equal(matchShortcut({ key: "Tab", ctrl: true }), "proxima");
  assert.equal(matchShortcut({ key: "Tab", ctrl: true, shift: true }), "anterior");
  assert.equal(matchShortcut({ key: "/", ctrl: true }), "atalhos");
});
