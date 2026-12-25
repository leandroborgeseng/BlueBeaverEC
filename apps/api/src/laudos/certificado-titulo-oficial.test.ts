import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BadRequestException } from "@nestjs/common";
import { LaudosService } from "./laudos.service";
import { buildCertificadoLaudoPdf } from "./certificado-laudo-pdf";

function laudoFake(tipo: string, tipoDocumento: string | null) {
  return {
    id: "laudo-zzteste-00000001",
    numero: "202600099",
    revisaoNumero: 0,
    tipo,
    tipoDocumento,
    statusDocumento: "FINAL",
    statusAnalise: "APROVADO",
    resultado: "APROVADO",
    dataExecucao: new Date("2026-10-14T12:00:00Z"),
    validadeAte: null,
    analisadoPorNome: null,
    analisadoEm: null,
    tecnicoNome: "Técnico ZZTESTE",
    responsavelTecnico: null,
    procedimentoSnapshot: { nome: "Procedimento ZZTESTE", versao: 1 },
    procedimentoVersao: 1,
    procedimento: null,
    respostas: [],
    padroes: [],
    medicoes: [],
    estabelecimento: { nome: "Hospital ZZTESTE", cnpj: "00.000.000/0001-91" },
    equipamento: { tag: "ZZTESTE-01", nome: "Equipamento ZZTESTE", nSerie: null, patrimonio: null, setor: null, fabricante: null, modelo: null },
  };
}

function service(laudo: ReturnType<typeof laudoFake>) {
  const prisma = { laudo: { findFirst: async () => laudo } };
  return new LaudosService(prisma as any, {} as any, {} as any);
}

const dir = mkdtempSync(join(tmpdir(), "n02-titulo-"));
function pdfTexto(pdf: Buffer, nome: string) {
  const f = join(dir, `${nome}.pdf`);
  writeFileSync(f, pdf);
  return execFileSync("pdftotext", [f, "-"]).toString();
}

describe("PDF oficial do laudo — título pelo tipo (N02)", () => {
  const esperado: Record<string, { titulo: RegExp; arquivo: string }> = {
    PREVENTIVA: { titulo: /RELATÓRIO DE MANUTENÇÃO PREVENTIVA/, arquivo: "relatorio-manutencao-preventiva-202600099.pdf" },
    TSE: { titulo: /RELATÓRIO DE SEGURANÇA ELÉTRICA/, arquivo: "relatorio-seguranca-eletrica-202600099.pdf" },
    QUALIFICACAO: { titulo: /RELATÓRIO DE QUALIFICAÇÃO/, arquivo: "relatorio-qualificacao-202600099.pdf" },
  };
  for (const [tipo, exp] of Object.entries(esperado)) {
    it(`${tipo} sem tipoDocumento nunca sai como CERTIFICADO DE CALIBRAÇÃO`, async () => {
      const { pdf, nome } = await service(laudoFake(tipo, null)).certificadoLaudoPdf("est-1", "laudo-1");
      const txt = pdfTexto(pdf, tipo);
      assert.match(txt, exp.titulo);
      assert.doesNotMatch(txt, /CERTIFICADO DE CALIBRAÇÃO/);
      assert.equal(nome, exp.arquivo);
    });
  }

  it("CERTIFICADO + CALIBRACAO mantém CERTIFICADO DE CALIBRAÇÃO", async () => {
    const { pdf, nome } = await service(laudoFake("CALIBRACAO", "CERTIFICADO")).certificadoLaudoPdf("est-1", "laudo-1");
    assert.match(pdfTexto(pdf, "cal"), /CERTIFICADO DE CALIBRAÇÃO/);
    assert.equal(nome, "certificado-calibracao-202600099.pdf");
  });

  it("tipo de laudo desconhecido → BadRequest com mensagem em português", async () => {
    await assert.rejects(
      () => service(laudoFake("DESCONHECIDO", null)).certificadoLaudoPdf("est-1", "laudo-1"),
      (e: unknown) => e instanceof BadRequestException && /Tipo de laudo desconhecido ou ausente/.test(e.message),
    );
  });

  it("gerador de PDF recusa título vazio (sem fallback)", async () => {
    await assert.rejects(() =>
      buildCertificadoLaudoPdf({
        instituicao: { nome: "Hospital ZZTESTE" },
        numero: "1",
        tipo: "PREVENTIVA",
        titulo: "  ",
        statusDocumento: "FINAL",
        equipamento: { tag: "ZZTESTE-01", nome: "Equipamento ZZTESTE" },
      }),
    );
  });
});
