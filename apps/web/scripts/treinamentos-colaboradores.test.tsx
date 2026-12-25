import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { SessionMe } from "../src/lib/session";

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
};

const sessao: SessionMe = {
  id: "u-zz",
  nome: "ZZTESTE Engenheira",
  email: "zzteste@aion.local",
  perfil: "ENGENHEIRO",
  estabelecimentoId: "e-zz",
  estabelecimentoNome: "ZZTESTE Unidade",
  estabelecimentos: [],
  permissoesModulos: { auditorias: 3, pessoas: 3, equipamentos: 3 },
  permissoes: { editarCadastros: true, alterarStatusOS: true, verValoresFinanceiros: false },
};

const treino = {
  id: "t-zz",
  codigo: "TRE-ZZTESTE-01",
  tema: "ZZTESTE Uso seguro de bombas",
  tipo: "INICIAL",
  instrutorNome: "ZZTESTE Instrutor",
  data: "2026-12-01T00:00:00.000Z",
  equipamentos: [],
  participantes: [],
  evidencias: [],
};
const colab = { id: "c-zz", nome: "ZZTESTE Colaborador", matricula: "ZZ001" };

const calls: string[] = [];
let colabsFalham = true;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  calls.push(url);
  if (url.includes("/colaboradores")) {
    return colabsFalham ? json({ message: "Erro interno" }, 500) : json([colab]);
  }
  if (url.includes("/qualidade/treinamentos")) return json([treino]);
  if (url.includes("/equipamentos")) return json({ items: [] });
  return json([]);
};

let SessionProvider: typeof import("../src/lib/session").SessionProvider;
let TreinamentosPage: typeof import("../src/app/(app)/qualidade/treinamentos/page").default;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function mount() {
  SessionProvider ??= (await import("../src/lib/session")).SessionProvider;
  TreinamentosPage ??= (await import("../src/app/(app)/qualidade/treinamentos/page")).default;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <AppRouterContext.Provider value={router as never}>
        <PathnameContext.Provider value="/qualidade/treinamentos">
          <SessionProvider value={sessao}>
            <TreinamentosPage />
          </SessionProvider>
        </PathnameContext.Provider>
      </AppRouterContext.Provider>,
    );
  });
}

async function esperar<T>(fn: () => T | null | undefined | false): Promise<T> {
  for (let i = 0; i < 40; i++) {
    const v = fn();
    if (v) return v;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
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
});

test("colaboradores 500 mantém a lista, mostra alerta e Tentar de novo recarrega só colaboradores", async () => {
  calls.length = 0;
  colabsFalham = true;
  await mount();

  const alerta = await esperar(() =>
    [...document.querySelectorAll('[role="alert"]')].find((el) =>
      el.textContent?.includes("Não foi possível carregar os colaboradores."),
    ),
  );
  assert.ok(alerta);
  assert.ok(document.body.textContent?.includes("TRE-ZZTESTE-01"), "lista de treinamentos visível");
  assert.ok(!document.body.textContent?.includes("Erro interno"), "falha de colaboradores não vira erro da lista");

  assert.ok(calls.some((u) => u.includes("/pessoas/colaboradores")));
  assert.ok(!calls.some((u) => u.includes("/cadastros/colaboradores")), "não chama /cadastros/colaboradores");

  const botao = [...alerta.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Tentar de novo");
  assert.ok(botao, "botão Tentar de novo");

  colabsFalham = false;
  const antes = calls.length;
  await userEvent.setup().click(botao);
  await esperar(() => !document.body.textContent?.includes("Não foi possível carregar os colaboradores."));

  const novas = calls.slice(antes);
  assert.deepEqual(
    novas.map((u) => u.replace(/^.*\/api/, "")),
    ["/pessoas/colaboradores"],
  );
  assert.ok(document.body.textContent?.includes("TRE-ZZTESTE-01"));
  // N17: participantes usam BbMultiSelect (não <select multiple>).
  const trigger = document.querySelector('.bb-multiselect-trigger[aria-label="Participantes"]') as HTMLButtonElement | null;
  assert.ok(trigger, "BbMultiSelect de participantes");
  await userEvent.setup().click(trigger);
  const opcao = await esperar(() =>
    [...document.querySelectorAll(".bb-multiselect-opt")].find((o) => o.textContent?.includes("ZZTESTE Colaborador")),
  );
  assert.ok(opcao);
});

test("falha da lista de treinamentos continua aparecendo", async () => {
  calls.length = 0;
  colabsFalham = false;
  const fetchAnterior = globalThis.fetch;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (/\/qualidade\/treinamentos$/.test(url)) return json({ message: "ZZTESTE lista indisponível" }, 500);
    return fetchAnterior(input, init);
  };
  try {
    await mount();
    await esperar(() => document.body.textContent?.includes("ZZTESTE lista indisponível"));
  } finally {
    globalThis.fetch = fetchAnterior;
  }
});
