import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { BbDate, exibicaoParaIso, isoParaExibicao, mascararData } from "../src/components/ws/BbDate";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function montar(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  return act(async () => {
    root?.render(node);
  });
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
});

test("máscara DD/MM/AAAA e mês MM/AAAA viram ISO", () => {
  assert.equal(mascararData("05012027"), "05/01/2027");
  assert.equal(isoParaExibicao("2027-01-05"), "05/01/2027");
  assert.equal(exibicaoParaIso("05/01/2027"), "2027-01-05");
  assert.equal(exibicaoParaIso("32/01/2027"), null);
  assert.equal(mascararData("022027", "month"), "02/2027");
  assert.equal(exibicaoParaIso("02/2027", "month"), "2027-02");
  assert.equal(isoParaExibicao("2027-02", "month"), "02/2027");
  assert.equal(exibicaoParaIso("13/2027", "month"), null);
});

test("digitar 05/01/2027 mostra DD/MM/AAAA e emite ISO", async () => {
  const emitidos: string[] = [];
  await montar(<BbDate aria-label="Data de teste" name="data" onChange={(iso) => emitidos.push(iso)} />);
  const campo = document.querySelector<HTMLInputElement>('input[aria-label="Data de teste"]');
  assert.ok(campo);
  await userEvent.type(campo, "05012027");
  assert.equal(campo.value, "05/01/2027");
  assert.equal(emitidos.at(-1), "2027-01-05");
  assert.equal(document.querySelector<HTMLInputElement>('input[type="hidden"][name="data"]')?.value, "2027-01-05");
});

test("data inválida não emite ISO", async () => {
  const emitidos: string[] = [];
  await montar(<BbDate aria-label="Data inválida" onChange={(iso) => emitidos.push(iso)} />);
  const campo = document.querySelector<HTMLInputElement>('input[aria-label="Data inválida"]');
  assert.ok(campo);
  await userEvent.type(campo, "32012027");
  assert.equal(campo.value, "32/01/2027");
  assert.equal(emitidos.length, 0);
});

test("mês MM/AAAA emite AAAA-MM", async () => {
  const emitidos: string[] = [];
  await montar(<BbDate aria-label="Mês de teste" mode="month" onChange={(iso) => emitidos.push(iso)} />);
  const campo = document.querySelector<HTMLInputElement>('input[aria-label="Mês de teste"]');
  assert.ok(campo);
  await userEvent.type(campo, "022027");
  assert.equal(campo.value, "02/2027");
  assert.equal(emitidos.at(-1), "2027-02");
});
