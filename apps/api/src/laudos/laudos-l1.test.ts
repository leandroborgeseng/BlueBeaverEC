/**
 * L1 — árvore versionada, duplicar, imutabilidade da versão publicada e bloqueio D4.
 * Dados sintéticos (prefixo ZZTESTE). Nenhum registro do Effort.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { permissoesDoPerfil, rotuloVersaoProcedimento } from "@aion/shared";
import { criarFakePrisma } from "./e2-fixtures.test";
import { ProcedimentosService, MSG_SO_RASCUNHO } from "./procedimentos.service";
import { LaudosService } from "./laudos.service";

const user = () =>
  ({
    userId: "u-rt",
    email: "rt@zzteste.local",
    estabelecimentoId: "e1",
    perfil: "ADMIN",
    permissoesModulos: permissoesDoPerfil("ADMIN"),
    permissoesEspeciais: ["procedimento.publicar"],
  }) as any;

const medicao = {
  nos: [
    {
      id: "s1",
      titulo: "ZZTESTE temperatura",
      filhos: [
        {
          id: "m1",
          titulo: "Ponto",
          item: {
            id: "m1",
            tipo: "MEDICAO",
            titulo: "Ponto",
            grandeza: "temperatura",
            unidade: "°C",
            tipoPadrao: "Termômetro",
            nLeituras: 3,
            resolucao: 0.01,
            regra: "CONSIDERANDO_U",
            tolerancia: { referencia: "ZZTESTE", versao: "1" },
            pontos: [{ id: "p37", nominal: 37, limite: { tipo: "NOM_PCT", a: 1.5 } }],
          },
        },
      ],
    },
  ],
};

function mundo() {
  const p = criarFakePrisma({ usuario: [{ id: "u-rt", nome: "RT ZZTESTE" }] });
  return { p, svc: new ProcedimentosService(p as any) };
}

describe("L1 — procedimentos versionados", () => {
  it("rótulos da árvore: não publicado, publicação e arquivado", () => {
    assert.equal(rotuloVersaoProcedimento({ versao: 2, status: "RASCUNHO", publicadoEm: null }), "v2.0 (NÃO PUBLICADO)");
    assert.equal(
      rotuloVersaoProcedimento({ versao: 1, status: "PUBLICADO", publicadoEm: "2026-12-16T12:00:00.000Z" }),
      "v1.0 (PUBLICAÇÃO: 16/12/2026)",
    );
    assert.equal(rotuloVersaoProcedimento({ versao: 1, status: "ARQUIVADO" }), "v1.0 (ARQUIVADO)");
  });

  it("publicar arquiva a anterior; alterar a publicada responde 409; duplicar nasce em rascunho", async () => {
    const { p, svc } = mundo();
    const proc = await svc.create(user(), {
      codigo: "ZZTESTE-PROC",
      tituloLaudo: "Procedimento ZZTESTE",
      tipo: "CALIBRACAO" as any,
      tipoDocumento: "LAUDO" as any,
    });
    const v1 = await svc.salvarRascunho(user(), proc.id, proc.rascunho.id, {
      atualizadoEm: proc.rascunho.atualizadoEm!.toISOString(),
      arvore: medicao,
    });
    const pub = await svc.publicar(user(), proc.id, v1.id!, { confirmarAvisos: true });
    assert.equal(pub.versao?.status, "PUBLICADO");

    await assert.rejects(
      svc.salvarRascunho(user(), proc.id, pub.versao!.id, {
        atualizadoEm: new Date().toISOString(),
        tituloLaudo: "não pode",
      }),
      (e: any) => e instanceof ConflictException && e.getStatus() === 409 && e.message === MSG_SO_RASCUNHO,
    );

    const r2 = await svc.abrirRascunho(user(), proc.id);
    assert.equal(r2.status, "RASCUNHO");
    assert.equal(r2.versao, 2);
    const arv = await svc.arvore(user().estabelecimentoId, {});
    const no = arv.procedimentos.find((x) => x.codigo === "ZZTESTE-PROC");
    assert.ok(no);
    assert.ok(no!.versoes.some((v) => v.rotulo.includes("NÃO PUBLICADO")));
    assert.ok(no!.versoes.some((v) => v.rotulo.includes("PUBLICAÇÃO:")));

    const copia = await svc.duplicar(user(), proc.id, { codigo: "ZZTESTE-PROC-2", versaoId: pub.versao!.id });
    assert.equal(copia.codigo, "ZZTESTE-PROC-2");
    assert.equal(copia.rascunho.status, "RASCUNHO");
    assert.equal(copia.rascunho.versao, 1);
    const log = await svc.log(user().estabelecimentoId, copia.id);
    assert.ok(log.items.some((i) => i.acao === "PROCEDIMENTO_DUPLICADO"));
    assert.equal(p.t.procedimentoLaudo.find((x: { id: string }) => x.id === proc.id).codigo, "ZZTESTE-PROC");
  });

  it("técnico não publica (403) — laudos E emite laudo e não publica procedimento", async () => {
    const { svc } = mundo();
    const proc = await svc.create(user(), {
      codigo: "ZZTESTE-TEC",
      tituloLaudo: "Procedimento do técnico",
      tipo: "CALIBRACAO" as any,
      tipoDocumento: "LAUDO" as any,
    });
    const tecnico = user();
    tecnico.perfil = "TECNICO";
    tecnico.permissoesModulos = permissoesDoPerfil("TECNICO");
    tecnico.permissoesEspeciais = [];
    assert.equal(tecnico.permissoesModulos.laudos, 2, "técnico emite (E) e não aprova");
    await assert.rejects(
      svc.publicar(tecnico, proc.id, proc.rascunho.id, { confirmarAvisos: true }),
      (e: any) => e instanceof ForbiddenException && e.getStatus() === 403,
    );
  });
});

describe("L1 — D4 bloqueia padrão vencido em laudo novo mesmo com a política desligada", () => {
  const ponto = { unidade: "°C", valorNominal: 37, incertezaExpandida: 0.1, fatorK: 2, ordem: 1 };

  function prisma(
    validade: Date | null,
    bloquear: boolean,
    extra?: {
      emissao?: Date;
      pontos?: Array<Record<string, unknown>> | null;
      certificadoValidade?: Date | null;
      numero?: string;
    },
  ) {
    const temCert = Boolean(validade || extra?.emissao);
    const pontos = extra?.pontos === null ? [] : (extra?.pontos ?? (temCert ? [ponto] : []));
    const numero = extra?.numero ?? "ZZ-CERT";
    return {
      estabelecimento: { findUnique: async () => ({ diasAlertaCertificado: 60, bloquearPadraoVencido: bloquear }) },
      instrumentoPadrao: {
        findFirst: async () => ({
          id: "a",
          nome: "ZZTESTE-PADRAO",
          nSerie: "ZZ-001",
          ativo: true,
          certificadoNumero: temCert ? numero : null,
          certificadoValidade: extra && "certificadoValidade" in extra ? extra.certificadoValidade : validade,
          certificados: temCert
            ? [
                {
                  id: "c1",
                  numero,
                  vigente: true,
                  dataEmissao: extra?.emissao ?? new Date("2020-01-02"),
                  dataValidade: validade,
                  pontos,
                },
              ]
            : [],
        }),
      },
    };
  }

  async function rejeita400(p: Promise<unknown>, trecho: RegExp) {
    await assert.rejects(p, (e: any) => {
      assert.ok(e instanceof BadRequestException);
      assert.equal(e.getStatus(), 400);
      assert.match(e.message, trecho);
      return true;
    });
  }

  it("certificado vencido → 400 com a mensagem RN-L15, mesmo se bloquearPadraoVencido = false", async () => {
    const laudos = new LaudosService(prisma(new Date("2020-06-01"), false) as any, {} as any, {} as any);
    await assert.rejects(
      (laudos as any).montarInstrumentoSnapshot("e1", "a", new Date("2026-12-16"), false, { sempre: true }),
      (e: any) => {
        assert.ok(e instanceof BadRequestException);
        assert.equal(e.getStatus(), 400);
        assert.match(e.message, /Padrão ZZTESTE-PADRAO \(NS ZZ-001\): certificado ZZ-CERT vencido em/);
        assert.match(e.message, /Cadastre o certificado vigente ou escolha outro padrão/);
        return true;
      },
    );
  });

  it("sem a flag sempre e com a política desligada, o vencido não vira 400", async () => {
    const laudos = new LaudosService(prisma(new Date("2020-06-01"), false) as any, {} as any, {} as any);
    const snap = await (laudos as any).montarInstrumentoSnapshot("e1", "a", new Date("2026-12-16"), false);
    assert.equal(snap.certificado.statusNaData, "VENCIDO");
  });

  it("sem certificado na data → 400", async () => {
    const laudos = new LaudosService(prisma(null, true) as any, {} as any, {} as any);
    await assert.rejects(
      (laudos as any).montarInstrumentoSnapshot("e1", "a", new Date("2026-12-16"), true, { sempre: true }),
      (e: any) => e instanceof BadRequestException && /sem certificado na data de execução/.test(e.message),
    );
  });

  it("criar, trocar padrão e finalizar usam o gate com bloqueio sempre", () => {
    const src = readFileSync(resolve(__dirname, "laudos.service.ts"), "utf8");
    assert.equal((src.match(/\{\s*sempre:\s*true\s*\}/g) ?? []).length, 3);
  });

  it("certificado emitido depois da execução → 400 SEM_CERTIFICADO, mesmo com validade futura no cadastro", async () => {
    const validade = new Date("2028-01-10");
    const laudos = new LaudosService(
      prisma(validade, true, {
        emissao: new Date("2027-01-10"),
        certificadoValidade: validade,
        numero: "ZZ-FUT",
        pontos: [ponto],
      }) as any,
      {} as any,
      {} as any,
    );
    const exec = new Date("2026-12-16T15:00:00-03:00");
    await rejeita400(
      (laudos as any).montarInstrumentoSnapshot("e1", "a", exec, true, { sempre: true }),
      /sem certificado na data de execução/,
    );
  });

  it("execução no dia seguinte à validade → 400 com a mensagem de vencido", async () => {
    const laudos = new LaudosService(
      prisma(new Date("2026-12-15"), true, { emissao: new Date("2025-12-15"), numero: "ZZ-VEN" }) as any,
      {} as any,
      {} as any,
    );
    await rejeita400(
      (laudos as any).montarInstrumentoSnapshot("e1", "a", new Date("2026-12-16T15:00:00-03:00"), true, { sempre: true }),
      /certificado ZZ-VEN vencido em/,
    );
  });

  it("execução no dia da emissão e no dia da validade é aceita (limites inclusivos)", async () => {
    const naEmissao = new LaudosService(
      prisma(new Date("2027-12-16"), true, { emissao: new Date("2026-12-16") }) as any,
      {} as any,
      {} as any,
    );
    const snapEmissao = await (naEmissao as any).montarInstrumentoSnapshot(
      "e1",
      "a",
      new Date("2026-12-16T15:00:00-03:00"),
      true,
      { sempre: true },
    );
    assert.equal(snapEmissao.certificado.id, "c1");
    assert.equal(snapEmissao.certificado.statusNaData, "VALIDO");

    const naValidade = new LaudosService(
      prisma(new Date("2026-12-16"), true, { emissao: new Date("2025-12-16") }) as any,
      {} as any,
      {} as any,
    );
    const snapValidade = await (naValidade as any).montarInstrumentoSnapshot(
      "e1",
      "a",
      new Date("2026-12-16T15:00:00-03:00"),
      true,
      { sempre: true },
    );
    assert.equal(snapValidade.certificado.id, "c1");
    assert.equal(snapValidade.certificado.statusNaData, "A_VENCER");
  });

  it("certificado vigente sem pontos de calibração → 400", async () => {
    const laudos = new LaudosService(
      prisma(new Date("2027-06-01"), true, { emissao: new Date("2026-01-02"), pontos: null }) as any,
      {} as any,
      {} as any,
    );
    await rejeita400(
      (laudos as any).montarInstrumentoSnapshot("e1", "a", new Date("2026-12-16T15:00:00-03:00"), true, { sempre: true }),
      /sem pontos de calibração/,
    );
  });
});
