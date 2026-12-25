import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("N13: /os — cabeçalho único com Novo; sem Novo/Atualizar na barra acima do título", () => {
  const os = fs.readFileSync(path.join(root, "src/components/screens/OsListaScreen.tsx"), "utf8");
  assert.match(os, /PageHeader/);
  assert.match(os, /onRefresh=\{\(\) => void load\(\)\}/);
  assert.match(os, /primary=\{[\s\S]*Novo/);
  // toolbar de registro não contém Novo nem Atualizar
  const toolbar = os.match(/bb-toolbar[\s\S]*?<\/div>/);
  assert.ok(toolbar);
  assert.doesNotMatch(toolbar![0], />\s*Novo\s*</);
  assert.doesNotMatch(toolbar![0], />\s*Atualizar\s*</);
  assert.match(toolbar![0], /Alterar/);
});

test("N13: /laudos/analise — Atualizar no BbPageHeader, não acima do título", () => {
  const fila = fs.readFileSync(path.join(root, "src/components/screens/FilaAnaliseScreen.tsx"), "utf8");
  assert.match(fila, /PageHeader/);
  assert.match(fila, /onRefresh=/);
  assert.doesNotMatch(fila, /bb-screen-title/);
  assert.doesNotMatch(fila, /bb-tbtn[\s\S]*>\s*Atualizar\s*</);
});
