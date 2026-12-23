import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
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
  permissoesModulos: { os: 3, equipamentos: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

type Call = { url: string; method: string; body: Record<string, unknown> | null };
const calls: Call[] = [];
const equip = {
  tag: "ZZTESTE-01",
  nome: "Bomba ZZTESTE",
  situacao: "ATIVO",
  observacao: "",
  versaoRegistro: 4,
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const method = (init?.method ?? "GET").toUpperCase();
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null;
  calls.push({ url, method, body });
  if (method === "PATCH" && /\/equipamentos\/[^/?]+$/.test(url)) {
    const next = {
      ...equip,
      ...(body ?? {}),
      tag: String(body?.tag ?? equip.tag),
      nome: String(body?.nome ?? equip.nome),
      observacao: String(body?.observacao ?? equip.observacao),
      situacao: "ATIVO",
      versaoRegistro: Number(body?.versaoRegistro ?? equip.versaoRegistro) + 1,
    };
    Object.assign(equip, next);
    return json(next);
  }
  if (method === "GET" && /\/equipamentos\/[^/?]+$/.test(url)) return json(equip);
  if (url.includes("/equipamentos") || url.includes("/estoque") || url.includes("/contratos")) return json({ items: [] });
  return json([]);
};

import type { SessionMe } from "../src/lib/session";

type StoreMod = typeof import("../src/store/windows");
type LogicMod = typeof import("../src/store/workspace-logic.mjs");
type JanelaMod = typeof import("../src/components/shell/FloatingWindow");
type ListaMod = typeof import("../src/components/screens/EquipamentosScreen");

let SessionProvider: typeof import("../src/lib/session").SessionProvider;
let useWorkspaceStore: StoreMod["useWorkspaceStore"];
let createState: LogicMod["createState"];
let resetIds: LogicMod["resetIds"];
let FloatingWindowLayer: JanelaMod["FloatingWindowLayer"];
let EquipamentosScreen: ListaMod["default"];
let modulosProntos = false;

async function carregar() {
  if (modulosProntos) return;
  SessionProvider = (await import("../src/lib/session")).SessionProvider;
  useWorkspaceStore = (await import("../src/store/windows")).useWorkspaceStore;
  const logic = await import("../src/store/workspace-logic.mjs");
  createState = logic.createState;
  resetIds = logic.resetIds;
  FloatingWindowLayer = (await import("../src/components/shell/FloatingWindow")).FloatingWindowLayer;
  EquipamentosScreen = (await import("../src/components/screens/EquipamentosScreen")).default;
  modulosProntos = true;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mount(node: React.ReactNode) {
  await carregar();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <AppRouterContext.Provider value={router as never}>
        <SessionProvider value={sessao}>{node}</SessionProvider>
      </AppRouterContext.Provider>,
    );
  });
}

