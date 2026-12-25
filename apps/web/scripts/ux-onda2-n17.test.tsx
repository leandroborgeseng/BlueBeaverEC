import "./register-dom.ts";
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import userEvent from "@testing-library/user-event";
import { BbMultiSelect } from "../src/components/ws/BbMultiSelect";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

afterEach(() => {
  if (root && host) {
    act(() => root!.unmount());
    host.remove();
  }
  root = null;
  host = null;
});

function mount(ui: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

function Harness() {
  const [value, setValue] = useState<string[]>(["a"]);
  return (
    <BbMultiSelect
      ariaLabel="Participantes"
      label="participantes"
      value={value}
      onChange={setValue}
      options={[
        { value: "a", label: "Ana ZZTESTE" },
        { value: "b", label: "Bruno ZZTESTE" },
        { value: "c", label: "Carla ZZTESTE" },
        { value: "d", label: "Diego ZZTESTE" },
        { value: "e", label: "Elena ZZTESTE" },
        { value: "f", label: "Fabio ZZTESTE" },
        { value: "g", label: "Gina ZZTESTE" },
      ]}
    />
  );
}

test("N17: chips visíveis, lista com ≥6 opções, teclado sem Ctrl", async () => {
  const user = userEvent.setup();
  const el = mount(<Harness />);
  assert.match(el.textContent ?? "", /1 participante(?!s)/);
  assert.ok(el.querySelector(".bb-chip"));

  await user.click(el.querySelector(".bb-multiselect-trigger")!);
  const opts = el.querySelectorAll(".bb-multiselect-opt");
  assert.ok(opts.length >= 6);

  const second = el.querySelectorAll<HTMLInputElement>(".bb-multiselect-opt input[type=checkbox]")[1]!;
  await user.click(second);
  assert.match(el.textContent ?? "", /2 participantes/);

  const remove = el.querySelector<HTMLButtonElement>(".bb-chip-x")!;
  await user.click(remove);
  assert.match(el.textContent ?? "", /1 participante(?!s)/);

  // Escape fecha a lista
  const search = el.querySelector<HTMLInputElement>(".bb-multiselect-panel input.bb-field")!;
  search.focus();
  await user.keyboard("{Escape}");
  assert.equal(el.querySelector(".bb-multiselect-panel"), null);
  // chips permanecem após fechar
  assert.ok(el.querySelector(".bb-chip"));
});
