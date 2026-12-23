import assert from "node:assert/strict";
import { test } from "node:test";
import {
  corpoPlano,
  destinoAposSalvarPlano,
  diferencasVisiveis,
  formularioPlano,
  janelaDoPlanoCriado,
  linhasRh,
} from "../src/components/planos/plano-payload";
import {
  closeTab,
  closeWindow,
  createState,
  openTab,
  openWindow,
  setDirty,
  updateWindow,
  writeDraft,
} from "../src/store/workspace-logic.mjs";

const proibidos = [
  "id",
  "estabelecimentoId",
  "codigo",
  "usaContador",
  "vinculoGrupoId",
  "atualizadoPorId",
  "createdAt",
  "updatedAt",
  "createdById",
  "responsavel",
  "procedimento",
  "itens",
  "periodicidade",
];

const base = {
  descricao: "ZZTESTE plano",
  status: "ATIVO",
  abrirComoExterna: false,
  abrangencia: "EQUIPAMENTOS",
  rondaSetores: "TODOS",
  rondaEquipamentos: "TODOS",
  tipoAtividade: "PREVENTIVA",
  oficina: "OFICINA CENTRAL",
  prioridade: "MEDIA",
  responsavelId: "colab-zz",
  ocorrenciaPadrao: "",
  causaPadrao: "",
  pendenciaPadrao: "",
  procedimentoId: "",
  fornecedorServicoExternoId: "",
  contratoId: "",
  observacao: "ZZTESTE",
  exigirChecklist: false,
  monitoramentoCorporativo: false,
  usaPeriodicidadeTempo: true,
  periodicidadeAcordadaFornecedor: false,
  periodicidadeValor: 6,
  periodicidadeUnidade: "MES",
  notificarDiasAntes: 7,
  periodicidadeIdealValor: "" as number | "",
  periodicidadeIdealUnidade: "",
  notificarIdealDiasAntes: "" as number | "",
  regraSabado: "ABRIR",
  regraDomingo: "ABRIR",
  regraFeriado: "ABRIR",
  usarFechamentoQualquerOs: true,
  parametroProxima: "PADRAO",
  emailsExternos: "",
};

test("o corpo do plano não leva campos recusados pelo DTO e mantém versão e forçar", () => {
  const sujo = {
    ...base,
    id: "plano-zz",
    estabelecimentoId: "estab-zz",
    codigo: 2,
    usaContador: false,
    vinculoGrupoId: "grupo-zz",
    atualizadoPorId: "user-zz",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-02",
    createdById: "user-zz",
    responsavel: { id: "colab-zz", nome: "ZZTESTE" },
    procedimento: { id: "proc-zz" },
    itens: [{ id: "item-zz" }],
    periodicidade: { valor: 6 },
  };
  const form = formularioPlano(base, sujo);
  assert.equal("id" in form, false);
  assert.equal(form.codigo, 2);
  assert.equal(form.descricao, "ZZTESTE plano");

  const body = corpoPlano(form, { versaoRegistro: 4, forcar: true });
  for (const chave of proibidos) assert.equal(chave in body, false, chave);
  assert.equal(body.versaoRegistro, 4);
  assert.equal(body.forcar, true);
  assert.equal(body.descricao, "ZZTESTE plano");
  assert.equal(body.usarFechamentoQualquerOs, false);
  assert.equal(body.responsavelId, "colab-zz");
  assert.equal(body.periodicidadeIdealValor, null);
});

test("o PUT de RH não reenvia id, plano e minutos vindos da API", () => {
  const linhas = linhasRh([{ id: "rh-zz", planoId: "plano-zz", servico: "VERIFICAÇÃO", quantidade: "1:00", minutos: 60 }]);
  assert.deepEqual(linhas, [{ servico: "VERIFICAÇÃO", quantidade: "1:00" }]);
});

test("depois de criar, a janela passa a ser o plano gravado e o rascunho atrasado não suja de novo", () => {
  const aberto = openWindow(createState(), {
    kind: "plano",
    title: "Novo plano",
    key: "plano:novo",
    payload: { id: "novo" },
    mode: "alterar",
  });
  const janela = aberto.window;
  if (!janela) throw new Error("janela não abriu");
  const suja = setDirty(aberto.state, janela.id, true, 3);
  const patch = janelaDoPlanoCriado({ id: "pl-zz", codigo: 2 });
  assert.equal(patch.title, "Plano 2");
  assert.equal(patch.dirty, false);
  assert.equal(patch.dirtyCount, 0);
  const gravada = updateWindow(suja, janela.id, patch);
  const atrasado = writeDraft(gravada, "plano:novo", { descricao: "ZZTESTE RT2 plano", oficina: "OFICINA CENTRAL" });
  const win = atrasado.windows[0];
  assert.equal(win.title, "Plano 2");
  assert.equal(win.key, "plano:pl-zz");
  assert.equal(win.payload?.id, "pl-zz");
  assert.equal(win.dirty, false);
  assert.equal(win.dirtyCount, 0);
});