async function esperar<T extends Element>(sel: () => T | null, pronto: (el: T) => boolean = () => true) {
  for (let i = 0; i < 40; i++) {
    const el = sel();
    if (el && pronto(el)) return el;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
  throw new Error("elemento não apareceu");
}

async function resetar() {
  await carregar();
  calls.length = 0;
  equip.tag = "ZZTESTE-01";
  equip.nome = "Bomba ZZTESTE";
  equip.situacao = "ATIVO";
  equip.observacao = "";
  equip.versaoRegistro = 4;
  resetIds();
  useWorkspaceStore.setState(createState());
}

afterEach(async () => {
  if (root) {
    await act(async () => root?.unmount());
  }
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = "";
});

test("digitação no Novo plano fica no campo", async () => {
  await resetar();
  useWorkspaceStore.getState().open({
    kind: "plano",
    title: "Novo plano",
    key: "plano:novo",
    payload: { id: "novo" },
    mode: "alterar",
  });
  await mount(<FloatingWindowLayer />);
  const input = await esperar(
    () => document.getElementById("plano-descricao") as HTMLInputElement | null,
    (el) => !el.disabled && !el.readOnly,
  );
  const user = userEvent.setup();
  await user.type(input, "ZZTESTE");
  assert.equal(input.value, "ZZTESTE");
  await act(async () => {
    await new Promise((r) => setTimeout(r, 450));
  });
  const draft = useWorkspaceStore.getState().drafts["plano:novo"];
  assert.equal(draft?.fields.descricao, "ZZTESTE");
});

test("rascunho ativo não apaga o que foi digitado e Recuperar entra no campo", async () => {
  await resetar();
  useWorkspaceStore.getState().writeDraft("plano:novo", { descricao: "RASCUNHO ZZ", oficina: "" });
  useWorkspaceStore.getState().open({
    kind: "plano",
    title: "Novo plano",
    key: "plano:novo",
    payload: { id: "novo" },
    mode: "alterar",
  });
  await mount(<FloatingWindowLayer />);
  const input = await esperar(
    () => document.getElementById("plano-descricao") as HTMLInputElement | null,
    (el) => !el.disabled,
  );
  assert.equal(input.value, "");
  const user = userEvent.setup();
  await user.type(input, "ZZTESTE");
  assert.equal(input.value, "ZZTESTE");
  const recuperar = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Recuperar");
  assert.ok(recuperar, "botão Recuperar");
  await user.click(recuperar);
  assert.equal(input.value, "RASCUNHO ZZ");
  await user.type(input, " digitado");
  assert.equal(input.value, "RASCUNHO ZZ digitado");
});

test("reabrir a janela ainda aceita digitação", async () => {
  await resetar();
  const abrir = () =>
    useWorkspaceStore.getState().open({
      kind: "plano",
      title: "Novo plano",
      key: "plano:novo",
      payload: { id: "novo" },
      mode: "alterar",
    });
  abrir();
  await mount(<FloatingWindowLayer />);
  const user = userEvent.setup();
  const primeiro = await esperar(
    () => document.getElementById("plano-descricao") as HTMLInputElement | null,
    (el) => !el.disabled,
  );
  await user.type(primeiro, "ZZTESTE");
  assert.equal(primeiro.value, "ZZTESTE");
  const id = useWorkspaceStore.getState().windows[0]?.id;
  assert.ok(id);
  await act(async () => {
    useWorkspaceStore.getState().close(id);
  });
  await act(async () => {
    abrir();
  });
  const segundo = await esperar(
    () => document.getElementById("plano-descricao") as HTMLInputElement | null,
    (el) => !el.disabled && el !== primeiro,
  );
  await user.type(segundo, "DE NOVO");
  assert.equal(segundo.value, "DE NOVO");
});

test("Equipamentos envia versaoRegistro e atualiza a versão local", async () => {
  await resetar();
  useWorkspaceStore.getState().open({
    kind: "equipamento",
    title: "ZZTESTE-01",
    key: "equipamento:ZZTESTE-01",
    payload: { tag: "ZZTESTE-01" },
    mode: "alterar",
  });
  await mount(<FloatingWindowLayer />);
  const area = await esperar(
    () => document.querySelector("textarea") as HTMLTextAreaElement | null,
    (el) => !el.disabled && !el.readOnly,
  );
  const user = userEvent.setup();
  await user.type(area, "ZZTESTE");
  assert.equal(area.value, "ZZTESTE");
  const salvar = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Salvar");
  assert.ok(salvar);
  await user.click(salvar);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  const primeiro = calls.filter((c) => c.method === "PATCH");
  assert.equal(primeiro.length, 1);
  assert.equal(primeiro[0].body?.versaoRegistro, 4);
  assert.equal(primeiro[0].body?.observacao, "ZZTESTE");
  assert.equal(primeiro[0].body?.forcar, undefined);
  await user.type(area, " 2");
  assert.equal(area.value, "ZZTESTE 2");
  await user.click(salvar);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  const patches = calls.filter((c) => c.method === "PATCH");
  assert.equal(patches.length, 2);
  assert.equal(patches[1].body?.versaoRegistro, 5);
  assert.equal(patches[1].body?.observacao, "ZZTESTE 2");
});

test("select-name em Equipamentos fica em no máximo 6", async () => {
  await resetar();
  await mount(<EquipamentosScreen />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const resultado = await axe.run(host!, { runOnly: { type: "rule", values: ["select-name"] } });
  const n = resultado.violations.find((v) => v.id === "select-name")?.nodes.length ?? 0;
  assert.ok(n <= 6, `select-name ${n}`);
});
