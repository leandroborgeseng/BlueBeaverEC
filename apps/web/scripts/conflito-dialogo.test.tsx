import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DialogoVeil } from "../src/components/ws/DialogoVeil";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
  document.body.querySelectorAll(".bb-dialog-veil").forEach((el) => el.remove());
});

test("diálogo de conflito fica fora da área rolável da janela", async () => {
  host = document.createElement("div");
  host.className = "bb-win-body";
  Object.assign(host.style, { overflow: "auto", height: "120px", position: "relative" });
  const alto = document.createElement("div");
  alto.style.height = "800px";
  host.appendChild(alto);
  document.body.appendChild(host);
  host.scrollTop = 400;

  root = createRoot(alto);
  await act(async () => {
    root?.render(
      <DialogoVeil labelledBy="eq-conflito">
        <div className="bb-dialog">
          <h2 id="eq-conflito">Este registro foi alterado por ZZTESTE</h2>
          <div className="bb-dialog-actions">
            <button type="button">Recarregar</button>
            <button type="button">Ver diferenças</button>
            <button type="button">Manter as minhas e salvar</button>
          </div>
        </div>
      </DialogoVeil>,
    );
  });

  const veil = document.querySelector(".bb-dialog-veil.is-fixed");
  assert.ok(veil, "o véu fixo não foi renderizado");
  assert.equal(veil.parentElement, document.body);
  assert.equal(host.contains(veil), false);
  assert.equal(veil.getAttribute("role"), "dialog");
  const texto = veil.textContent ?? "";
  assert.match(texto, /Recarregar/);
  assert.match(texto, /Ver diferenças/);
  assert.match(texto, /Manter as minhas e salvar/);
});
