import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BbTabs } from "../src/components/ws/BbTabs";
import { BbSegmented } from "../src/components/ws/BbSegmented";
import { BbFilterActions, BbFilterBar, BbFilterField } from "../src/components/ws/BbFilterBar";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(rootDir, "src/styles/workspace.css"), "utf8");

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

test("N22: BbTabs sublinhada com role tablist/tab", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  let atual = "a";
  await act(async () => {
    root?.render(
      <BbTabs
        items={[
          { id: "a", label: "Geral" },
          { id: "b", label: "Itens" },
        ]}
        value={atual}
        onChange={(id) => {
          atual = id;
        }}
      />,
    );
  });
  const list = document.querySelector('[role="tablist"]');
  assert.ok(list?.classList.contains("bb-underlined-tabs"));
  assert.equal(document.querySelectorAll('[role="tab"]').length, 2);
  assert.ok(document.querySelector(".bb-underlined-tab.is-on"));
});

test("N22: BbSegmented muda visão do mesmo conteúdo", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbSegmented
        items={[
          { id: "lista", label: "Lista" },
          { id: "kanban", label: "Kanban" },
        ]}
        value="lista"
        onChange={() => {}}
      />,
    );
  });
  assert.ok(document.querySelector(".bb-segmented"));
  assert.ok(document.querySelector('.bb-segment.is-on[aria-pressed="true"]'));
});

test("N23/N24: barra de filtros com Filtrar/Limpar e labels acima", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbFilterBar>
        <BbFilterField label="Setor" htmlFor="f-setor" span={3}>
          <input id="f-setor" className="bb-field" />
        </BbFilterField>
        <BbFilterActions>
          <button type="button" className="bb-btn is-primary">
            Filtrar
          </button>
          <button type="button" className="bb-btn">
            Limpar
          </button>
        </BbFilterActions>
      </BbFilterBar>,
    );
  });
  const label = document.querySelector('label[for="f-setor"]');
  assert.equal(label?.textContent, "Setor");
  assert.ok(!label?.textContent?.endsWith(":"));
  assert.ok(host?.textContent?.includes("Filtrar"));
  assert.ok(host?.textContent?.includes("Limpar"));
  assert.match(css, /\.bb-underlined-tabs/);
  assert.match(css, /\.bb-segmented/);
  assert.match(css, /--bb-label-gap/);
});
