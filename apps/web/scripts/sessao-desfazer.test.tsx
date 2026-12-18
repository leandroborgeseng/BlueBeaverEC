import "./register-dom.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

test("Desfazer da sessão restaurada esvazia abas, janelas, rascunhos e rolagem", async () => {
  const { useWorkspaceStore } = await import("../src/store/windows");
  const { createState, resetIds } = await import("../src/store/workspace-logic.mjs");
  const { desfazerSessaoRestaurada } = await import("../src/components/ws/WorkspaceRuntime");

  resetIds();
  useWorkspaceStore.setState(createState());
  useWorkspaceStore.getState().openTab({ key: "/os", title: "Ordens de Serviço", href: "/os", module: "OS" });
  useWorkspaceStore.getState().open({ kind: "os", title: "OS ZZ-0001", payload: { numero: 3, codigo: "OS-00003" } });
  useWorkspaceStore.setState({
    drafts: { "/os": { at: 1, version: 1, fields: { oficina: "ZZTESTE" } } },
    scrolls: { "/os": 40 },
  });

  const antes = useWorkspaceStore.getState();
  assert.equal(antes.tabs.length, 1);
  assert.equal(antes.windows.length, 1);

  desfazerSessaoRestaurada();

  const depois = useWorkspaceStore.getState();
  assert.deepEqual(depois.tabs, []);
  assert.deepEqual(depois.windows, []);
  assert.equal(depois.activeTabId, null);
  assert.equal(depois.activeWindowId, null);
  assert.deepEqual(depois.drafts, {});
  assert.deepEqual(depois.scrolls, {});

  useWorkspaceStore.setState(createState());
});
