import assert from "node:assert/strict";
import { test } from "node:test";
import { resolverDestinoMobile } from "../src/lib/destino-mobile";

test("N18: OS e equipamento mapeiam para mobile preservando registro", () => {
  assert.deepEqual(resolverDestinoMobile("/os"), { tipo: "mobile", href: "/mobile/os" });
  assert.deepEqual(resolverDestinoMobile("/os/42", "?x=1"), {
    tipo: "mobile",
    href: "/mobile/os/42?x=1",
  });
  assert.deepEqual(resolverDestinoMobile("/equipamentos/ZZTESTE-01"), {
    tipo: "mobile",
    href: "/mobile/equipamento/ZZTESTE-01",
  });
});

test("N18: rota sem equivalente não descarta URL", () => {
  const dest = resolverDestinoMobile("/financeiro/faturas", "?mes=1");
  assert.equal(dest.tipo, "sem-equivalente");
  if (dest.tipo === "sem-equivalente") {
    assert.equal(dest.pathname, "/financeiro/faturas");
    assert.equal(dest.search, "?mes=1");
  }
});
