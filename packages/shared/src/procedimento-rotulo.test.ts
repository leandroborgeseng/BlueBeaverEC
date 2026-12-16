import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rotuloVersaoProcedimento } from "./procedimento-arvore";

describe("rótulo de versão do procedimento", () => {
  it("formata rascunho, publicação e arquivo", () => {
    assert.equal(rotuloVersaoProcedimento({ versao: 3, status: "RASCUNHO" }), "v3.0 (NÃO PUBLICADO)");
    assert.equal(rotuloVersaoProcedimento({ versao: 1, status: "PUBLICADO", publicadoEm: "2026-03-04" }), "v1.0 (PUBLICAÇÃO: 04/03/2026)");
    assert.equal(rotuloVersaoProcedimento({ versao: 1, status: "ARQUIVADO" }), "v1.0 (ARQUIVADO)");
  });
});
