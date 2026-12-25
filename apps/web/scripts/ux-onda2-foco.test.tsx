import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { firstEditableField, focusIntoWindow } from "../src/components/shell/window-focus";

afterEach(() => {
  document.body.innerHTML = "";
});

test("N16: firstEditableField ignora chrome e encontra input", () => {
  document.body.innerHTML = `
    <div id="win">
      <div data-bb-chrome=""><input id="chrome" /></div>
      <input type="hidden" id="hid" />
      <input id="primeiro" value="ZZTESTE" />
      <input id="segundo" />
    </div>
  `;
  const root = document.getElementById("win");
  const first = firstEditableField(root);
  assert.equal(first?.id, "primeiro");
});

test("N16: focusIntoWindow em consultar foca o título", async () => {
  document.body.innerHTML = `
    <div id="win">
      <strong id="titulo" tabindex="-1">Equipamento ZZTESTE</strong>
      <input id="campo" />
    </div>
  `;
  const root = document.getElementById("win");
  const title = document.getElementById("titulo");
  focusIntoWindow(root, "consultar", title);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(document.activeElement?.id, "titulo");
});

test("N16: focusIntoWindow em alterar foca o primeiro campo", async () => {
  document.body.innerHTML = `
    <div id="win">
      <strong id="titulo" tabindex="-1">Novo Laudo</strong>
      <input id="campo" />
    </div>
  `;
  const root = document.getElementById("win");
  const title = document.getElementById("titulo");
  focusIntoWindow(root, "alterar", title);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(document.activeElement?.id, "campo");
});
