import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import type { SessionMe } from "../src/lib/session";

const router = { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} };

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

type Modo = "pendente" | "erro" | "ok";

/** Endpoint principal da tela controlado pelo teste; o resto responde vazio com sucesso. */
const mock: { primario: RegExp; modo: Modo; vazio: unknown; outros: (url: string) => unknown } = {
  primario: /^$/,
  modo: "ok",
  vazio: [],
  outros: () => [],
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

globalThis.fetch = async (input: RequestInfo | URL) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
  if (mock.primario.test(url)) {
    if (mock.modo === "pendente") return new Promise<Response>(() => {});
    if (mock.modo === "erro") return json({ message: "Erro interno ZZTESTE" }, 500);
    return json(mock.vazio);
  }
  return json(mock.outros(url));
};

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Object.defineProperty(globalThis, "ResizeObserver", { value: ResizeObserverStub, configurable: true });

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  document.body.innerHTML = "";
  localStorage.clear();
});

async function mount(node: React.ReactNode, pathname = "/") {
  const { SessionProvider } = await import("../src/lib/session");
  const { useWorkspaceStore } = await import("../src/store/windows");
  const { createState, resetIds } = await import("../src/store/workspace-logic.mjs");
  resetIds();
  useWorkspaceStore.setState(createState());
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <AppRouterContext.Provider value={router as never}>
        <PathnameContext.Provider value={pathname}>
          <SearchParamsContext.Provider value={new URLSearchParams() as never}>
            <SessionProvider value={sessao}>{node}</SessionProvider>
          </SearchParamsContext.Provider>
        </PathnameContext.Provider>
      </AppRouterContext.Provider>,
    );
  });
}

