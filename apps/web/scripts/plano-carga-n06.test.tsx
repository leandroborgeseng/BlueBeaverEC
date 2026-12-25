import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
};

const sessao: SessionMe = {
  id: "u1",
  nome: "Ana Engenheira",
  email: "ana@aion.local",
  perfil: "ENGENHEIRO",
  estabelecimentoId: "e1",
  estabelecimentoNome: "ZZTESTE",
  estabelecimentos: [],
  permissoesModulos: { os: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

let planoDelayMs = 0;
let planoFail = false;
const plano = {
  id: "plano-zz-101",
  codigo: 101,
  descricao: "Plano ZZTESTE carregado",
  status: "ATIVO",
  oficina: "Oficina ZZ",
  tipoAtividade: "PREVENTIVA",
  prioridade: "MEDIA",
  periodicidadeValor: 6,
  periodicidadeUnidade: "MES",
  versaoRegistro: 3,
  itens: [],
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = String(input);
  if (/\/planos-manutencao\/[^/?]+$/.test(url) && !url.includes("/rh")) {
    if (planoDelayMs) await new Promise((r) => setTimeout(r, planoDelayMs));
    if (planoFail) return json({ message: "falha ZZTESTE" }, 500);
    return json(plano);
  }
  if (/\/planos-manutencao\/.*\/(rh|log)/.test(url)) return json({ items: [] });
  if (/\/planos-manutencao\//.test(url)) return json([]);
  if (url.includes("/colaboradores") || url.includes("/procedimentos") || url.includes("/setores")) return json([]);
  if (url.includes("/equipamentos") || url.includes("/estoque") || url.includes("/contratos") || url.includes("/fornecedores")) {
    return json({ items: [] });
  }
  return json([]);
};

import type { SessionMe } from "../src/lib/session";

type StoreMod = typeof import("../src/store/windows");
type LogicMod = typeof import("../src/store/workspace-logic.mjs");
type JanelaMod = typeof import("../src/components/shell/FloatingWindow");

let SessionProvider: typeof import("../src/lib/session").SessionProvider;
let useWorkspaceStore: StoreMod["useWorkspaceStore"];
let createState: LogicMod["createState"];
let resetIds: LogicMod["resetIds"];
let FloatingWindowLayer: JanelaMod["FloatingWindowLayer"];
let pronto = false;

async function carregar() {
  if (pronto) return;
  SessionProvider = (await import("../src/lib/session")).SessionProvider;
  useWorkspaceStore = (await import("../src/store/windows")).useWorkspaceStore;
  const logic = await import("../src/store/workspace-logic.mjs");
  createState = logic.createState;
  resetIds = logic.resetIds;
  FloatingWindowLayer = (await import("../src/components/shell/FloatingWindow")).FloatingWindowLayer;
  pronto = true;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mount() {
  await carregar();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <AppRouterContext.Provider value={router as never}>
        <SessionProvider value={sessao}>
          <FloatingWindowLayer />
        </SessionProvider>
      </AppRouterContext.Provider>,
    );
  });
}

async function esperar(cond: () => boolean) {
  for (let i = 0; i < 60; i++) {
    if (cond()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
  throw new Error("condição não satisfeita");
}

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = "";
  planoDelayMs = 0;
  planoFail = false;
});

test("N06 loading: sem campo editável, sem automático, sem Salvar habilitado", async () => {
  await carregar();
  resetIds();
  useWorkspaceStore.setState(createState());
  planoDelayMs = 200;
  useWorkspaceStore.getState().open({
    kind: "plano",
    title: "Plano 101",
    key: "plano:plano-zz-101",
    payload: { id: "plano-zz-101" },
    mode: "alterar",
  });
  await mount();
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  assert.ok(document.body.textContent?.includes("Plano"), "título do plano durante carga");
  assert.ok(!document.body.textContent?.includes("automático"), "nunca mostra automático");
  assert.equal(document.getElementById("plano-descricao"), null, "formulário editável não monta durante loading");
  const salva = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Salvar");
  assert.ok(!salva || (salva as HTMLButtonElement).disabled, "Salvar ausente ou desabilitado");
  await esperar(() => Boolean(document.getElementById("plano-descricao")));
  const desc = document.getElementById("plano-descricao") as HTMLInputElement;
  assert.equal(desc.value, "Plano ZZTESTE carregado");
  assert.ok(!document.body.textContent?.includes("automático"));
});

test("N06 erro de carga: sem formulário, alert + Tentar de novo", async () => {
  await carregar();
  resetIds();
  useWorkspaceStore.setState(createState());
  planoFail = true;
  useWorkspaceStore.getState().open({
    kind: "plano",
    title: "Plano 101",
    key: "plano:plano-zz-101",
    payload: { id: "plano-zz-101" },
    mode: "alterar",
  });
  await mount();
  await esperar(() => Boolean(document.querySelector('[role="alert"]')));
  assert.equal(document.getElementById("plano-descricao"), null);
  assert.ok([...document.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Tentar de novo"));
});
