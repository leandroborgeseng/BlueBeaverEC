import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applySnap,
  chipsFrom,
  clearDraftsInStorage,
  cycleActive,
  cycleRegion,
  destacarTrecho,
  focusBarIndex,
  formatarLinhaAuditoria,
  lookupSugestoes,
  lookupTecla,
  gridMove,
  groupAlerts,
  matchShortcut,
  openTab,
  openWindow,
  parseDataBr,
  requestCloseTab,
  requestCloseWindow,
  resetIds,
  resolveClose,
  restoreSession,
  sessionKey,
  setPaneScroll,
  snapshotSession,
  validationItems,
  withoutChip,
  writeDraft,
  createState,
  focusTab,
} from "../src/store/workspace-logic.mjs";

function fresh() {
  resetIds();
  return createState();
}

test("rolagem fica guardada na aba ao trocar", () => {
  let s = fresh();
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os" });
  s = openTab(s, { key: "/equipamentos", title: "Equipamentos", href: "/equipamentos" });
  s = setPaneScroll(s, "/os", 600);
  const equip = s.tabs.find((t) => t.key === "/equipamentos");
  s = focusTab(s, equip.id);
  assert.equal(s.scrolls["/os"], 600);
  const os = s.tabs.find((t) => t.key === "/os");
  s = focusTab(s, os.id);
  assert.equal(s.scrolls["/os"], 600);
  assert.equal(s.activeTabId, os.id);
});

test("formulário sujo sobrevive à troca de aba e marca a aba", () => {
  let s = fresh();
  s = openTab(s, { key: "/gestao/planos-manutencao/novo", title: "Novo plano", href: "/gestao/planos-manutencao/novo" });
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os" });
  const novo = s.tabs.find((t) => t.key === "/gestao/planos-manutencao/novo");
  s = writeDraft(s, novo.key, { descricao: "ZZTESTE rascunho aba" }, { at: Date.parse("2026-12-16T15:40:00") });
  assert.equal(s.tabs.find((t) => t.id === novo.id).dirty, true);
  assert.equal(s.drafts[novo.key].fields.descricao, "ZZTESTE rascunho aba");
  s = focusTab(s, s.tabs.find((t) => t.key === "/os").id);
  assert.equal(s.drafts[novo.key].fields.descricao, "ZZTESTE rascunho aba");
  assert.equal(s.tabs.find((t) => t.id === novo.id).dirty, true);
});

test("diálogo de fechar: Salvar, Descartar e Cancelar", () => {
  let s = fresh();
  const opened = openWindow(s, { kind: "os", title: "OS ZZTESTE", payload: { numero: 7, codigo: "OS-ZZTESTE" } });
  s = opened.state;
  s = writeDraft(s, opened.window.key, { diagnostico: "ZZTESTE" });
  s = requestCloseWindow(s, opened.window.id);
  assert.equal(s.windows[0].askClose, true);

  const cancelou = resolveClose(s, opened.window.id, "cancelar");
  assert.equal(cancelou.windows.length, 1);
  assert.equal(cancelou.windows[0].askClose, false);
  assert.equal(cancelou.windows[0].dirty, true);
  assert.equal(cancelou.saveRequest, null);

  const pediuDeNovo = requestCloseWindow(cancelou, opened.window.id);
  const salvou = resolveClose(pediuDeNovo, opened.window.id, "salvar");
  assert.equal(salvou.windows.length, 1);
  assert.equal(salvou.windows[0].askClose, false);
  assert.equal(salvou.saveRequest.id, opened.window.id);
  assert.equal(salvou.saveRequest.closeAfter, true);

  const descartou = resolveClose(pediuDeNovo, opened.window.id, "descartar");
  assert.equal(descartou.windows.length, 0);
  assert.equal(descartou.drafts[opened.window.key], undefined);
});

test("fechar aba suja também oferece as três ações", () => {
  let s = fresh();
  s = openTab(s, { key: "/os/nova", title: "Nova OS", href: "/os/nova" });
  const tab = s.tabs[0];
  s = writeDraft(s, tab.key, { tag: "ZZTESTE-EQ" });
  s = requestCloseTab(s, tab.id);
  assert.equal(s.tabs[0].askClose, true);
  const ficou = resolveClose(s, tab.id, "cancelar");
  assert.equal(ficou.tabs.length, 1);
  const foi = resolveClose(s, tab.id, "descartar");
  assert.equal(foi.tabs.length, 0);
});

