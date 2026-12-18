import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { EquipLookup } from "../src/components/ws/EquipLookup";

const fetchOriginal = globalThis.fetch;

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "content-type": "application/json" } });
}

function Caixa() {
  const [codigo, setCodigo] = useState("");
  return <EquipLookup codigo={codigo} onCodigo={(valor) => setCodigo(valor)} />;
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function montar() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(<Caixa />);
  });
}

function lupa() {
  const botao = document.querySelector("button.bb-lookup-lupa");
  assert.ok(botao);
  return botao;
}

function lupaVisivel() {
  const botao = lupa();
  const svg = botao.querySelector("svg");
  assert.ok(svg, "a lupa SVG deve estar no botão");
  assert.equal(svg.getAttribute("width"), "16");
  assert.equal(svg.getAttribute("height"), "16");
  assert.equal(botao.textContent?.includes("…"), false);
}

afterEach(async () => {
  globalThis.fetch = fetchOriginal;
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
  localStorage.clear();
});

test("selecionar uma TAG mantém a lupa SVG e encerra a busca", async () => {
  let pendente: (() => void) | null = null;
  globalThis.fetch = () =>
    new Promise((resolve) => {
      pendente = () =>
        resolve(
          json({
            items: [{ id: "eq-zz", tag: "ZZ-0001", nome: "ZZTESTE Ventilador" }],
          }),
        );
    });

  await montar();
  const codigo = document.querySelector<HTMLInputElement>('input[aria-label="Código do equipamento"]');
  assert.ok(codigo);
  await userEvent.setup({ delay: null }).type(codigo, "ZZ");
  lupaVisivel();

  await act(async () => {
    await new Promise((r) => setTimeout(r, 300));
  });
  assert.equal(document.querySelector(".bb-lookup")?.getAttribute("aria-busy"), "true");
  lupaVisivel();

  await act(async () => {
    pendente?.();
    await new Promise((r) => setTimeout(r, 20));
  });
  const opcao = document.querySelector<HTMLElement>('[role="option"]');
  assert.ok(opcao);
  await act(async () => {
    opcao.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true }));
  });

  assert.equal(codigo.value, "ZZ-0001");
  assert.notEqual(document.querySelector(".bb-lookup")?.getAttribute("aria-busy"), "true");
  lupaVisivel();
});
