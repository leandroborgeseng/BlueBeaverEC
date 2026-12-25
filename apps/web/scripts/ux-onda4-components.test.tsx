import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BbEmptyState } from "../src/components/ws/BbEmptyState";
import { BbFileUpload } from "../src/components/ws/BbFileUpload";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
});

test("N27: BbFileUpload sem Choose File nativo visível", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<BbFileUpload onChange={() => {}} />);
  });
  assert.match(document.body.textContent ?? "", /Selecionar arquivo/);
  const input = document.querySelector('input[type="file"]');
  assert.ok(input);
  assert.ok(input?.classList.contains("sr-only"));
  assert.doesNotMatch(document.body.textContent ?? "", /Choose File/i);
});

test("N30: BbEmptyState com motivo e ação", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbEmptyState title="Extrato vazio" description="Sem lançamentos." action={<button type="button">Atualizar</button>} />,
    );
  });
  assert.ok(document.querySelector('[data-bb-empty="true"]'));
  assert.match(document.body.textContent ?? "", /Extrato vazio/);
  assert.match(document.body.textContent ?? "", /Atualizar/);
});

test("N19: previsto-realizado usa célula compacta e sticky", () => {
  const src = fs.readFileSync(
    path.join(rootDir, "src/app/(app)/gestao/planos-manutencao/previsto-realizado/page.tsx"),
    "utf8",
  );
  assert.match(src, /formatarPrevistoRealizado/);
  assert.match(src, /formatarMesCurto/);
  assert.match(src, /bb-pr-sticky-plan/);
  assert.match(src, /bb-pr-side/);
  assert.doesNotMatch(src, /P \{c\.P\} · R \{c\.R\}/);
});