test("restauração de sessão é por usuário e por unidade", () => {
  let s = fresh();
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os", module: "Ordens de Serviço" });
  s = setPaneScroll(s, "/os", 420);
  const win = openWindow(s, {
    kind: "plano",
    title: "Plano ZZTESTE",
    payload: { id: "zzteste-plano" },
    mode: "alterar",
  });
  s = win.state;
  s = { ...s, windows: s.windows.map((w) => ({ ...w, minimized: true, x: 40, y: 48, width: 500, height: 400 })) };
  s = writeDraft(s, "plano:zzteste-plano", { descricao: "ZZTESTE rascunho" }, { at: Date.parse("2026-12-16T15:40:00"), version: 2 });
  const agora = Date.parse("2026-12-16T16:00:00");
  const snap = snapshotSession(s, agora);
  const outro = restoreSession(snap, { now: agora });
  assert.match(outro.notice, /Sessão restaurada às 16:00 \(2 janelas\)/);
  assert.equal(outro.state.tabs[0].key, "/os");
  assert.equal(outro.state.scrolls["/os"], 420);
  assert.equal(outro.state.windows[0].minimized, true);
  assert.equal(outro.state.windows[0].mode, "alterar");
  assert.equal(outro.state.windows[0].x, 40);
  assert.equal(outro.state.drafts["plano:zzteste-plano"].fields.descricao, "ZZTESTE rascunho");
  assert.equal(outro.draftsOffered.length, 1);

  const velho = restoreSession(
    { ...snap, drafts: { "plano:zzteste-plano": { fields: { descricao: "ZZTESTE" }, at: agora - 25 * 60 * 60 * 1000, version: 1 } } },
    { now: agora },
  );
  assert.equal(velho.draftsOffered.length, 0);

  assert.equal(sessionKey("user-a", "estab-1"), "bbec.ws.v1.user-a.estab-1");
  assert.notEqual(sessionKey("user-a", "estab-1"), sessionKey("user-a", "estab-2"));
  assert.notEqual(sessionKey("user-a", "estab-1"), sessionKey("user-b", "estab-1"));
  const limpo = clearDraftsInStorage(
    [
      { key: sessionKey("user-a", "estab-1"), value: JSON.stringify(snap) },
      { key: sessionKey("user-b", "estab-1"), value: JSON.stringify(snap) },
    ],
    "user-a",
  );
  assert.deepEqual(JSON.parse(limpo[0].value).drafts, {});
  assert.equal(JSON.parse(limpo[1].value).drafts["plano:zzteste-plano"].fields.descricao, "ZZTESTE rascunho");
});

test("atalhos do workspace", () => {
  const base = { alt: false, ctrl: false, shift: false, inField: false };
  assert.equal(matchShortcut({ ...base, alt: true, key: "w" }), "fechar");
  assert.equal(matchShortcut({ ...base, ctrl: true, key: "s" }), "salvar");
  assert.equal(matchShortcut({ ...base, ctrl: true, key: "Enter" }), "salvar-fechar");
  assert.equal(matchShortcut({ ...base, key: "Escape" }), "esc");
  assert.equal(matchShortcut({ ...base, key: "F4" }), "lookup");
  assert.equal(matchShortcut({ ...base, key: "F6" }), "regiao-proxima");
  assert.equal(matchShortcut({ ...base, shift: true, key: "F6" }), "regiao-anterior");
  assert.equal(matchShortcut({ ...base, alt: true, shift: true, key: "ArrowLeft" }), "encaixar-esquerda");
  assert.equal(matchShortcut({ ...base, alt: true, shift: true, key: "ArrowRight" }), "encaixar-direita");
  assert.equal(matchShortcut({ ...base, alt: true, shift: true, key: "ArrowUp" }), "maximizar");
  assert.equal(matchShortcut({ ...base, alt: true, shift: true, key: "ArrowDown" }), "minimizar");
  assert.equal(matchShortcut({ ...base, key: "ArrowDown" }), "grade-baixo");
  assert.equal(matchShortcut({ ...base, key: "ArrowUp" }), "grade-cima");
  assert.equal(matchShortcut({ ...base, key: " " }), "grade-consultar");
  assert.equal(matchShortcut({ ...base, key: "Enter" }), "grade-alterar");
  assert.equal(matchShortcut({ ...base, inField: true, key: "ArrowDown" }), null);
  assert.equal(matchShortcut({ ...base, alt: true, key: "1" }), "barra-1");
  assert.equal(matchShortcut({ ...base, alt: true, key: "2" }), "barra-2");
  assert.equal(matchShortcut({ ...base, alt: true, key: "3" }), "barra-3");
  assert.equal(matchShortcut({ ...base, alt: true, key: "PageDown" }), "proxima");
  assert.equal(matchShortcut({ ...base, alt: true, key: "PageUp" }), "anterior");
  assert.equal(cycleRegion("conteudo", 1), "janelas");
  assert.equal(cycleRegion("janelas", 1), "barra");
  assert.equal(cycleRegion("menu", -1), "barra");
});

