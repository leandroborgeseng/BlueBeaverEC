import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { SessionMe } from "../src/lib/session";
import { AppShell } from "../src/components/shell/AppShell";
import CadastrosPage from "../src/app/(app)/cadastros/page";

const sessao: SessionMe = {
  id: "u-zz",
  nome: "ZZTESTE Engenheira",
  email: "zzteste@example.com",
  perfil: "ENGENHEIRO",
  estabelecimentoId: "e-zz",
  estabelecimentoNome: "ZZTESTE Unidade",
  estabelecimentos: [],
  permissoesModulos: {
    dashboard: 3,
    equipamentos: 3,
    os: 3,
    laudos: 3,
    estoque: 3,
    contratos: 3,
    pessoas: 3,
    financeiro: 3,
    auditorias: 3,
    estrategico: 3,
    portal: 3,
    config: 3,
  },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

const fabricante = { id: "fab-zz", nome: "ZZTESTE Fabricante", _count: { modelos: 1, equipamentos: 0 } };

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
}

const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes("/session/me")) return json(sessao);
  if (url.includes("/dashboard/padroes")) return json({ itens: [], diasAlerta: 60 });
  if (url.includes("/dashboard/")) return json([]);
  if (url.includes("/fabricantes")) return json([fabricante]);
  if (url.includes("/modelos")) return json([]);
  if (url.includes("/pessoas/")) return json([]);
  return json([]);
};

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
window.matchMedia = ((query: string) => ({
  matches: false,
  media: query,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
  dispatchEvent() {
    return false;
  },
})) as unknown as typeof window.matchMedia;

let go: (href: string) => void = () => {};
let root: Root | null = null;
let host: HTMLDivElement | null = null;
const chavesDuplicadas: string[] = [];
const consoleOriginal = console.error;

function Harness() {
  const [href, setHref] = useState("/cadastros");
  go = setHref;
  const url = new URL(href, "http://localhost");
  const router = {
    back() {},
    forward() {},
    refresh() {},
    prefetch() {},
    push(next: string) {
      setHref(next);
    },
    replace(next: string) {
      setHref(next);
    },
  };
  return (
    <AppRouterContext.Provider value={router as never}>
      <PathnameContext.Provider value={url.pathname}>
        <SearchParamsContext.Provider value={url.searchParams}>
          <AppShell>{url.pathname.startsWith("/cadastros") ? <CadastrosPage /> : null}</AppShell>
        </SearchParamsContext.Provider>
      </PathnameContext.Provider>
    </AppRouterContext.Provider>
  );
}

async function esperar(pronto: () => boolean) {
  for (let i = 0; i < 50; i++) {
    if (pronto()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
  assert.fail("tempo esgotado");
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
  console.error = consoleOriginal;
  globalThis.fetch = fetchOriginal;
});

test("troca de tela depois de consultar fabricante ZZTESTE fica em /pessoas", async () => {
  localStorage.setItem("aion_token", "zzteste-token");
  localStorage.setItem("aion_force_desktop", "1");
  localStorage.setItem("bbec.ws.restaurar", "nao");
  console.error = (...args: unknown[]) => {
    const msg = args.map((item) => String(item)).join(" ");
    if (msg.includes("same key")) chavesDuplicadas.push(msg);
  };

  const { useWorkspaceStore } = await import("../src/store/windows");
  const { createState, resetIds } = await import("../src/store/workspace-logic.mjs");
  resetIds();
  useWorkspaceStore.setState(createState());

  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<Harness />);
  });

  await esperar(() => (document.body.textContent ?? "").includes("ZZTESTE Fabricante"));
  const linha = document.getElementById("cad-row-fab-zz");
  assert.ok(linha);
  await userEvent.dblClick(linha);
  await esperar(() => (document.body.textContent ?? "").includes("Consultar — ZZTESTE Fabricante"));

  await act(async () => {
    go("/cadastros?tab=modelos");
  });
  await esperar(() => document.querySelector('[data-ws-pane="/cadastros?tab=modelos"][data-active="true"]') != null);

  await act(async () => {
    go("/pessoas");
  });
  await esperar(() => document.querySelector('[data-ws-pane="/pessoas"][data-active="true"]') != null);

  const modelos = useWorkspaceStore.getState().tabs.find((t) => t.key === "/cadastros?tab=modelos");
  assert.ok(modelos);
  await act(async () => {
    useWorkspaceStore.setState({ activeTabId: modelos.id });
  });

  const ativo = document.querySelector('[data-ws-pane][data-active="true"]');
  assert.equal(ativo?.getAttribute("data-ws-pane"), "/pessoas");
  const selecionadas = document.querySelectorAll('[role="tab"][aria-selected="true"]');
  assert.equal(selecionadas.length, 1);
  assert.equal(chavesDuplicadas.length, 0);

  const { tabKey } = await import("../src/components/ws/route-meta");
  const registro = tabKey("/cadastros", "tab=fabricantes&id=fab-zz");
  assert.notEqual(registro, tabKey("/cadastros", "tab=fabricantes"));
  assert.notEqual(registro, tabKey("/cadastros", "tab=modelos"));
  assert.equal(useWorkspaceStore.getState().tabs.some((t) => t.key === registro), true);
});