test("ver diferenças esconde campo vazio contra vazio e mantém descricao e observacao", () => {
  const linhas = diferencasVisiveis([
    "descricao: ZZTESTE RT2 plano editado v2 → ZZTESTE RT2 plano editado v2 A",
    "ocorrenciaPadrao: — → ",
    "causaPadrao: — → ",
    "pendenciaPadrao: — → ",
    "observacao: ZZTESTE RT2 obs B-A → ZZTESTE RT2 obs",
    "periodicidadeIdealUnidade: — → ",
    "emailsExternos: — → ",
  ]);
  assert.deepEqual(linhas, [
    "descricao: ZZTESTE RT2 plano editado v2 → ZZTESTE RT2 plano editado v2 A",
    "observacao: ZZTESTE RT2 obs B-A → ZZTESTE RT2 obs",
  ]);
});

test("plano novo omite versaoRegistro e ainda envia forcar", () => {
  const body = corpoPlano(base, { novo: true, forcar: false });
  assert.equal("versaoRegistro" in body, false);
  assert.equal(body.forcar, false);
  assert.equal("codigo" in body, false);
});

test("Salvar e fechar em FloatingWindow fecha a janela e não a troca pelo plano criado", () => {
  const destino = destinoAposSalvarPlano({
    fechar: true,
    planoId: "novo",
    windowId: "win-zz",
    criadoId: "pl-zz",
  });
  assert.equal(destino.fecharJanela, true);
  assert.equal(destino.atualizarJanelaCriada, false);
  assert.equal(destino.fecharAbaKey, null);
  assert.equal(destino.navegarPara, null);

  const aberto = openWindow(createState(), {
    kind: "plano",
    title: "Novo plano",
    key: "plano:novo",
    payload: { id: "novo" },
    mode: "alterar",
  });
  const janela = aberto.window;
  if (!janela) throw new Error("janela não abriu");
  const suja = setDirty(aberto.state, janela.id, true, 2);
  const limpa = setDirty(suja, janela.id, false, 0);
  const fechada = closeWindow(limpa, janela.id);
  assert.equal(fechada.windows.some((w: { id: string }) => w.id === janela.id), false);
});

test("Salvar e fechar em /gestao/planos-manutencao/novo fecha a aba Novo plano e vai à lista", () => {
  const destino = destinoAposSalvarPlano({
    fechar: true,
    planoId: "novo",
    windowId: null,
    criadoId: "pl-zz",
  });
  assert.equal(destino.fecharJanela, false);
  assert.equal(destino.fecharAbaKey, "/gestao/planos-manutencao/novo");
  assert.equal(destino.navegarPara, "/gestao/planos-manutencao");
  assert.equal(destino.substituirRota, null);

  let state = openTab(createState(), {
    key: "/gestao/planos-manutencao/novo",
    title: "Novo plano",
    module: "Gestão da Manutenção",
  });
  const tab = state.tabs.find((t: { key: string }) => t.key === "/gestao/planos-manutencao/novo");
  if (!tab) throw new Error("aba novo não abriu");
  state = setDirty(state, tab.id, true, 1);
  state = setDirty(state, tab.id, false, 0);
  state = closeTab(state, tab.id);
  assert.equal(state.tabs.some((t: { key: string }) => t.key === "/gestao/planos-manutencao/novo"), false);
});

test("Salvar sem fechar em novo sem janela troca a rota para o id criado", () => {
  const destino = destinoAposSalvarPlano({
    fechar: false,
    planoId: "novo",
    windowId: null,
    criadoId: "pl-zz",
  });
  assert.equal(destino.substituirRota, "/gestao/planos-manutencao/pl-zz");
  assert.equal(destino.atualizarJanelaCriada, false);
  assert.equal(destino.fecharJanela, false);
});

test("Salvar sem fechar em FloatingWindow atualiza a janela para o plano criado", () => {
  const destino = destinoAposSalvarPlano({
    fechar: false,
    planoId: "novo",
    windowId: "win-zz",
    criadoId: "pl-zz",
  });
  assert.equal(destino.atualizarJanelaCriada, true);
  assert.equal(destino.fecharJanela, false);
});
