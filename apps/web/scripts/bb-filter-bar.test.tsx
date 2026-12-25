import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BbFilterActions, BbFilterBar, BbFilterField } from "../src/components/ws/BbFilterBar";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  host?.remove();
  root = null;
  host = null;
});

test("BbFilterBar monta grade com labels acima e ações alinhadas", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbFilterBar aria-label="Filtros de teste">
        <BbFilterField label="Equipamento" htmlFor="f-eq" span={4}>
          <input id="f-eq" className="bb-field" />
        </BbFilterField>
        <BbFilterField label="até" span={2}>
          <input aria-label="até" className="bb-field" />
        </BbFilterField>
        <BbFilterActions>
          <button type="button" className="bb-btn is-primary">
            Procurar
          </button>
        </BbFilterActions>
      </BbFilterBar>,
    );
  });

  const bar = document.querySelector(".bb-filter-bar");
  assert.ok(bar);
  assert.equal(bar?.getAttribute("role"), "search");
  assert.equal(bar?.getAttribute("aria-label"), "Filtros de teste");
  assert.ok(document.querySelector(".bb-filter-grid"));
  assert.equal(document.querySelector('label[for="f-eq"]')?.textContent, "Equipamento");
  assert.ok(document.querySelector(".bb-filter-actions .bb-btn.is-primary"));
});
