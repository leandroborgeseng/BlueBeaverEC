/**
 * L2a — vários padrões, ciclo de análise, D4, D9 e D10.
 * D7 (zona = NÃO CONFORME) permanece no motor, coberto por gum.test.ts.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { dataCivilDeInstante, type PerfilAcesso } from "@aion/shared";
import { LaudosService, MSG_CERT_REVISADO } from "./laudos.service";
import { LaudoFluxoService } from "./laudo-fluxo.service";
import { MSG_CERT_REVISADO_LAUDO, MSG_D10, MSG_D9, MSG_PARECER } from "./laudo-ciclo";
import type { AuthUser } from "../auth/current-user.decorator";

type Row = Record<string, any>;

function msg(e: any): string {
  const r = typeof e?.getResponse === "function" ? e.getResponse() : e?.message;
  if (typeof r === "string") return r;
  if (r && typeof r.message === "string") return r.message;
  return String(e?.message ?? e);
}

function user(id: string, perfil: PerfilAcesso, nivel: number): AuthUser {
  return {
    userId: id,
    email: `${id}@zzteste.invalid`,
    estabelecimentoId: "est",
    perfil,
    permissoesModulos: { laudos: nivel } as AuthUser["permissoesModulos"],
  };
}

const exec = user("u-exec", "ENGENHEIRO", 3);
const fin = user("u-fin", "ENGENHEIRO", 3);
const apr = user("u-apr", "ENGENHEIRO", 3);
const tec = user("u-tec", "TECNICO", 2);
const res = user("u-res", "TECNICO_RESTRITO", 2);

function memoria() {
  let n = 0;
  const nid = () => `zz${++n}`;
  const db: Row = {
    laudos: [] as Row[],
    padroes: [] as Row[],
    medicoes: [] as Row[],
    eventos: [] as Row[],
    revisoes: [] as Row[],
    auditoria: [] as Row[],
    insts: [] as Row[],
    certs: [] as Row[],
    oss: [] as Row[],
    ganchos: [] as Row[],
    usuarios: [
      { id: "u-exec", nome: "Executor ZZTESTE" },
      { id: "u-fin", nome: "Finalizador ZZTESTE" },
      { id: "u-apr", nome: "Aprovador ZZTESTE" },
      { id: "u-tec", nome: "Tecnico ZZTESTE" },
    ],
    eqs: [{ id: "eq1", estabelecimentoId: "est", tag: "ZZTESTE-01", nome: "Bomba ZZTESTE", tipoEquipamentoPlanoId: null }],
    seq: {} as Record<string, number>,
  };
  const prisma: Row = {
    laudo: {
      findFirst: async ({ where }: Row) =>
        db.laudos.find((l: Row) => l.id === where.id && l.estabelecimentoId === where.estabelecimentoId) ?? null,
      findMany: async ({ where }: Row) =>
        db.laudos.filter((l: Row) => {
          if (where.estabelecimentoId && l.estabelecimentoId !== where.estabelecimentoId) return false;
          if (where.fluxoAnalise != null && Boolean(l.fluxoAnalise) !== Boolean(where.fluxoAnalise)) return false;
          if (where.statusAnalise && l.statusAnalise !== where.statusAnalise) return false;
          return true;
        }),
      update: async ({ where, data }: Row) => {
        const l = db.laudos.find((x: Row) => x.id === where.id);
        Object.assign(l, data);
        return { ...l };
      },
      create: async ({ data }: Row) => {
        const row = {
          id: nid(),
          statusDocumento: "RASCUNHO",
          fluxoAnalise: false,
          revisaoNumero: 0,
          versaoRegistro: 1,
          respostas: [],
          statusAnalise: null,
          ...data,
        };
        db.laudos.push(row);
        return { ...row };
      },
    },
    laudoPadrao: {
      findMany: async ({ where }: Row) => db.padroes.filter((p: Row) => p.laudoId === where.laudoId),
      deleteMany: async ({ where }: Row) => {
        const antes = db.padroes.length;
        db.padroes = db.padroes.filter((p: Row) => p.laudoId !== where.laudoId);
        return { count: antes - db.padroes.length };
      },
      create: async ({ data }: Row) => {
        const row = { id: nid(), createdAt: new Date(), ...data };
        db.padroes.push(row);
        return { ...row };
      },
    },
    laudoMedicao: {
      findMany: async ({ where }: Row) => db.medicoes.filter((m: Row) => m.laudoId === where.laudoId),
      deleteMany: async ({ where }: Row) => {
        const antes = db.medicoes.length;
        db.medicoes = db.medicoes.filter((m: Row) => m.laudoId !== where.laudoId);
        return { count: antes - db.medicoes.length };
      },
      create: async ({ data }: Row) => {
        const row = { id: nid(), updatedAt: new Date(), ...data };
        db.medicoes.push(row);
        return { ...row };
      },
    },
    $transaction: async (fn: (tx: Row) => Promise<unknown>) => fn(prisma),
    laudoAnaliseEvento: {
      create: async ({ data }: Row) => {
        const row = { id: nid(), createdAt: new Date(), ...data };
        db.eventos.push(row);
        return row;
      },
      findMany: async ({ where }: Row) => db.eventos.filter((e: Row) => e.laudoId === where.laudoId),
    },
    laudoRevisao: {
      create: async ({ data }: Row) => {
        const row = { id: nid(), createdAt: new Date(), ...data };
        db.revisoes.push(row);
        return { ...row };
      },
      findMany: async ({ where }: Row) => db.revisoes.filter((r: Row) => r.laudoId === where.laudoId),
    },
    registroAuditoria: {
      create: async ({ data }: Row) => {
        const row = { id: nid(), createdAt: new Date(), ...data };
        db.auditoria.push(row);
        return row;
      },
    },
    instrumentoPadrao: {
      findFirst: async ({ where }: Row) =>
        db.insts.find(
          (i: Row) =>
            i.id === where.id &&
            i.estabelecimentoId === where.estabelecimentoId &&
            (where.ativo == null || i.ativo === where.ativo),
        ) ?? null,
    },
    certificadoPadrao: {
      findMany: async ({ where }: Row) => db.certs.filter((c: Row) => c.instrumentoId === where.instrumentoId),
    },
    usuario: {
      findUnique: async ({ where }: Row) => db.usuarios.find((u: Row) => u.id === where.id) ?? null,
    },
    ordemServico: {
      findFirst: async ({ where }: Row) =>
        db.oss.find((o: Row) => o.estabelecimentoId === where.estabelecimentoId && o.numero === where.numero) ?? null,
    },
    equipamento: {
      findMany: async ({ where }: Row) => db.eqs.filter((e: Row) => where.id?.in?.includes(e.id)),
      findUnique: async ({ where }: Row) => {
        const w = where.estabelecimentoId_tag;
        return db.eqs.find((e: Row) => e.tag === w.tag && e.estabelecimentoId === w.estabelecimentoId) ?? null;
      },
    },
    contadorSequencia: {
      upsert: async ({ where }: Row) => {
        const chave = where.estabelecimentoId_chave.chave as string;
        const estab = where.estabelecimentoId_chave.estabelecimentoId as string;
        const k = `${estab}:${chave}`;
        db.seq[k] = (db.seq[k] ?? 0) + 1;
        return { estabelecimentoId: estab, chave, valor: db.seq[k] };
      },
    },
  };
  return { db, prisma, fluxo: new LaudoFluxoService(prisma as any), laudos: new LaudosService(prisma as any, {} as any, {} as any) };
}

function inst(id: string, nome = `Padrão ${id}`) {
  return { id, estabelecimentoId: "est", nome, nSerie: `NS-${id}`, ativo: true, tipoAnalisador: "multimetro", fabricante: null, modelo: null };
}

function cert(id: string, instrumentoId: string, over: Row = {}) {
  return {
    id,
    instrumentoId,
    numero: over.numero ?? `C-${id}`,
    revisao: over.revisao ?? 1,
    revisaoDeId: over.revisaoDeId ?? null,
    vigente: over.vigente ?? true,
    dataEmissao: over.dataEmissao ?? new Date("2026-01-02T15:00:00Z"),
    dataValidade: over.dataValidade ?? new Date("2027-01-02T15:00:00Z"),
    laboratorioEmissor: "Lab ZZTESTE",
    fatorAbrangencia: 2,
    pontos: [{ unidade: "V", valorNominal: 230, correcao: -0.1, incertezaExpandida: 0.5, fatorK: 2 }],
  };
}

function rascunho(id: string, over: Row = {}) {
  return {
    id,
    estabelecimentoId: "est",
    tipo: "CALIBRACAO",
    numero: `2026${id}`,
    equipamentoId: "eq1",
    dataExecucao: new Date("2026-06-15T15:00:00Z"),
    statusDocumento: "RASCUNHO",
    fluxoAnalise: true,
    statusAnalise: null,
    tecnicoUsuarioId: "u-exec",
    finalizadoPorId: null,
    revisaoNumero: 0,
    versaoRegistro: 1,
    respostas: [{ ponto: "ZZTESTE" }],
    resultado: "APROVADO",
    osNumero: null,
    instrumentoId: null,
    instrumentoSnapshot: null,
    updatedAt: new Date("2026-06-15T15:00:00Z"),
    createdAt: new Date("2026-06-15T15:00:00Z"),
    ...over,
  };
}

describe("L2a — padrões e bloqueio D4", () => {
  it("não consulta bloquearPadraoVencido: vencido sempre bloqueia", () => {
    const src = readFileSync(resolve(__dirname, "laudo-fluxo.service.ts"), "utf8");
    assert.doesNotMatch(src, /bloquearPadraoVencido/);
    // L2b: ganchos do plano e PDF do certificado passam a existir neste módulo.
    assert.match(src, /ganchoLaudoPlano/);
    assert.equal(existsSync(resolve(__dirname, "certificado-laudo-pdf.ts")), true);
  });

  it("grava vários padrões vigentes e recusa vencido, futuro e repetido", async () => {
    const { db, fluxo } = memoria();
    db.insts.push(inst("i1", "Multímetro ZZ"), inst("i2", "Termo ZZ"), inst("i3", "Vencido ZZ"));
    db.certs.push(cert("c1", "i1"), cert("c2", "i2"), cert("c3", "i3", {
      dataEmissao: new Date("2019-01-02T15:00:00Z"),
      dataValidade: new Date("2020-01-02T15:00:00Z"),
    }));
    db.laudos.push(rascunho("l1"));
    await assert.rejects(fluxo.definirPadroes(exec, "l1", { padroes: [{ instrumentoId: "i3" }] }), (e: any) =>
      e instanceof BadRequestException && /vencido/.test(msg(e)));
    assert.equal(db.padroes.length, 0, "vencido não grava");
    const salvo = await fluxo.definirPadroes(exec, "l1", {
      padroes: [
        { instrumentoId: "i1", papel: "MEDICAO" },
        { instrumentoId: "i2", papel: "AMBIENTAL" },
      ],
    });
    assert.equal(salvo.padroes.length, 2);
    assert.equal(salvo.fluxoAnalise, true);
    assert.equal(db.laudos[0].instrumentoId, "i1");
    assert.equal(db.padroes.find((p: Row) => p.instrumentoId === "i1").certificadoPadraoId, "c1");
    await assert.rejects(fluxo.definirPadroes(exec, "l1", {
      padroes: [{ instrumentoId: "i1" }, { instrumentoId: "i1" }],
    }), (e: any) => e instanceof BadRequestException && /repetido/.test(msg(e)));
  });

  it("data retroativa usa o certificado que cobria o dia; emissão futura não autoriza", async () => {
    const { db, fluxo } = memoria();
    db.insts.push(inst("i1"));
    db.certs.push(cert("c-2024", "i1", {
      dataEmissao: new Date("2024-01-02T15:00:00Z"),
      dataValidade: new Date("2024-12-31T15:00:00Z"),
    }));
    db.laudos.push(rascunho("l-retro", { dataExecucao: new Date("2024-06-15T15:00:00Z") }));
    const ok = await fluxo.definirPadroes(exec, "l-retro", { padroes: [{ instrumentoId: "i1" }] });
    assert.equal(ok.padroes[0].certificadoPadraoId, "c-2024");
    db.laudos.push(rascunho("l-futuro"));
    db.certs.length = 0;
    db.certs.push(cert("c-fut", "i1", {
      dataEmissao: new Date("2027-02-01T15:00:00Z"),
      dataValidade: new Date("2028-02-01T15:00:00Z"),
    }));
    await assert.rejects(fluxo.definirPadroes(exec, "l-futuro", { padroes: [{ instrumentoId: "i1" }] }), (e: any) =>
      e instanceof BadRequestException && /sem certificado/.test(msg(e)));
  });

  it("finalizar recusa padrão que venceu depois do rascunho e certificado revisado", async () => {
    const { db, fluxo } = memoria();
    db.insts.push(inst("i1"));
    db.certs.push(cert("c1", "i1"));
    db.laudos.push(rascunho("l1"));
    await fluxo.definirPadroes(exec, "l1", { padroes: [{ instrumentoId: "i1" }] });
    db.certs[0].dataValidade = new Date("2020-01-02T15:00:00Z");
    await assert.rejects(fluxo.finalizar(tec, "l1"), (e: any) => e instanceof BadRequestException && /vencido/.test(msg(e)));
    assert.equal(db.laudos[0].statusDocumento, "RASCUNHO");
    db.certs[0].dataValidade = new Date("2027-01-02T15:00:00Z");
    db.certs.push(cert("c2", "i1", { revisao: 2, revisaoDeId: "c1", numero: "C-c2" }));
    db.certs[0].vigente = false;
    await assert.rejects(fluxo.finalizar(tec, "l1"), (e: any) =>
      e instanceof ConflictException && msg(e) === MSG_CERT_REVISADO && msg(e) === MSG_CERT_REVISADO_LAUDO);
    assert.equal(db.laudos[0].statusAnalise, null);
  });
});

describe("L2a — ciclo, fila, D9 e D10", () => {
  async function naFila() {
    const mundo = memoria();
    mundo.db.insts.push(inst("i1"), inst("i2"));
    mundo.db.certs.push(cert("c1", "i1"), cert("c2", "i2"));
    mundo.db.laudos.push(rascunho("l1", { numero: "202600099" }));
    await mundo.fluxo.definirPadroes(exec, "l1", {
      padroes: [{ instrumentoId: "i1" }, { instrumentoId: "i2", papel: "AMBIENTAL" }],
    });
    await mundo.fluxo.finalizar(fin, "l1");
    return mundo;
  }

  it("técnico emite; quem executou ou finalizou não aprova; outro aprovador aprova com log", async () => {
    const { db, fluxo } = await naFila();
    const laudo = db.laudos[0];
    assert.equal(laudo.statusDocumento, "FINAL");
    assert.equal(laudo.statusAnalise, "AGUARDANDO_ANALISE");
    assert.equal(laudo.tecnicoUsuarioId, "u-exec");
    assert.equal(laudo.finalizadoPorId, "u-fin");
    assert.equal(db.eventos.some((e: Row) => e.acao === "ENVIADO"), true);
    assert.equal(db.auditoria.some((a: Row) => a.campo === "statusAnalise" && a.valorNovo === "AGUARDANDO_ANALISE"), true);
    assert.equal(db.padroes.length, 2);

    await assert.rejects(fluxo.aprovar(tec, "l1"), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403 && msg(e) === MSG_D10);
    await assert.rejects(fluxo.aprovar(res, "l1"), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403 && msg(e) === MSG_D10);
    await assert.rejects(fluxo.aprovar(exec, "l1"), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403 && msg(e) === MSG_D9);
    await assert.rejects(fluxo.aprovar(fin, "l1"), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403 && msg(e) === MSG_D9);
    assert.equal(laudo.statusAnalise, "AGUARDANDO_ANALISE");

    await fluxo.aprovar(apr, "l1", { parecer: "Conforme ZZTESTE" });
    assert.equal(laudo.statusAnalise, "APROVADO");
    assert.equal(db.eventos.some((e: Row) => e.acao === "APROVADO" && e.autorId === "u-apr"), true);
    assert.equal(db.auditoria.some((a: Row) => a.valorNovo === "APROVADO" && a.usuarioId === "u-apr"), true);
  });

  it("fila sai do mais antigo; reprovar sem parecer é 400; devolver mantém número e padrões", async () => {
    const { db, fluxo } = memoria();
    db.laudos.push(
      rascunho("l-novo", { statusDocumento: "FINAL", statusAnalise: "AGUARDANDO_ANALISE", enviadoAnaliseEm: new Date("2026-06-02T15:00:00Z"), numero: "202600002" }),
      rascunho("l-velho", { statusDocumento: "FINAL", statusAnalise: "AGUARDANDO_ANALISE", enviadoAnaliseEm: new Date("2026-06-01T15:00:00Z"), numero: "202600001" }),
    );
    const fila = await fluxo.fila(apr);
    assert.deepEqual(fila.items.map((f) => f.numero), ["202600001", "202600002"]);
    assert.equal(fila.total, 2);
    await assert.rejects(fluxo.fila(tec), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403);
    await assert.rejects(fluxo.reprovar(apr, "l-velho", "  "), (e: any) => e instanceof BadRequestException && msg(e) === MSG_PARECER);
    await fluxo.reprovar(apr, "l-velho", "Fora do critério ZZTESTE");
    assert.equal(db.laudos.find((l: Row) => l.id === "l-velho").statusAnalise, "REPROVADO");
    db.padroes.push({ id: "p-dev", laudoId: "l-novo", instrumentoId: "i1" });
    const dev = await fluxo.devolver(apr, "l-novo", "Completar leituras ZZTESTE");
    const laudo = db.laudos.find((l: Row) => l.id === "l-novo");
    assert.equal(dev.numero, "202600002");
    assert.equal(laudo.numero, "202600002");
    assert.equal(laudo.statusDocumento, "RASCUNHO");
    assert.equal(laudo.statusAnalise, null);
    assert.equal(db.padroes.filter((p: Row) => p.laudoId === "l-novo").length, 1);
    assert.equal(db.eventos.some((e: Row) => e.acao === "DEVOLVIDO"), true);
  });

  it("retificação cria revisão nova e não altera a anterior; reabrir volta a rascunho", async () => {
    const { db, fluxo } = await naFila();
    await fluxo.aprovar(apr, "l1");
    const primeira = await fluxo.retificar(apr, "l1", { justificativa: "Ajuste ZZTESTE", respostas: [{ ponto: "rev1" }] });
    const rev1 = db.revisoes.find((r: Row) => r.id === primeira.revisaoId);
    assert.deepEqual(rev1.respostasAntes, [{ ponto: "ZZTESTE" }]);
    assert.equal(db.laudos[0].revisaoNumero, 1);
    assert.equal(db.laudos[0].statusAnalise, "AGUARDANDO_ANALISE");
    assert.equal(db.laudos[0].statusDocumento, "FINAL");
    await fluxo.aprovar(apr, "l1");
    await fluxo.retificar(apr, "l1", { justificativa: "Segunda revisão", respostas: [{ ponto: "rev2" }] });
    assert.equal(db.revisoes.length, 2);
    assert.deepEqual(db.revisoes.find((r: Row) => r.id === primeira.revisaoId).respostasAntes, [{ ponto: "ZZTESTE" }]);
    assert.equal(db.laudos[0].revisaoNumero, 2);
    await fluxo.aprovar(apr, "l1");
    await fluxo.reabrir(apr, "l1", "Reabrir ZZTESTE");
    assert.equal(db.laudos[0].statusDocumento, "RASCUNHO");
    assert.equal(db.laudos[0].statusAnalise, null);
    assert.equal(db.eventos.some((e: Row) => e.acao === "REABERTO"), true);
    assert.equal(db.laudos[0].numero, "202600099");
  });

  it("OS cancelada não aprova", async () => {
    const { db, fluxo } = await naFila();
    db.laudos[0].osNumero = 77;
    db.oss.push({ estabelecimentoId: "est", numero: 77, status: "CANCELADA" });
    await assert.rejects(fluxo.aprovar(apr, "l1"), (e: any) => e instanceof BadRequestException && /cancelada/.test(msg(e)));
    assert.equal(db.laudos[0].statusAnalise, "AGUARDANDO_ANALISE");
  });

  it("técnico no laudo legado continua sem finalizar", async () => {
    const { db, laudos } = memoria();
    db.laudos.push(rascunho("leg", { fluxoAnalise: false, tecnicoUsuarioId: null }));
    await assert.rejects(laudos.finalizar(tec, "leg"), (e: any) => e instanceof ForbiddenException && e.getStatus() === 403);
    assert.equal(db.laudos[0].statusDocumento, "RASCUNHO");
  });
});

describe("L2a — numeração, versão e migração", () => {
  it("fluxo novo numera AAAANNNNN; legado permanece LR-", async () => {
    const { laudos } = memoria();
    const ano = (dataCivilDeInstante(new Date()) ?? "").slice(0, 4);
    const a = await laudos.create(exec, { tipo: "RECEBIMENTO" as any, equipamentoTag: "ZZTESTE-01", fluxoAnalise: true });
    const b = await laudos.create(exec, { tipo: "RECEBIMENTO" as any, equipamentoTag: "ZZTESTE-01", fluxoAnalise: true });
    const legado = await laudos.create(exec, { tipo: "RECEBIMENTO" as any, equipamentoTag: "ZZTESTE-01" });
    assert.match(a.numero, new RegExp(`^${ano}\\d{5}$`));
    assert.equal(b.numero, `${ano}${String(Number(a.numero.slice(4)) + 1).padStart(5, "0")}`);
    assert.equal(a.fluxoAnalise, true);
    assert.equal(a.tecnicoUsuarioId, "u-exec");
    assert.match(legado.numero, /^LR-/);
    assert.notEqual(legado.fluxoAnalise, true);
  });

  it("versão divergente ao salvar padrões devolve 409", async () => {
    const { db, fluxo } = memoria();
    db.insts.push(inst("i1"));
    db.certs.push(cert("c1", "i1"));
    db.laudos.push(rascunho("l1", { versaoRegistro: 4 }));
    await assert.rejects(fluxo.definirPadroes(exec, "l1", { padroes: [{ instrumentoId: "i1" }], versaoRegistro: 3 }), (e: any) =>
      e instanceof ConflictException && e.getStatus() === 409);
    assert.equal(db.padroes.length, 0);
  });

  it("migração do executor é aditiva e idempotente no texto", () => {
    const sql = readFileSync(resolve(__dirname, "../../prisma/migrations/20261216234500_laudo_executor_versao/migration.sql"), "utf8");
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "tecnicoUsuarioId"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "versaoRegistro"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "atualizadoPorId"/);
    assert.doesNotMatch(sql, /\b(DROP|DELETE|TRUNCATE|UPDATE)\b/i);
  });

  it("exemplo C e critério 16 (D7) seguem no teste do motor", () => {
    const src = readFileSync(resolve(__dirname, "../../../../packages/shared/src/gum.test.ts"), "utf8");
    assert.match(src, /leituras 496; 499; 493 → NÃO CONFORME/);
    assert.match(src, /zona\.conformidade, "NAO_CONFORME"/);
    assert.match(src, /direta\.conformidade, "CONFORME"/);
  });
});
