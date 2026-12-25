import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(root, "src/styles/workspace.css"), "utf8");
const osUi = fs.readFileSync(path.join(root, "src/components/os/os-win-ui.tsx"), "utf8");

test("N08: diálogo de equipamento limita altura à área útil e mantém tamanho estável", () => {
  assert.match(css, /\.bb-eq-window[\s\S]*max-height:\s*calc\(100vh/);
  assert.match(css, /\.bb-eq-window[\s\S]*height:\s*min\(720px/);
  assert.match(osUi, /dialogWs[\s\S]*height:\s*"min\(720px/);
  assert.match(osUi, /max\(12px, calc\(var\(--bb-winbar-h/);
});

test("N38: Consultar remove fundo amarelo e aparência de caixa editável", () => {
  assert.match(css, /\.bb-consultar[\s\S]*background:\s*transparent\s*!important/);
  assert.match(css, /\.bb-mode-consultar[\s\S]*border:\s*none\s*!important/);
  assert.match(css, /\.bb-alterar[\s\S]*\[aria-required="true"\][\s\S]*--bb-required/);
  // Amarelo obrigatório não se aplica em consultar
  assert.doesNotMatch(
    css.replace(/\.bb-alterar[\s\S]*?\{[\s\S]*?\}/g, ""),
    /\.bb-consultar[^{]*\{[^}]*--bb-required/,
  );
});

afterEach(() => {});
