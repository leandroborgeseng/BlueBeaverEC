import assert from "node:assert/strict";
import { test } from "node:test";
import { corpoPlano, formularioPlano, linhasRh } from "../src/components/planos/plano-payload";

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

test("plano novo omite versaoRegistro e ainda envia forcar", () => {
  const body = corpoPlano(base, { novo: true, forcar: false });
  assert.equal("versaoRegistro" in body, false);
  assert.equal(body.forcar, false);
  assert.equal("codigo" in body, false);
});
