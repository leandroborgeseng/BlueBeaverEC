import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ERRO_TIPO_LAUDO_DESCONHECIDO, resolverTituloDocumentoOficial } from "./procedimento-arvore";

describe("resolverTituloDocumentoOficial", () => {
  it("sem tipoDocumento ou LAUDO → relatório pelo tipo de laudo", () => {
    const casos: Array<[string, string, string]> = [
      ["PREVENTIVA", "RELATÓRIO DE MANUTENÇÃO PREVENTIVA", "relatorio-manutencao-preventiva"],
      ["TSE", "RELATÓRIO DE SEGURANÇA ELÉTRICA", "relatorio-seguranca-eletrica"],
      ["CALIBRACAO", "RELATÓRIO DE CALIBRAÇÃO", "relatorio-calibracao"],
      ["QUALIFICACAO", "RELATÓRIO DE QUALIFICAÇÃO", "relatorio-qualificacao"],
      ["RECEBIMENTO", "RELATÓRIO DE RECEBIMENTO", "relatorio-recebimento"],
    ];
    for (const [tipo, titulo, filenamePrefix] of casos) {
      assert.deepEqual(resolverTituloDocumentoOficial(null, tipo), { titulo, filenamePrefix });
      assert.deepEqual(resolverTituloDocumentoOficial(undefined, tipo), { titulo, filenamePrefix });
      assert.deepEqual(resolverTituloDocumentoOficial("LAUDO", tipo), { titulo, filenamePrefix });
    }
  });

  it("CERTIFICADO → título de certificado; CERTIFICADO DE CALIBRAÇÃO só para CALIBRACAO", () => {
    const casos: Array<[string, string, string]> = [
      ["CALIBRACAO", "CERTIFICADO DE CALIBRAÇÃO", "certificado-calibracao"],
      ["TSE", "TESTE DE SEGURANÇA ELÉTRICA - IEC 62353", "certificado-seguranca-eletrica"],
      ["PREVENTIVA", "CERTIFICADO DE MANUTENÇÃO PREVENTIVA", "certificado-manutencao-preventiva"],
      ["QUALIFICACAO", "CERTIFICADO DE QUALIFICAÇÃO", "certificado-qualificacao"],
      ["RECEBIMENTO", "CERTIFICADO DE RECEBIMENTO", "certificado-recebimento"],
    ];
    for (const [tipo, titulo, filenamePrefix] of casos) {
      assert.deepEqual(resolverTituloDocumentoOficial("CERTIFICADO", tipo), { titulo, filenamePrefix });
    }
    for (const doc of [null, "LAUDO", "CERTIFICADO"] as const) {
      for (const tipo of ["PREVENTIVA", "TSE", "QUALIFICACAO", "RECEBIMENTO"]) {
        assert.notEqual(resolverTituloDocumentoOficial(doc, tipo).titulo, "CERTIFICADO DE CALIBRAÇÃO");
      }
    }
  });

  it("tituloImpresso sobrepõe o título (maiúsculas), mas o arquivo segue o tipo", () => {
    assert.deepEqual(resolverTituloDocumentoOficial("CERTIFICADO", "TSE", { tituloImpresso: "  certificado tse hef " }), {
      titulo: "CERTIFICADO TSE HEF",
      filenamePrefix: "certificado-seguranca-eletrica",
    });
    assert.equal(resolverTituloDocumentoOficial(null, "PREVENTIVA", { tituloImpresso: "   " }).titulo, "RELATÓRIO DE MANUTENÇÃO PREVENTIVA");
  });

  it("tipo desconhecido ou ausente lança erro em português", () => {
    for (const tipo of ["", null, undefined, "OUTRO"]) {
      assert.throws(() => resolverTituloDocumentoOficial(null, tipo), { message: ERRO_TIPO_LAUDO_DESCONHECIDO });
    }
    assert.throws(() => resolverTituloDocumentoOficial("CERTIFICADO", "OUTRO"), { message: ERRO_TIPO_LAUDO_DESCONHECIDO });
    assert.equal(ERRO_TIPO_LAUDO_DESCONHECIDO, "Tipo de laudo desconhecido ou ausente; não é possível emitir o documento.");
  });
});
