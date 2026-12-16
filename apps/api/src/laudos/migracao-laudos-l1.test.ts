import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const sql = readFileSync(
  new URL("../../prisma/migrations/20261216210000_laudos_metrologia/migration.sql", import.meta.url),
  "utf8",
);
const semComentario = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migração L1 de laudos — aditiva e idempotente", () => {
  it("não tem comando destrutivo nem backfill", () => {
    assert.doesNotMatch(semComentario, /\bDROP\s+(TABLE|COLUMN|TYPE|INDEX|CONSTRAINT)\b/i);
    assert.doesNotMatch(semComentario, /\bDELETE\s+FROM\b/i);
    assert.doesNotMatch(semComentario, /\bTRUNCATE\b/i);
    assert.doesNotMatch(semComentario, /\bRENAME\b/i);
    assert.doesNotMatch(semComentario, /\bALTER\s+TYPE\b/i);
    assert.doesNotMatch(semComentario, /\bUPDATE\s+"/i);
    assert.doesNotMatch(sql, /SEED_ON_BOOT/);
  });

  it("cria enums, tabelas e colunas da seção 3", () => {
    for (const tipo of ["StatusAnaliseLaudo", "DistribuicaoIncerteza", "PapelPadraoLaudo"]) {
      assert.match(sql, new RegExp(`CREATE TYPE "${tipo}"`));
    }
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "LaudoPadrao"/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "LaudoMedicao"/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS "LaudoAnaliseEvento"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "laudoExigeAnalise"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "validadePadraoValor"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "rastreabilidade"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "emissorFornecedorId"/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "fluxoAnalise" BOOLEAN NOT NULL DEFAULT false/);
    assert.match(sql, /ADD COLUMN IF NOT EXISTS "statusAnalise"/);
    assert.doesNotMatch(sql, /ProcedimentoComponenteIncerteza/);
  });
});
