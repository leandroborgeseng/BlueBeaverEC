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
    assert.match(src, /BbDialog/, `${rel} deve usar BbDialog`);
  }

  const auditorias = fs.readFileSync(path.join(rootDir, TELAS_N20[0]), "utf8");
  assert.match(auditorias, /Nova auditoria|Abrir NC|Novo/);
  // formulário inline de criação não deve ficar sempre montado no Panel sem gate
  assert.doesNotMatch(
    auditorias,
    /Panel title="Auditorias">\s*<form/,
  );

  const estoque = fs.readFileSync(path.join(rootDir, "src/app/(app)/estoque/page.tsx"), "utf8");
  assert.match(estoque, /BbDialog|showNovo|novoItem|criarOpen|dlg/);
});
