import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../src/", import.meta.url));

function ler(rel) {
  return readFileSync(join(src, rel), "utf8");
}

test("fila de análise no workspace: ações, F2 e padrão de 768px", () => {
  const tela = ler("components/screens/FilaAnaliseScreen.tsx");
  assert.match(tela, /Certificados aguardando análise/);
  assert.match(tela, /Aprovar/);
  assert.match(tela, /Reprovar/);
  assert.match(tela, /Devolver/);
  assert.match(tela, /role="alert"/);
  assert.match(tela, /Quem executou ou finalizou o laudo não pode aprová-lo/);
  assert.match(tela, /useListF2\("\/laudos\/analise"/);
  assert.match(tela, /kind: "laudo"/);
  assert.match(tela, /htmlFor="parecer-analise"/);
  assert.match(tela, /htmlFor="motivo-devolver"/);
  assert.match(tela, /className="bb-field"/);
  assert.match(tela, /className="bb-btn is-primary"/);
  const reg = ler("components/ws/screen-registry.tsx");
  assert.match(reg, /\/laudos\/analise": FilaAnaliseScreen/);
  const meta = ler("components/ws/route-meta.ts");
  assert.match(meta, /\/laudos\/analise/);
  const menu = ler("components/shell/SideRail.tsx");
  assert.match(menu, /href: "\/laudos\/analise"/);
  const corte = ler("lib/session.tsx");
  assert.match(corte, /max-width: 768px/);
});

test("seleção de padrões no laudo, sem cálculo ao vivo nem PDF de selo", () => {
  const painel = ler("components/laudos/PadroesLaudo.tsx");
  assert.match(painel, /Salvar padrões/);
  assert.match(painel, /htmlFor="padrao-laudo"/);
  assert.match(painel, /htmlFor="papel-padrao"/);
  assert.match(painel, /className="bb-field"/);
  assert.match(painel, /sem certificado vigente/);
  assert.match(painel, /bb-ws-save/);
  const editor = ler("components/shell/editors/LaudoEditor.tsx");
  assert.match(editor, /PadroesLaudo/);
  assert.match(editor, /Enviar para análise/);
  assert.match(editor, /fluxoAnalise/);
  assert.doesNotMatch(editor, /seloLaudo|prévia com selo|Certificado da OS/);
});
