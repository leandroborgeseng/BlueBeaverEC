import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tabBar = fs.readFileSync(path.join(root, "src/components/ws/TabBar.tsx"), "utf8");
const css = fs.readFileSync(path.join(root, "src/styles/workspace.css"), "utf8");

test("N21: role=tab e botão fechar são irmãos (sem nested-interactive)", () => {
  assert.match(tabBar, /bb-tab-item/);
  assert.match(tabBar, /role="tab"/);
  assert.match(tabBar, /className="bb-tab-x"/);
  assert.match(tabBar, /N21: role="tab" e botão fechar são irmãos/);
  // Fechar não pode estar DENTRO do botão role=tab: o markup fecha </button> antes do bb-tab-x
  const tabBtnBlock = tabBar.match(/role="tab"[\s\S]*?<\/button>/);
  assert.ok(tabBtnBlock);
  assert.doesNotMatch(tabBtnBlock![0], /bb-tab-x/);
  assert.match(tabBar, /<\/button>\s*<button[\s\S]*className="bb-tab-x"/);
});

test("N21: teclado ArrowLeft/Right/Home/End/Delete na tablist", () => {
  assert.match(tabBar, /ArrowRight/);
  assert.match(tabBar, /ArrowLeft/);
  assert.match(tabBar, /Home/);
  assert.match(tabBar, /End/);
  assert.match(tabBar, /Delete/);
  assert.match(tabBar, /focarAba/);
});

test("N21: fechar aba ativa navega via activate/router.push para a vizinha", () => {
  assert.match(tabBar, /fecharAbaComNavegacao/);
  assert.match(tabBar, /eraAtiva/);
  assert.match(tabBar, /activate\(vizinho\.id,\s*vizinho\.href\)/);
  assert.match(tabBar, /function activate\(id: string, href: string\)/);
  assert.match(tabBar, /router\.push\(href\)/);
  assert.match(tabBar, /Delete[\s\S]*fecharAbaComNavegacao/);
  assert.match(tabBar, /bb-tab-x[\s\S]*fecharAbaComNavegacao\(tab\.id\)/);
});

test("N21: CSS do item de aba", () => {
  assert.match(css, /\.bb-tab-item\s*\{/);
  assert.match(css, /\.bb-tab-item\.is-on/);
});
