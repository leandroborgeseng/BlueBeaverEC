import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const sql = readFileSync(
  new URL("../../prisma/migrations/20261216180000_planos_manutencao_preventiva/migration.sql", import.meta.url),
  "utf8",
);
const semComentario = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migração dos planos de manutenção", () => {
  it("não tem comando destrutivo", () => {
    assert.doesNotMatch(semComentario, /\bDROP\s+(TABLE|COLUMN|TYPE|INDEX|CONSTRAINT)\b/i);
    assert.doesNotMatch(semComentario, /\bDELETE\s+FROM\b/i);
    assert.doesNotMatch(semComentario, /\bTRUNCATE\b/i);
    assert.doesNotMatch(semComentario, /\bRENAME\b/i);
    assert.doesNotMatch(semComentario, /\bALTER\s+TYPE\b/i);
    assert.doesNotMatch(semComentario, /\bUPDATE\s+"/i);
  });

  it("só acrescenta tabelas, enums, índices e colunas novas", () => {
    assert.match(sql, /CREATE TABLE "PlanoManutencao"/);
    assert.match(sql, /CREATE TABLE "Feriado"/);
    assert.match(sql, /CREATE TABLE "PlanoManutencaoContador"/);
    assert.match(sql, /CREATE TABLE "EquipamentoContadorLeitura"/);
    assert.match(sql, /ALTER TABLE "OrdemServico" ADD COLUMN "planoManutencaoId"/);
    assert.match(sql, /"geradaPeloSistema" BOOLEAN NOT NULL DEFAULT false/);
    assert.match(sql, /ALTER TABLE "PlanoInstancia" ADD COLUMN "planoItemId" TEXT/);
    assert.match(sql, /AGUARDANDO_LAUDO/);
    assert.doesNotMatch(sql, /UPDATE "PlanoInstancia"/);
    assert.doesNotMatch(sql, /UPDATE "OrdemServico"/);
    assert.doesNotMatch(sql, /UPDATE "PlanoOcorrencia"/);
  });
});
