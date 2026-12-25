import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "auth.controller.ts"), "utf8");

test("N09: LoginDto valida e-mail/senha com mensagens em português", () => {
  assert.match(src, /Informe um e-mail válido/);
  assert.match(src, /Informe sua senha/);
  assert.match(src, /@IsEmail\(\{\}, \{ message:/);
});
