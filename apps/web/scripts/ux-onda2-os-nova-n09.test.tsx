import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import NovaOsPage from "../src/app/(app)/os/nova/page";
import { SessionProvider, type SessionMe } from "../src/lib/session";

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
  email: "engenheiro@aion.local",
  perfil: "ENGENHEIRO",
  estabelecimentoId: "e1",
  estabelecimentoNome: "ZZTESTE",
  estabelecimentos: [],
  permissoesModulos: { os: 3, equipamentos: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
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

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("N09 QA: /os/nova com TAG vazia foca o campo e liga aria ao alerta", async () => {
  const user = userEvent.setup();
  globalThis.fetch = async (input: RequestInfo | URL) => {
    const url = String(input);
    if (/\/os\/responsaveis/.test(url)) return json([]);
    if (/\/estoque\/itens/.test(url)) return json({ items: [] });
    return json({ message: "não deveria chamar API" }, 500);
  };

  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <AppRouterContext.Provider value={router as never}>
        <SessionProvider value={sessao}>
          <NovaOsPage />
        </SessionProvider>
      </AppRouterContext.Provider>,
    );
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30));
  });

  const submit = [...host.querySelectorAll("button")].find((b) => /Abrir OS/.test(b.textContent ?? ""));
  assert.ok(submit);
  await user.click(submit!);
  await act(async () => {
    await new Promise((r) => setTimeout(r, 40));
  });

  const tag = host.querySelector("#os-nova-tag") as HTMLInputElement;
  const alerta = host.querySelector("#os-nova-erro");
  assert.ok(tag, "campo TAG");
  assert.ok(alerta, "mensagem de erro");
  assert.equal(alerta?.getAttribute("role"), "alert");
  assert.match(alerta?.textContent ?? "", /TAG|equipamento/i);
  assert.equal(tag.getAttribute("aria-invalid"), "true");
  assert.equal(tag.getAttribute("aria-describedby"), "os-nova-erro");
  assert.equal(document.activeElement, tag);
});