test("N28: dashboard OS em barras horizontais", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/app/(app)/dashboard/page.tsx"), "utf8");
  assert.match(src, /os-situacao-horizontal/);
  assert.match(src, /formatarDuracaoHoras/);
  const iOs = src.indexOf('title="Ordens de Serviço por situação"');
  const iSla = src.indexOf('title="SLA das OS abertas"');
  assert.ok(iOs >= 0 && iSla > iOs);
  const bloco = src.slice(iOs, iSla);
  assert.match(bloco, /os-situacao-horizontal/);
  assert.doesNotMatch(bloco, /alignItems:\s*"flex-end"/);
  assert.doesNotMatch(bloco, /height:\s*`\$\{Math\.max/);
});

test("N32: equipamentos com Mais filtros", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/components/screens/EquipamentosScreen.tsx"), "utf8");
  assert.match(src, /Mais filtros/);
  assert.match(src, /maisFiltros/);
  assert.match(src, /BbFileUpload/);
});

test("N33: triagem ordena pendentes por criticidade", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/app/(app)/os/triagem-solicitacoes/page.tsx"), "utf8");
  assert.match(src, /ordenarTriagemSolicitacoes/);
  assert.match(src, /ordenados/);
  const helper = fs.readFileSync(path.join(rootDir, "src/app/(app)/os/triagem-ordenacao.ts"), "utf8");
  assert.match(helper, /PARADA_CRITICA:\s*0/);
  assert.match(helper, /CRITICA:\s*1/);
  assert.match(helper, /PENDENTE/);
});

test("N34: TAG/OS como BbEntityLink", () => {
  for (const rel of [
    "src/app/(app)/gestao/mapeamento-planos/page.tsx",
    "src/app/(app)/os/quadro-processos/page.tsx",
    "src/components/screens/FilaAnaliseScreen.tsx",
    "src/components/screens/OsListaScreen.tsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, /Bb(Tag|Os)Link/, rel);
  }
});

test("N35: nowrap em inventário/cronograma/certificados/planejamento", () => {
  for (const rel of [
    "src/app/(app)/portal/inventario/page.tsx",
    "src/app/(app)/gestao/cronograma-manutencao/page.tsx",
    "src/app/(app)/certificados/page.tsx",
    "src/app/(app)/gestao/planos-manutencao/planejamento/page.tsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, /whiteSpace:\s*"nowrap"|bb-nowrap|whitespace-nowrap/, rel);
  }
});

test("N36: contratos usa formatarVigenciaContrato", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/app/(app)/contratos/page.tsx"), "utf8");
  assert.match(src, /formatarVigenciaContrato/);
  assert.doesNotMatch(src, /alerta \{c\.alertaSeveridade\}d/);
});

test("N41: mobile config switches acessíveis", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/app/mobile/config/page.tsx"), "utf8");
  assert.match(src, /role="switch"/);
  assert.match(src, /aria-labelledby/);
  assert.match(src, /Modo offline/);
  assert.match(src, /desligado|ligado/);
});

test("N47: CSS grade 1024px para novo equipamento", () => {
  const css = fs.readFileSync(path.join(rootDir, "src/styles/workspace.css"), "utf8");
  assert.match(css, /min-width:\s*1000px\)\s*and\s*\(max-width:\s*1100px\)/);
  assert.match(css, /\.bb-eq-grid/);
});

test("N48: lista OS com coluna Tipo e labelTipoOS", () => {
  const src = fs.readFileSync(path.join(rootDir, "src/components/screens/OsListaScreen.tsx"), "utf8");
  assert.match(src, /labelTipoOS/);
  assert.match(src, />Tipo</);
});

test("N25: telas usam formatadores pt-BR", () => {
  const dash = fs.readFileSync(path.join(rootDir, "src/app/(app)/dashboard/page.tsx"), "utf8");
  assert.match(dash, /formatarDuracaoHoras/);
  const est = fs.readFileSync(path.join(rootDir, "src/app/(app)/estoque/page.tsx"), "utf8");
  assert.match(est, /formatarMoeda/);
  const exe = fs.readFileSync(path.join(rootDir, "src/app/(app)/gestao/dashboard-executivo/page.tsx"), "utf8");
  assert.match(exe, /formatarPercentual/);
  const cad = fs.readFileSync(path.join(rootDir, "src/components/screens/CadastrosScreen.tsx"), "utf8");
  assert.match(cad, /pluralizar/);
  assert.doesNotMatch(cad, /padCount/);
});

test("N27: BbFileUpload nas 6 telas", () => {
  for (const rel of [
    "src/app/(app)/qualidade/documentos/page.tsx",
    "src/app/(app)/portal/abrir-solicitacao/page.tsx",
    "src/app/(app)/equipamentos/[tag]/page.tsx",
    "src/app/(app)/instrumentos/[id]/page.tsx",
    "src/app/(app)/fornecedores/[id]/page.tsx",
    "src/components/screens/EquipamentosScreen.tsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, /BbFileUpload/, rel);
  }
});

test("N30: BbEmptyState / EmptyState nas telas da auditoria", () => {
  const checks: Array<[string, RegExp]> = [
    ["src/app/(app)/atendimentos-externos/page.tsx", /BbEmptyState/],
    ["src/app/(app)/gestao/planos-manutencao/previstas/page.tsx", /BbEmptyState/],
    ["src/components/equipamentos/ConsolidarCadastroDialog.tsx", /BbEmptyState/],
    ["src/app/(app)/equipamentos/padroes-preferenciais/page.tsx", /BbEmptyState/],
    ["src/app/(app)/equipamentos/transporte/page.tsx", /BbEmptyState/],
    ["src/app/(app)/biblioteca-pops/page.tsx", /BbEmptyState/],
    ["src/app/(app)/financeiro/page.tsx", /BbEmptyState/],
    ["src/app/(app)/portal/os-abertas/page.tsx", /Abrir chamado/],
    ["src/app/(app)/portal/cronograma/page.tsx", /BbEmptyState/],
    ["src/app/(app)/portal/documentos/page.tsx", /BbEmptyState/],
    ["src/app/mobile/cronograma/page.tsx", /EmptyState/],
    ["src/app/mobile/sync/page.tsx", /Nenhuma OS no aparelho|Nenhum equipamento no aparelho/],
    ["src/components/mobile/ui.tsx", /data-bb-empty/],
  ];
  for (const [rel, re] of checks) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, re, rel);
  }
  const mobileUi = fs.readFileSync(path.join(rootDir, "src/components/mobile/ui.tsx"), "utf8");
  assert.doesNotMatch(mobileUi, /EmptyState[\s\S]*IconCheck/);
});
