import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TELAS_N20 = [
  "src/app/(app)/auditorias/page.tsx",
  "src/app/(app)/qualidade/ocorrencias/page.tsx",
  "src/app/(app)/qualidade/alertas/page.tsx",
  "src/app/(app)/qualidade/documentos/page.tsx",
  "src/app/(app)/contratos/page.tsx",
  "src/app/(app)/fornecedores/page.tsx",
  "src/app/(app)/estoque/page.tsx",
  "src/app/(app)/config/feriados/page.tsx",
  "src/app/(app)/equipamentos/[tag]/page.tsx",
  "src/app/(app)/instrumentos/[id]/page.tsx",
] as const;

test("N20: criação via BbDialog / Novo — formulários não ficam sempre abertos nas 10 telas", () => {
  for (const rel of TELAS_N20) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    // BbDialog ou painel/form gated por estado (Novo)
    const gated =
      /BbDialog/.test(src) ||
      /criarAberto|dlgMov|setDlg|showCreate|novaAud|modo \?|modo === null|setModo\(null\)/.test(src);
    assert.ok(gated, `${rel} deve abrir criação sob demanda`);
  }

  const auditorias = fs.readFileSync(path.join(rootDir, TELAS_N20[0]), "utf8");
  assert.match(auditorias, /BbDialog/);
  assert.match(auditorias, /Nova auditoria|Abrir NC|Novo/);
  assert.doesNotMatch(auditorias, /Panel title="Auditorias">\s*<form/);

  const feriados = fs.readFileSync(path.join(rootDir, "src/app/(app)/config/feriados/page.tsx"), "utf8");
  assert.match(feriados, /BbDialog/);
  assert.doesNotMatch(feriados, /administra && \(\s*<form/);

  const eq = fs.readFileSync(path.join(rootDir, "src/app/(app)/equipamentos/[tag]/page.tsx"), "utf8");
  assert.match(eq, /BbDialog/);
  assert.doesNotMatch(eq, /<strong>Nova movimentação<\/strong>/);

  const instr = fs.readFileSync(path.join(rootDir, "src/app/(app)/instrumentos/[id]/page.tsx"), "utf8");
  assert.match(instr, /useState<\{ tipo: "novo".*\} \| null>\(null\)|modo \? \(/);
  assert.match(instr, /primary=\{[\s\S]*Novo/);
});
