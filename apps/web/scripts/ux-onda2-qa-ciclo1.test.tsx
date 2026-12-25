import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import LoginPage from "../src/app/login/page";
import { rotuloContagem } from "../src/components/ws/BbMultiSelect";
import { Err } from "../src/components/ui/aion-ui";
import { openWindow, createState, resetIds, closeWindow } from "../src/store/workspace-logic.mjs";

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
};

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  if (root && host) {
    act(() => root!.unmount());
    host.remove();
  }
  root = null;
  host = null;
  document.body.innerHTML = "";
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root!.render(<AppRouterContext.Provider value={router as never}>{ui}</AppRouterContext.Provider>),
  );
  return host;
}

test("N09 QA: login com credenciais inválidas marca aria-invalid e aria-describedby no e-mail", async () => {
  const user = userEvent.setup();
  const prev = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: "Unauthorized" }), {
      status: 401,
      headers: { "content-type": "application/json" },
    });
  try {
    const el = mount(<LoginPage />);
    await user.type(el.querySelector("#login-email")!, "engenheiro@aion.local");
    await user.type(el.querySelector("#login-senha")!, "senha-errada");
    await user.click(el.querySelector('button[type="submit"]')!);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 40));
    });
    const email = el.querySelector("#login-email") as HTMLInputElement;
    const alerta = el.querySelector("#login-erro");
    assert.ok(alerta);
    assert.equal(alerta?.getAttribute("role"), "alert");
    assert.match(alerta?.textContent ?? "", /E-mail ou senha incorretos/);
    assert.equal(email.getAttribute("aria-invalid"), "true");
    assert.equal(email.getAttribute("aria-describedby"), "login-erro");
    assert.equal(document.activeElement, email);
  } finally {
    globalThis.fetch = prev;
  }
});

test("N09 QA: login vazio preserva err-login-email", async () => {
  const user = userEvent.setup();
  const el = mount(<LoginPage />);
  await user.click(el.querySelector('button[type="submit"]')!);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  const email = el.querySelector("#login-email") as HTMLInputElement;
  assert.equal(email.getAttribute("aria-invalid"), "true");
  assert.equal(email.getAttribute("aria-describedby"), "err-login-email");
  assert.ok(el.querySelector("#err-login-email[role='alert']"));
});

test("N09 QA: Err sempre tem role=alert (Contratos)", () => {
  const el = mount(<Err id="contratos-erro">Não foi possível concluir. Tente de novo.</Err>);
  const node = el.querySelector("#contratos-erro");
  assert.equal(node?.getAttribute("role"), "alert");
  assert.match(node?.textContent ?? "", /Não foi possível concluir/);
});

test("N16 QA: returnFocusId no abrir laudo restaura o botão Abrir", () => {
  resetIds();
  let s = createState();
  const opened = openWindow(s, {
    kind: "laudo",
    title: "Laudo · ZZTESTE-01",
    payload: { id: "laudo-zz-1", tipo: "PREVENTIVA" },
    returnFocusId: "laudo-abrir-laudo-zz-1",
  });
  assert.ok(opened.window);
  assert.equal(opened.window.returnFocusId, "laudo-abrir-laudo-zz-1");
  s = closeWindow(opened.state, opened.window.id);
  assert.equal(s.windows.length, 0);
});

test("N16 QA: Alt+W restaura foco no botão Abrir via returnFocusId", async () => {
  const { useWorkspaceStore } = await import("../src/store/windows");
  const { WorkspaceRuntime } = await import("../src/components/ws/WorkspaceRuntime");
  const { matchShortcut } = await import("../src/store/workspace-logic.mjs");

  assert.equal(matchShortcut({ key: "w", alt: true, ctrl: false, shift: false, inField: false }), "fechar");

  document.body.innerHTML = `<button type="button" id="laudo-abrir-zz" tabindex="0">Abrir</button>`;
  const outro = document.createElement("input");
  document.body.appendChild(outro);
  outro.focus();
  assert.equal(document.activeElement, outro);

  resetIds();
  useWorkspaceStore.setState(createState());
  useWorkspaceStore.getState().open({
    kind: "laudo",
    title: "Laudo · ZZTESTE",
    payload: { id: "laudo-zz-altw", tipo: "PREVENTIVA" },
    returnFocusId: "laudo-abrir-zz",
  });
  assert.equal(useWorkspaceStore.getState().windows[0]?.returnFocusId, "laudo-abrir-zz");

  const el = mount(<WorkspaceRuntime />);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });

  window.dispatchEvent(new KeyboardEvent("keydown", { key: "w", altKey: true, bubbles: true }));
  await act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });

  assert.equal(useWorkspaceStore.getState().windows.length, 0);
  assert.equal(document.activeElement?.id, "laudo-abrir-zz");
  assert.ok(el);

  useWorkspaceStore.setState(createState());
});

test("N17 QA: concordância singular", () => {
  assert.equal(rotuloContagem(1, "participantes"), "participante");
  assert.equal(rotuloContagem(1, "equipamentos"), "equipamento");
  assert.equal(rotuloContagem(1, "setores"), "setor");
  assert.equal(rotuloContagem(2, "participantes"), "participantes");
  assert.equal(rotuloContagem(0, "equipamentos"), "equipamentos");
});
