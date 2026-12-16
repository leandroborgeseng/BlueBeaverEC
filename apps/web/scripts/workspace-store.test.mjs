import { test } from "node:test";
import assert from "node:assert/strict";
import {
  HARD_LIMIT,
  cancelPending,
  closeTab,
  closeWindow,
  confirmPending,
  createState,
  focusTab,
  focusWindow,
  groupBarItems,
  mountedPanes,
  openTab,
  openWindow,
  requestCloseWindow,
  resetIds,
  toggleMode,
} from "../src/store/workspace-logic.mjs";

function fresh() {
  resetIds();
  return createState();
}

test("abas: abrir, focar de novo não duplica e a anterior continua montada", () => {
  let s = fresh();
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os", module: "Ordens de Serviço" });
  s = openTab(s, { key: "/equipamentos", title: "Equipamentos", href: "/equipamentos" });
  s = openTab(s, { key: "/gestao/planos-manutencao", title: "Planos de Manutenção", href: "/gestao/planos-manutencao" });
  const os = s.tabs.find((t) => t.key === "/os");
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os" });
  assert.equal(s.tabs.length, 3);
  assert.equal(s.activeTabId, os.id);
  assert.equal(mountedPanes(s).length, 3);
  assert.equal(mountedPanes(s).every((t) => t.mounted), true);
  s = focusTab(s, s.tabs.find((t) => t.key === "/equipamentos").id);
  assert.equal(s.tabs.find((t) => t.key === "/os").mounted, true);
  assert.equal(s.activeTabId !== os.id, true);
});

test("fechar aba desmonta só a fechada", () => {
  let s = fresh();
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os" });
  s = openTab(s, { key: "/equipamentos", title: "Equipamentos", href: "/equipamentos" });
  const os = s.tabs.find((t) => t.key === "/os");
  s = closeTab(s, os.id);
  assert.equal(s.tabs.some((t) => t.key === "/os"), false);
  assert.equal(s.tabs.some((t) => t.key === "/equipamentos"), true);
});

test("janela: abrir, focar a existente, fechar; OS não nasce maximizada", () => {
  let s = fresh();
  const a = openWindow(s, { kind: "os", title: "OS ZZTESTE-1", payload: { numero: 1, codigo: "ZZTESTE-1" } });
  assert.equal(a.blocked, false);
  assert.equal(a.window.maximized, false);
  assert.equal(a.window.mode, "consultar");
  s = a.state;
  const deNovo = openWindow(s, { kind: "os", title: "OS ZZTESTE-1", payload: { numero: 1, codigo: "ZZTESTE-1" }, mode: "alterar" });
  assert.equal(deNovo.state.windows.length, 1);
  assert.equal(deNovo.window.id, a.window.id);
  assert.equal(deNovo.window.mode, "alterar");
  assert.equal(deNovo.state.activeWindowId, a.window.id);
  s = focusWindow(deNovo.state, a.window.id);
  s = closeWindow(s, a.window.id);
  assert.equal(s.windows.length, 0);
});

test("F2 alterna Consultar e Alterar", () => {
  let s = fresh();
  const opened = openWindow(s, {
    kind: "plano",
    title: "Plano ZZTESTE",
    payload: { id: "zzteste-plano" },
  });
  s = opened.state;
  assert.equal(opened.window.mode, "consultar");
  s = toggleMode(s, opened.window.id);
  assert.equal(s.windows[0].mode, "alterar");
  s = toggleMode(s, opened.window.id);
  assert.equal(s.windows[0].mode, "consultar");
});

test("janela flutuante abre Registro, Log e Propriedades sem duplicar o log", () => {
  let s = fresh();
  s = openWindow(s, { kind: "equipamento", title: "ZZTESTE-TAG", payload: { tag: "ZZTESTE-TAG" }, mode: "consultar" }).state;
  s = openWindow(s, {
    kind: "log",
    title: "Log · ZZTESTE-TAG",
    payload: { ownerKind: "equipamento", ownerId: "ZZTESTE-TAG" },
  }).state;
  s = openWindow(s, {
    kind: "propriedades",
    title: "Propriedades · ZZTESTE-TAG",
    payload: { ownerKind: "equipamento", ownerId: "ZZTESTE-TAG" },
  }).state;
  const kinds = s.windows.map((w) => w.kind).sort();
  assert.deepEqual(kinds, ["equipamento", "log", "propriedades"]);
  const outra = openWindow(s, {
    kind: "log",
    title: "Log · ZZTESTE-TAG",
    payload: { ownerKind: "equipamento", ownerId: "ZZTESTE-TAG" },
  });
  assert.equal(outra.state.windows.filter((w) => w.kind === "log").length, 1);
  assert.equal(outra.state.activeWindowId, s.windows.find((w) => w.kind === "log").id);
});

test("limite de 20 janelas não fecha sozinho uma janela suja", () => {
  let s = fresh();
  for (let i = 0; i < HARD_LIMIT; i += 1) {
    s = openTab(s, { key: `/zzteste/${i}`, title: `Tela ${i}`, href: `/zzteste/${i}` });
  }
  s = { ...s, tabs: s.tabs.map((t) => ({ ...t, dirty: true })) };
  const blocked = openWindow(s, { kind: "os", title: "OS extra", payload: { numero: 99 } });
  assert.equal(blocked.blocked, true);
  assert.equal(blocked.state.windows.length, 0);
  assert.equal(blocked.state.pending.closableId, null);
  const limpo = confirmPending(blocked.state);
  assert.equal(limpo.blocked, true);
  assert.equal(limpo.state.tabs.length, HARD_LIMIT);
  s = cancelPending(blocked.state);
  assert.equal(s.pending, null);
});

test("fechar janela suja pede confirmação e cancelar mantém", () => {
  let s = fresh();
  const opened = openWindow(s, { kind: "os", title: "OS ZZTESTE-2", payload: { numero: 2 } });
  s = opened.state;
  s = { ...s, windows: s.windows.map((w) => ({ ...w, dirty: true })) };
  s = requestCloseWindow(s, opened.window.id);
  assert.equal(s.windows.length, 1);
  assert.equal(s.windows[0].askClose, true);
});

test("acima de 10 itens a barra agrupa por módulo", () => {
  let s = fresh();
  for (let i = 0; i < 11; i += 1) {
    s = openTab(s, { key: `/os/${i}`, title: `OS lista ${i}`, href: `/os/${i}`, module: "Ordens de Serviço" });
  }
  const bar = groupBarItems(s);
  assert.equal(bar.grouped, true);
  assert.equal(bar.groups[0].module, "Ordens de Serviço");
  assert.equal(bar.groups[0].list.length, 11);
});
