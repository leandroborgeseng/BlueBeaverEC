import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import type { SessionMe } from "../src/lib/session";
import { SessionProvider } from "../src/lib/session";
import { CadastrosScreen, esquecerConsultasNaMemoria, pedirConsulta, resetConsultasFechadas } from "../src/components/screens/CadastrosScreen";

const sessao: SessionMe = {
  id: "u-zz",
  nome: "ZZTESTE Engenheira",
  email: "zzteste@aion.local",
  perfil: "ENGENHEIRO",
  estabelecimentoId: "e-zz",
  estabelecimentoNome: "ZZTESTE Unidade",
  estabelecimentos: [],
  permissoesModulos: { equipamentos: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

const fabricante = { id: "fab-zz", nome: "ZZTESTE Fabricante", _count: { modelos: 0, equipamentos: 0 } };

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
}

const fetchOriginal = globalThis.fetch;

function mockFetch() {
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/fabricantes")) return json([fabricante]);
    return json([]);
  };
}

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

function tela() {
  return (
    <AppRouterContext.Provider value={router as never}>
      <SessionProvider value={sessao}>
        <CadastrosScreen tab="fabricantes" abaKey="/cadastros?tab=fabricantes&id=fab-zz" registroId="fab-zz" />
      </SessionProvider>
    </AppRouterContext.Provider>
  );
}

async function montar() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(tela());
  });
}

async function esperar(pronto: () => boolean) {
  for (let i = 0; i < 40; i++) {
    if (pronto()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
  assert.fail(document.body.textContent ?? "tempo esgotado");
}

function tituloConsultar() {
  return (document.body.textContent ?? "").includes("Consultar —");
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
  resetConsultasFechadas();
  globalThis.fetch = fetchOriginal;
});

test("Consultar fecha com Esc e não reabre ao voltar à aba, mesmo sem a memória do módulo", async () => {
  mockFetch();
  pedirConsulta("fabricantes", "fab-zz");
  await montar();
  await esperar(tituloConsultar);
  assert.match(document.body.textContent ?? "", /ZZTESTE Fabricante/);

  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  await esperar(() => !tituloConsultar());

  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  esquecerConsultasNaMemoria();
  await montar();
  await act(async () => {
    await new Promise((r) => setTimeout(r, 80));
  });
  assert.equal(tituloConsultar(), false, "o modal reabriu só porque a rota ainda tem o id");

  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  pedirConsulta("fabricantes", "fab-zz");
  await montar();
  await esperar(tituloConsultar);
});
