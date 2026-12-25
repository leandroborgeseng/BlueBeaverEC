import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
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
  permissoesModulos: { os: 3, equipamentos: 3, laudos: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

type Call = { url: string; method: string };
const calls: Call[] = [];

const equip = {
  tag: "ZZTESTE-01",
  nome: "Bomba ZZTESTE",
  situacao: "ATIVO",
  observacao: "obs",
  versaoRegistro: 4,
};

const os = {
  numero: 101,
  codigo: "ZZ-OS-101",
  status: "EM_ATENDIMENTO",
  tipo: "PREVENTIVA",
  prioridade: "MEDIA",
  diagnostico: "diag ZZTESTE",
  servicoRealizado: "",
  resultadoAtendimento: "",
  pendencia: "",
  oficina: "Oficina A",
  complexidade: null,
  projeto: null,
  versaoRegistro: 2,
  abertura: "2026-01-01T12:00:00.000Z",
  equipamento: { tag: "ZZTESTE-01", nome: "Bomba ZZTESTE", setor: { nome: "UTI" } },
  responsavel: { id: "c1", nome: "Ana" },
};

const plano = {
  id: "plano-zz-1",
  codigo: 101,
  descricao: "Plano ZZTESTE",
  status: "ATIVO",
  oficina: "Oficina A",
  tipoAtividade: "PREVENTIVA",
  prioridade: "MEDIA",
  periodicidadeValor: 6,
  periodicidadeUnidade: "MES",
  versaoRegistro: 3,
  itens: [],
};

const laudo = {
  id: "laudo-zz-1",
  numero: "ZZ-L-1",
  tipo: "PREVENTIVA",
  statusDocumento: "RASCUNHO",
  resultado: "APROVADO",
  equipamento: { tag: "ZZTESTE-01", nome: "Bomba ZZTESTE" },
  respostas: [],
  versaoRegistro: 1,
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
  calls.push({ url, method });
  if (method !== "GET" && /\/(equipamentos|os|planos-manutencao|laudos)/.test(url)) {
    return json({ ok: true, versaoRegistro: 99 });
  }
  if (/\/equipamentos\/[^/?]+$/.test(url)) return json(equip);
  if (/\/os\/\d+$/.test(url)) return json(os);
  if (/\/laudos\/os\//.test(url)) return json([]);
  if (/\/laudos\/[^/?]+\/padroes/.test(url)) return json({ versaoRegistro: 1, fluxoAnalise: false, statusDocumento: "RASCUNHO", padroes: [] });
  if (/\/laudos\/[^/?]+\/medicoes/.test(url)) return json({ items: [] });
  if (url.includes("/instrumentos-padroes")) return json([]);
  if (/\/planos-manutencao\/[^/?]+\/(rh|materiais|observadores|ronda-alvos|log|previa-datas)/.test(url)) {
    if (url.includes("/rh") || url.includes("/log")) return json({ items: [] });
    return json([]);
  }
  if (/\/planos-manutencao\/[^/?]+$/.test(url)) return json(plano);
  if (/\/laudos\/[^/?]+$/.test(url) && method === "GET") return json({ ...laudo, padroes: [], medicoes: [], fluxoAnalise: false });
  if (url.includes("/colaboradores") || url.includes("/procedimentos") || url.includes("/os/dominios") || url.includes("/instrumentos")) return json([]);
  if (url.includes("/fornecedores") || url.includes("/centros-custo") || url.includes("/tipos-equipamento")) return json([]);
  if (url.includes("/equipamentos") || url.includes("/estoque") || url.includes("/contratos")) {
    return json({ items: [] });
  }
  if (url.includes("/setores") || url.includes("/fabricantes") || url.includes("/modelos") || url.includes("/areas")) return json([]);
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
let modulosProntos = false;

async function carregar() {
  if (modulosProntos) return;
  SessionProvider = (await import("../src/lib/session")).SessionProvider;
  useWorkspaceStore = (await import("../src/store/windows")).useWorkspaceStore;
  const logic = await import("../src/store/workspace-logic.mjs");
  createState = logic.createState;
  resetIds = logic.resetIds;
  FloatingWindowLayer = (await import("../src/components/shell/FloatingWindow")).FloatingWindowLayer;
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
  for (let i = 0; i < 50; i++) {
    const el = sel();
    if (el && pronto(el)) return el;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
  throw new Error("elemento não apareceu");
}

function botoesSalvar() {
  return [...document.querySelectorAll("button")].filter((b) => /^Salvar/.test((b.textContent ?? "").trim()));
}

function mutacoes() {
  return calls.filter((c) => c.method === "PUT" || c.method === "PATCH" || c.method === "POST");
}

async function resetar() {
  await carregar();
  calls.length = 0;
  resetIds();
  useWorkspaceStore.setState(createState());
}

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = "";
});

test("N01 Equipamento Consultar: campos bloqueados, sem Salvar no DOM, sem PATCH", async () => {
  await resetar();
  useWorkspaceStore.getState().open({
    kind: "equipamento",
    title: "ZZTESTE-01",
    key: "equipamento:ZZTESTE-01",
    payload: { tag: "ZZTESTE-01" },
    mode: "consultar",
  });
  await mount(<FloatingWindowLayer />);
  const tag = await esperar(
    () => document.querySelector('input[aria-label="TAG"]') as HTMLInputElement | null,
    (el) => el.disabled || el.readOnly,
  );
  assert.ok(tag.disabled || tag.readOnly, "TAG bloqueada em Consultar");
  assert.equal(botoesSalvar().length, 0, "nenhum botão Salvar no DOM");
  window.dispatchEvent(new CustomEvent("bb-ws-save", { detail: { id: useWorkspaceStore.getState().windows[0]?.id } }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
  assert.equal(mutacoes().length, 0, "nenhum PUT/PATCH/POST em Consultar");
});

test("N01 OS Consultar: Observações bloqueadas, sem Salvar, F2 libera", async () => {
  await resetar();
  useWorkspaceStore.getState().open({
    kind: "os",
    title: "OS ZZ-OS-101",
    key: "os:101",
    payload: { numero: 101, codigo: "ZZ-OS-101" },
    mode: "consultar",
  });
  await mount(<FloatingWindowLayer />);
  const obs = await esperar(
    () => [...document.querySelectorAll("textarea")].find((t) => (t as HTMLTextAreaElement).value.includes("diag")) as HTMLTextAreaElement | undefined ?? null,
    (el) => Boolean(el && (el.readOnly || el.disabled)),
  );
  assert.ok(obs.readOnly || obs.disabled);
  assert.equal(botoesSalvar().length, 0);
  const id = useWorkspaceStore.getState().windows[0]?.id!;
  await act(async () => {
    useWorkspaceStore.getState().toggleMode(id);
  });
  assert.equal(useWorkspaceStore.getState().windows[0]?.mode, "alterar");
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });
  assert.ok(botoesSalvar().length > 0, "Salvar aparece após F2/Alterar");
});

test("N01 Laudo Consultar: sem Salvar e sem POST", async () => {
  await resetar();
  useWorkspaceStore.getState().open({
    kind: "laudo",
    title: "Laudo ZZ-L-1",
    key: "laudo:laudo-zz-1",
    payload: { id: "laudo-zz-1" },
    mode: "consultar",
  });
  await mount(<FloatingWindowLayer />);
  await esperar(() => document.body.textContent?.includes("ZZ-L-1") ? document.body : null);
  assert.equal(botoesSalvar().length, 0);
  window.dispatchEvent(new CustomEvent("bb-ws-save", { detail: { id: useWorkspaceStore.getState().windows[0]?.id } }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });
  assert.equal(mutacoes().length, 0);
});

test("N01 Plano Consultar: sem Salvar; voltar com dirty pede confirmação", async () => {
  await resetar();
  let confirmCalled = false;
  const original = window.confirm;
  window.confirm = () => {
    confirmCalled = true;
    return false;
  };
  try {
    useWorkspaceStore.getState().open({
      kind: "plano",
      title: "Plano 101",
      key: "plano:plano-zz-1",
      payload: { id: "plano-zz-1" },
      mode: "consultar",
    });
    await mount(<FloatingWindowLayer />);
    await esperar(() => document.getElementById("plano-descricao") as HTMLInputElement | null, (el) => el.disabled || el.readOnly);
    assert.equal(botoesSalvar().length, 0);
    const id = useWorkspaceStore.getState().windows[0]?.id!;
    await act(async () => {
      useWorkspaceStore.getState().toggleMode(id);
    });
    assert.equal(useWorkspaceStore.getState().windows[0]?.mode, "alterar");
    await act(async () => {
      useWorkspaceStore.getState().setDirty(id, true, 1);
    });
    const btn = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes("Consultar (F2)"));
    assert.ok(btn);
    const user = userEvent.setup();
    await user.click(btn!);
    assert.equal(confirmCalled, true);
    assert.equal(useWorkspaceStore.getState().windows[0]?.mode, "alterar", "permanece em Alterar se cancelar o confirm");
  } finally {
    window.confirm = original;
  }
});
