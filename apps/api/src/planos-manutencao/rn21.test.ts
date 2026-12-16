import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BadRequestException } from "@nestjs/common";
import type { AuthUser } from "../auth/current-user.decorator";
import { MSG_FECHAMENTO_QUALQUER_OS, PlanosManutencaoService, rejeitarFechamentoQualquerOs } from "./planos-manutencao.service";

const gestor = {
  userId: "u-zzteste",
  email: "zzteste.planos@example.test",
  estabelecimentoId: "est-zzteste",
  perfil: "GESTOR",
  permissoesModulos: {},
} as AuthUser;

function corpo(err: unknown) {
  assert.ok(err instanceof BadRequestException);
  assert.equal(err.getStatus(), 400);
  const body = err.getResponse() as { campos?: Record<string, string> };
  assert.equal(body.campos?.usarFechamentoQualquerOs, MSG_FECHAMENTO_QUALQUER_OS);
  return true;
}

describe("RN21 desativada na API", () => {
  const svc = new PlanosManutencaoService({} as never);

  it("POST com usarFechamentoQualquerOs true devolve 400 no campo", async () => {
    await assert.rejects(() => svc.criar(gestor, { usarFechamentoQualquerOs: true, descricao: "ZZTESTE" }), corpo);
  });

  it("PATCH com usarFechamentoQualquerOs true devolve 400 no campo", async () => {
    await assert.rejects(() => svc.alterar(gestor, "plano-zzteste", { usarFechamentoQualquerOs: true }), corpo);
  });

  it("false e ausente não disparam a recusa", () => {
    assert.doesNotThrow(() => rejeitarFechamentoQualquerOs({}));
    assert.doesNotThrow(() => rejeitarFechamentoQualquerOs({ usarFechamentoQualquerOs: false }));
  });

  it("duplicar plano ZZTESTE com usarFechamentoQualquerOs true grava a cópia com false", async () => {
    let gravado: { usarFechamentoQualquerOs?: boolean; descricao?: string } | null = null;
    const prisma = {
      planoManutencao: {
        findFirst: async () => ({
          id: "plano-zzteste",
          estabelecimentoId: gestor.estabelecimentoId,
          descricao: "ZZTESTE preventiva origem",
          usarFechamentoQualquerOs: true,
          rh: [],
          materiais: [],
          observadores: [],
        }),
        create: async ({ data }: { data: { usarFechamentoQualquerOs?: boolean; descricao?: string } }) => {
          gravado = data;
          return { id: "copia-zzteste", ...data };
        },
      },
      contadorSequencia: { upsert: async () => ({ valor: 2 }) },
      planoManutencaoLog: { create: async () => ({}) },
    };
    const svc = new PlanosManutencaoService(prisma as never);
    const copia = await svc.duplicar(gestor, "plano-zzteste");
    assert.equal(gravado?.usarFechamentoQualquerOs, false);
    assert.equal(copia.usarFechamentoQualquerOs, false);
    assert.match(String(copia.descricao), /ZZTESTE/);
  });
});
