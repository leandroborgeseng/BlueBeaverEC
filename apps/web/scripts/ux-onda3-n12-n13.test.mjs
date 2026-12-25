import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokens = fs.readFileSync(path.join(root, "src/styles/workspace-tokens.css"), "utf8");
const css = fs.readFileSync(path.join(root, "src/styles/workspace.css"), "utf8");
const header = fs.readFileSync(path.join(root, "src/components/ws/BbPageHeader.tsx"), "utf8");

test("N12: tokens de margem de página e janela", () => {
  assert.match(tokens, /--bb-page-pad:\s*16px/);
  assert.match(tokens, /--bb-page-pad-wide:\s*24px/);
  assert.match(tokens, /--bb-win-pad:\s*16px/);
  assert.match(tokens, /--bb-section-gap:\s*16px/);
  assert.match(tokens, /--bb-field-gap:\s*12px/);
  assert.match(tokens, /--bb-label-gap:\s*4px/);
});

test("N12: .bb-pane e .bb-win-body usam tokens", () => {
  assert.match(css, /\.bb-pane\s*\{[^}]*padding:\s*var\(--bb-page-pad\)/s);
  assert.match(css, /@media\s*\(min-width:\s*1367px\)\s*\{[^}]*\.bb-pane[^}]*--bb-page-pad-wide/s);
  assert.match(css, /\.bb-win-body\s*\{[^}]*padding:\s*var\(--bb-win-pad\)/s);
});

test("N13: BbPageHeader com título h1 e ações à direita", () => {
  assert.match(header, /bb-page-header/);
  assert.match(header, /<h1[^>]*className="bb-page-title"/);
  assert.match(header, /bb-page-header-actions/);
  assert.match(header, /aria-label="Atualizar"/);
  assert.match(css, /\.bb-page-header\s*\{/);
});