async function esperar(cond: () => boolean, msg: string) {
  for (let i = 0; i < 80; i++) {
    if (cond()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
  }
  throw new Error(`não aconteceu: ${msg}\n${document.body.textContent?.slice(0, 600)}`);
}

async function aguardar(ms: number) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

const texto = () => document.body.textContent ?? "";
const alerta = () => document.querySelector('[role="alert"]');
const vazioVisivel = (c: Caso) => Boolean(document.querySelector(".bb-empty")) || texto().includes(c.textoVazio);

type Caso = {
  nome: string;
  carregar: () => Promise<React.ComponentType>;
  pathname: string;
  primario: RegExp;
  vazio: unknown;
  outros?: (url: string) => unknown;
  textoErro: RegExp;
  textoVazio: string;
  /** Contadores que precisam virar "—" enquanto carrega ou após erro. */
  contadores?: RegExp[];
  semNumero?: () => string | null;
};

const kpisVazios = {
  equipamentosAtivos: 0,
  osAbertas: 0,
  osSemResponsavel: 0,
  equipamentosParados: 0,
  osSlaEstourado: 0,
  mttrMedioHoras: null,
  disponibilidadePct: null,
};

function cardKpi(label: string) {
  const els = [...document.querySelectorAll("div")].filter((d) => d.textContent?.includes(label));
  els.sort((a, b) => (a.textContent?.length ?? 0) - (b.textContent?.length ?? 0));
  return els.find((d) => (d.textContent?.length ?? 0) > label.length)?.textContent ?? null;
}

const casos: Caso[] = [
  {
    nome: "Quadro de Processos",
    carregar: async () => (await import("../src/app/(app)/os/quadro-processos/page")).default,
    pathname: "/os/quadro-processos",
    primario: /\/os\/quadro-processos/,
    vazio: {},
    textoErro: /Não foi possível carregar o quadro de OS/,
    textoVazio: "Nenhuma OS no quadro.",
  },
  {
    nome: "Lista de OS",
    carregar: async () => (await import("../src/components/screens/OsListaScreen")).default,
    pathname: "/os",
    primario: /\/api\/os\?/,
    vazio: { items: [], total: 0, page: 1, pageSize: 20 },
    textoErro: /Não foi possível carregar as OS/,
    textoVazio: "Nenhum registro encontrado.",
    contadores: [/— registro\(s\)/, /— resultado\(s\)/, /— abertas/, /— atrasadas/],
  },
  {
    nome: "Certificados",
    carregar: async () => (await import("../src/app/(app)/certificados/page")).default,
    pathname: "/certificados",
    primario: /\/certificados\?/,
    vazio: [],
    textoErro: /Não foi possível carregar os certificados/,
    textoVazio: "Nenhum relatório de serviço neste filtro.",
    contadores: [/— vencidos/, /— a vencer/],
  },
  {
    nome: "Equipamentos",
    carregar: async () => (await import("../src/components/screens/EquipamentosScreen")).default,
    pathname: "/equipamentos",
    primario: /\/api\/equipamentos\?/,
    vazio: { items: [], total: 0, page: 1, pageSize: 100 },
    textoErro: /Não foi possível carregar os equipamentos/,
    textoVazio: "Nenhum registro encontrado.",
    contadores: [/Exibindo — de — registros/],
  },
  {
    nome: "Planos de Manutenção",
    carregar: async () => (await import("../src/components/screens/PlanosManutencaoScreen")).default,
    pathname: "/gestao/planos-manutencao",
    primario: /\/planos-manutencao\?/,
    vazio: { items: [] },
    textoErro: /Não foi possível carregar Planos de Manutenção/,
    textoVazio: "Nenhum plano com esses filtros.",
  },
  {
    nome: "Dashboard",
    carregar: async () => (await import("../src/app/(app)/dashboard/page")).default,
    pathname: "/dashboard",
    primario: /\/dashboard\/kpis/,
    vazio: kpisVazios,
    outros: (url) => (url.includes("padroes-alertas") ? { diasAlerta: 60, resumo: { vencidos: 0, aVencer: 0, semCertificado: 0, total: 0 }, itens: [] } : []),
    textoErro: /Não foi possível carregar o início/,
    textoVazio: "Nenhum registro no momento.",
    semNumero: () => cardKpi("Equipamentos ativos"),
  },
  {
    nome: "Portal · Inventário",
    carregar: async () => (await import("../src/app/(app)/portal/inventario/page")).default,
    pathname: "/portal/inventario",
    primario: /\/portal\/inventario-setor/,
    vazio: [],
    textoErro: /Não foi possível carregar o inventário do setor/,
    textoVazio: "Nenhum equipamento no inventário.",
    contadores: [/— equipamento\(s\)/],
  },
  {
    nome: "Portal · Minhas solicitações",
    carregar: async () => (await import("../src/app/(app)/portal/os-abertas/page")).default,
    pathname: "/portal/os-abertas",
    primario: /\/portal\/minhas-os/,
    vazio: [],
    textoErro: /Não foi possível carregar suas solicitações/,
    textoVazio: "Você ainda não abriu nenhum chamado.",
    contadores: [/— pedido\(s\)/],
  },
  {
    nome: "Portal · Abrir solicitação",
    carregar: async () => (await import("../src/app/(app)/portal/abrir-solicitacao/page")).default,
    pathname: "/portal/abrir-solicitacao",
    primario: /\/api\/solicitacoes/,
    vazio: [],
    textoErro: /Não foi possível carregar seus pedidos/,
    textoVazio: "Você ainda não abriu nenhum pedido.",
  },
];

function preparar(c: Caso, modo: Modo) {
  mock.primario = c.primario;
  mock.modo = modo;
  mock.vazio = c.vazio;
  mock.outros = c.outros ?? (() => []);
}

function checarSemZero(c: Caso) {
  for (const re of c.contadores ?? []) assert.match(texto(), re, `${c.nome}: contador ${re}`);
  if (c.semNumero) {
    const t = c.semNumero();
    assert.ok(t, `${c.nome}: card de contador`);
    assert.doesNotMatch(t, /\d/, `${c.nome}: contador numérico durante carga/erro: ${t}`);
  }
}

for (const c of casos) {
  test(`${c.nome}: carregando mostra skeleton e contadores "—", nunca vazio/0`, async () => {
    preparar(c, "pendente");
    const Tela = await c.carregar();
    await mount(<Tela />, c.pathname);
    await aguardar(260);
    assert.ok(document.querySelector('[aria-busy="true"]'), `${c.nome}: skeleton`);
    assert.equal(alerta(), null, `${c.nome}: sem alerta durante carga`);
    assert.equal(vazioVisivel(c), false, `${c.nome}: não mostra vazio durante carga`);
    checarSemZero(c);
  });

  test(`${c.nome}: erro 500 mostra alerta em português + Tentar de novo, e recupera`, async () => {
    preparar(c, "erro");
    const Tela = await c.carregar();
    await mount(<Tela />, c.pathname);
    await esperar(() => Boolean(alerta()), `${c.nome}: alerta`);
    const a = alerta()!;
    assert.match(a.textContent ?? "", c.textoErro);
    assert.equal(vazioVisivel(c), false, `${c.nome}: erro não pode virar "Nenhum registro"`);
    checarSemZero(c);
    const botao = [...a.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Tentar de novo");
    assert.ok(botao, `${c.nome}: botão Tentar de novo`);

    mock.modo = "ok";
    await userEvent.setup().click(botao);
    await esperar(() => texto().includes(c.textoVazio), `${c.nome}: vazio após retry`);
    assert.equal(alerta(), null, `${c.nome}: alerta some após sucesso`);
  });

  test(`${c.nome}: vazio só depois de resposta OK sem itens`, async () => {
    preparar(c, "ok");
    const Tela = await c.carregar();
    await mount(<Tela />, c.pathname);
    await esperar(() => texto().includes(c.textoVazio), `${c.nome}: texto vazio`);
    assert.equal(alerta(), null);
    assert.equal(document.querySelector('[aria-busy="true"]'), null, `${c.nome}: skeleton some`);
  });
}

test("Dashboard: falha só nos certificados de padrões não vira 'Nenhum certificado'", async () => {
  mock.primario = /\/dashboard\/padroes-alertas/;
  mock.modo = "erro";
  mock.vazio = null;
  mock.outros = (url) => (url.includes("/dashboard/kpis") ? kpisVazios : []);
  const Tela = (await import("../src/app/(app)/dashboard/page")).default;
  await mount(<Tela />, "/dashboard");
  await esperar(() => Boolean(alerta()), "alerta padrões");
  assert.match(alerta()!.textContent ?? "", /Não foi possível carregar os certificados de padrões/);
  assert.doesNotMatch(texto(), /Nenhum certificado de padrão/);
});

test("contagemOuTraco e EstadoDados", async () => {
  const { contagemOuTraco, estadoDe } = await import("../src/components/ws/tela");
  assert.equal(contagemOuTraco("loading", 0), "—");
  assert.equal(contagemOuTraco("error", 7), "—");
  assert.equal(contagemOuTraco("empty", 0), 0);
  assert.equal(contagemOuTraco("ready", 3), 3);
  assert.equal(contagemOuTraco("ok", 2), 2);
  assert.equal(estadoDe(true, null, true), "loading");
  assert.equal(estadoDe(false, "x", true), "error");
  assert.equal(estadoDe(true, "x", false), "error");
  assert.equal(estadoDe(false, null, true), "empty");
  assert.equal(estadoDe(false, null, false), "ready");
});
