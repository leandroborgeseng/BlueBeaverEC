import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BbDate } from "../src/components/ws/BbDate";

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

test("N15: BbDate ignora borda/fundo/altura no style do contêiner", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbDate
        aria-label="Data N15"
        style={{
          width: 140,
          border: "3px solid red",
          background: "yellow",
          height: 80,
          borderRadius: 20,
        }}
      />,
    );
  });
  const wrap = document.querySelector<HTMLElement>(".bb-date");
  assert.ok(wrap);
  assert.equal(wrap.style.border, "");
  assert.equal(wrap.style.background, "");
  assert.equal(wrap.style.height, "");
  assert.equal(wrap.style.width, "140px");
  assert.ok(document.querySelector(".bb-date-input.bb-field"));
});

test("N14: CSS de botão perigo contornado e sem largura total no desktop", () => {
  assert.match(css, /\.bb-btn\.is-danger-outline\s*\{/);
  assert.match(css, /@media\s*\(min-width:\s*768px\)[\s\S]*\.bb-btn/);
  assert.match(css, /--bb-btn-min-w/);
});
