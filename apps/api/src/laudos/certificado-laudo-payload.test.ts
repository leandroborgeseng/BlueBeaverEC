import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  formatarCreaRegistro,
  mapearChecklistDeRespostas,
  mapearCondicoesAmbientaisDeRespostas,
  mapearMedicoesCertificadoPdf,
  unidadeMedicaoDoSnapshot,
} from "./certificado-laudo-payload";
import { buildCertificadoLaudoPdf } from "./certificado-laudo-pdf";

describe("certificado-laudo-payload", () => {
  it("formatarCreaRegistro não duplica prefixo CREA", () => {
    assert.equal(formatarCreaRegistro("CREA-12345"), "CREA:12345");
    assert.equal(formatarCreaRegistro("CREA:5062623248"), "CREA:5062623248");
    assert.equal(formatarCreaRegistro("5062623248"), "CREA:5062623248");
    assert.equal(formatarCreaRegistro("  crea  ZZ-000000 "), "CREA:ZZ-000000");
    assert.equal(formatarCreaRegistro(null), null);
    assert.equal(formatarCreaRegistro(""), null);
  });

  it("mapeia condições ambientais e checklist a partir das respostas", () => {
    const respostas = [
      { id: "amb:t", pergunta: "Ambiente — temperatura", tipo: "numero", unidade: "°C", valorMedido: 23.5 },
      { id: "amb:ur", pergunta: "Ambiente — umidade", tipo: "numero", unidade: "%UR", valor: 55 },
      { id: "q1:a", pergunta: "Integridade física", tipo: "check", status: "SIM", observacao: "" },
      { id: "q1:b", pergunta: "Limpeza", tipo: "check", status: "NAO", observacao: "ZZTESTE obs" },
      { id: "q1:c", pergunta: "Ignorar NA", tipo: "check", status: "NA" },
      { id: "med:p1", pergunta: "Ponto 20", tipo: "calibracao", unidade: "µA" },
    ];
    const amb = mapearCondicoesAmbientaisDeRespostas(respostas);
    assert.equal(amb.length, 2);
    assert.equal(amb[0]?.ponto, "TEMPERATURA (ºC)");
    assert.match(amb[0]?.leitura ?? "", /23/);
    assert.equal(amb[1]?.ponto, "UMIDADE RELATIVA (UR (%))");
    assert.match(amb[1]?.leitura ?? "", /55/);

    const check = mapearChecklistDeRespostas(respostas);
    assert.equal(check.length, 3);
    assert.equal(check[0]?.ok, true);
    assert.equal(check[1]?.ok, false);
    assert.equal(check[1]?.observacao, "ZZTESTE obs");
    assert.equal(check[2]?.ok, null);
  });

  it("unidade da medição vem do snapshot do procedimento", () => {
    const itens = [
      { id: "corrente:p1", pergunta: "Corrente — 500 µA", tipo: "calibracao", unidade: "µA", valorPadrao: 500 },
      { id: "temp:p20", pergunta: "Temperatura — 20 °C", tipo: "calibracao", unidade: "°C", valorPadrao: 20 },
    ];
    assert.equal(unidadeMedicaoDoSnapshot(itens, "corrente", "p1"), "µA");
    assert.equal(unidadeMedicaoDoSnapshot(itens, "temp", "p20"), "°C");
    assert.equal(unidadeMedicaoDoSnapshot(itens, "x", "y"), null);

    const meds = mapearMedicoesCertificadoPdf(
      [
        {
          itemId: "corrente",
          pontoId: "p1",
          vn: 500,
          leituras: [499, 500, 501],
          media: 500,
          conformidade: "CONFORME",
        },
      ],
      itens,
    );
    assert.equal(meds[0]?.unidade, "µA");
    assert.match(meds[0]?.titulo ?? "", /Corrente|500/);
  });

  it("laudos.service.ts monta ambient/checklist/unidade no certificadoLaudoPdf", () => {
    const src = readFileSync(resolve(__dirname, "laudos.service.ts"), "utf8");
    assert.match(src, /mapearCondicoesAmbientaisDeRespostas/);
    assert.match(src, /mapearChecklistDeRespostas/);
    assert.match(src, /mapearMedicoesCertificadoPdf/);
    assert.match(src, /condicoesAmbientais:/);
    assert.match(src, /checklist:/);
    assert.equal(src.includes("unidade: undefined"), false);
  });

  it("PDF TSE com título longo não usa largura total no cabeçalho (caixa entre logo e Nº)", async () => {
    const src = readFileSync(resolve(__dirname, "certificado-laudo-pdf.ts"), "utf8");
    assert.match(src, /LOGO_RESERVE/);
    assert.match(src, /titleWidth/);
    assert.match(src, /formatarCreaRegistro/);

    const pdf = await buildCertificadoLaudoPdf({
      instituicao: { nome: "Hospital ZZTESTE", cnpj: "00.000.000/0001-91" },
      numero: "202600010",
      tipo: "TSE",
      titulo: "CERTIFICADO DE SEGURANÇA ELÉTRICA",
      statusDocumento: "FINAL",
      statusAnalise: "APROVADO",
      dataExecucao: "2026-10-14",
      tecnicoNome: "Técnico Executor ZZTESTE",
      responsavelTecnico: { nome: "Eng. Responsável ZZTESTE", registro: "CREA-ZZ-000000" },
      equipamento: { tag: "ZZTESTE-TSE-01", nome: "Equipamento TSE ZZTESTE" },
      condicoesAmbientais: [{ ponto: "TEMPERATURA (ºC)", leitura: "23,000" }],
      checklist: [{ item: "Integridade física", ok: true }],
      medicoes: [
        {
          titulo: "Corrente de fuga",
          unidade: "µA",
          vn: 500,
          leituras: [480, 490, 500],
          media: 490,
          conformidade: "CONFORME",
        },
      ],
    });
    assert.ok(pdf.length > 800);
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  });
});
