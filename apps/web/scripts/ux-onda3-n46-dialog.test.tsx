import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { BbConfirmDialog, BbDialog } from "../src/components/ws/BbDialog";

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

test("N46: BbDialog com role dialog, aria-modal e rodapé padrão", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbDialog open title="Equipamento ZZTESTE — Alterar" onClose={() => {}} onConfirm={() => {}} confirmLabel="Salvar">
        <p>Corpo do formulário</p>
      </BbDialog>,
    );
  });
  const dlg = document.querySelector('[role="dialog"]');
  assert.ok(dlg);
  assert.equal(dlg?.getAttribute("aria-modal"), "true");
  assert.ok(document.querySelector(".bb-dialog-footer"));
  assert.ok(document.querySelector(".bb-dialog-actions .bb-btn.is-primary"));
  assert.match(document.body.textContent ?? "", /Cancelar/);
  assert.match(document.body.textContent ?? "", /Salvar/);
});

test("N46: confirmação de risco — ação à esquerda, Cancelar à direita", async () => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(
      <BbConfirmDialog
        open
        title="Arquivar equipamento ZZTESTE"
        message="O equipamento deixa de aparecer nas listas ativas."
        confirmLabel="Arquivar"
        danger
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );
  });
  const risk = document.querySelector(".bb-dialog-risk .bb-btn.is-danger-outline");
  assert.ok(risk);
  assert.equal(risk?.textContent?.trim(), "Arquivar");
  const actions = document.querySelector(".bb-dialog-actions");
  assert.ok(actions?.textContent?.includes("Cancelar"));
  assert.ok(!actions?.querySelector(".is-primary"));
});