test("lookup F4 escolhe entre no máximo 8 sugestões", () => {
  const itens = Array.from({ length: 10 }, (_, n) => ({
    id: `eq-${n}`,
    tag: `ZZTESTE-${n}`,
    nome: n === 3 ? "Bomba ZZTESTE" : `Equipamento ${n}`,
  }));
  const lista = lookupSugestoes(itens, "zz", 8);
  assert.equal(lista.length, 8);
  assert.equal(lista[0].rotulo, "ZZTESTE-0 — Equipamento 0");
  assert.equal(lookupSugestoes(itens, "b").length, 0);
  const bomba = lookupSugestoes(itens, "bomba");
  assert.equal(bomba.length, 1);
  assert.equal(bomba[0].codigo, "ZZTESTE-3");
  assert.deepEqual(destacarTrecho("ZZTESTE-3", "teste"), [
    { t: "ZZ", hit: false },
    { t: "TESTE", hit: true },
    { t: "-3", hit: false },
  ]);
  assert.equal(lookupTecla(-1, lista.length, "ArrowDown").index, 0);
  assert.equal(lookupTecla(0, lista.length, "ArrowDown").acao, "mover");
  assert.equal(lookupTecla(7, lista.length, "ArrowDown").index, 7);
  assert.equal(lookupTecla(2, lista.length, "Enter").acao, "escolher");
  assert.equal(lookupTecla(2, lista.length, "Tab").acao, "escolher");
  assert.deepEqual(lookupTecla(2, lista.length, "Escape"), { index: -1, acao: "fechar" });
  assert.equal(matchShortcut({ alt: false, ctrl: false, shift: false, inField: true, key: "F4" }), "lookup");
});

test("setas da grade e encaixe na borda", () => {
  assert.equal(gridMove(0, 4, "grade-baixo"), 1);
  assert.equal(gridMove(0, 4, "grade-cima"), 0);
  assert.equal(gridMove(3, 4, "grade-baixo"), 3);
  let s = fresh();
  s = { ...s, area: { width: 1000, height: 600 } };
  const opened = openWindow(s, { kind: "os", title: "OS ZZTESTE", payload: { numero: 1 } });
  s = applySnap(opened.state, opened.window.id, "left");
  assert.equal(s.windows[0].x, 0);
  assert.equal(s.windows[0].width, 500);
  s = applySnap(opened.state, opened.window.id, "right");
  assert.equal(s.windows[0].x, 500);
  const max = applySnap(opened.state, opened.window.id, "top");
  assert.equal(max.windows[0].maximized, true);
});

test("atalhos Alt+1 e Alt+PageDown percorrem a barra", () => {
  let s = fresh();
  s = openTab(s, { key: "/os", title: "Ordens de Serviço", href: "/os" });
  s = openTab(s, { key: "/equipamentos", title: "Equipamentos", href: "/equipamentos" });
  const os = s.tabs.find((t) => t.key === "/os");
  s = focusBarIndex(s, 1);
  assert.equal(s.activeTabId, os.id);
  s = cycleActive(s, 1);
  assert.equal(s.activeTabId, s.tabs.find((t) => t.key === "/equipamentos").id);
});

test("chips, data DD/MM/AAAA e banner de validação", () => {
  const chips = chipsFrom({ q: "ZZTESTE", situacao: "Todas", vazio: "" });
  assert.deepEqual(chips, [{ key: "q", value: "ZZTESTE" }]);
  assert.deepEqual(withoutChip({ q: "ZZTESTE", de: "05/01/2027" }, "q"), { de: "05/01/2027" });
  const data = parseDataBr("05/01/2027");
  assert.equal(data.dia, 5);
  assert.equal(data.mes, 1);
  assert.equal(data.ano, 2027);
  assert.equal(data.iso, "2027-01-05");
  assert.equal(parseDataBr("31/02/2027"), null);
  const banner = validationItems(
    { responsavelId: "obrigatório", periodicidadeValor: "informe" },
    { periodicidadeValor: "Periodicidade" },
  );
  assert.equal(banner.count, 2);
  assert.equal(banner.firstId, "responsavelId");
  assert.match(banner.text, /ResponsavelId|responsavelId/);
  assert.equal(banner.items[1].tab, "Periodicidade");
});

test("sino agrupa alertas e a linha de auditoria mostra o valor anterior", () => {
  const grupos = groupAlerts([
    { id: "1", tipo: "OS_ATRASADA", titulo: "OS ZZTESTE atrasada" },
    { id: "2", tipo: "CONTRATO_VENCENDO", titulo: "Contrato ZZTESTE" },
    { id: "3", tipo: "OS_ATRASADA", titulo: "Outra OS ZZTESTE" },
  ]);
  assert.equal(grupos.total, 3);
  assert.equal(grupos.groups[0].grupo, "Operações/Serviços");
  assert.equal(grupos.groups[0].total, 2);
  assert.equal(grupos.groups[0].items.length, 1);
  assert.match(grupos.groups[0].items[0].titulo, /2 OS atrasadas/);
  assert.match(grupos.groups[0].items[0].href, /atrasada=1/);
  assert.match(grupos.groups[0].items[0].regra, /prazo de solução/);
  assert.equal(grupos.groups[1].grupo, "Contratos");
  assert.equal(
    formatarLinhaAuditoria({ campo: "descricao", valorAnterior: "ZZTESTE antigo", valorNovo: "ZZTESTE novo" }),
    "descricao: ZZTESTE antigo → ZZTESTE novo",
  );
  assert.equal(
    formatarLinhaAuditoria({ alteracoes: [{ campo: "oficina", de: "Elétrica", para: "Civil" }] }),
    "oficina: Elétrica → Civil",
  );
});
