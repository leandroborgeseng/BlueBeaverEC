import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { groupAlerts } from "../src/store/workspace-logic.mjs";
import { ajudaParaRota } from "../src/lib/ajuda-contextual";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(rootDir, rel), "utf8");

test("N26: microcopy de negócio sem jargão técnico nas telas citadas", () => {
  const dash = read("src/app/(app)/dashboard/page.tsx");
  assert.doesNotMatch(dash, /snapshot, não é uptime/);
  assert.match(dash, /retrato do momento|situação atual/);

  const area = read("src/app/(app)/os/area/page.tsx");
  assert.doesNotMatch(area, /HEF-0044/);
  assert.match(area, /EQ-0044/);

  const previstas = read("src/app/(app)/gestao/planos-manutencao/previstas/page.tsx");
  assert.doesNotMatch(previstas, /Plano \(id\)/i);
  assert.match(previstas, /Plano de manutenção/);

  const map = read("src/app/(app)/gestao/mapeamento-planos/page.tsx");
  assert.doesNotMatch(map, /\bramp-up\b/);
  assert.doesNotMatch(map, />Match</);
  assert.match(map, /Correspondência/);
  assert.match(map, /implantação gradual/);

  const exec = read("src/app/(app)/gestao/dashboard-executivo/page.tsx");
  assert.doesNotMatch(exec, /snapshot, não é uptime/);
  assert.match(exec, /retrato do momento|situação atual/);

  const ind = read("src/app/(app)/gestao/indicadores/page.tsx");
  assert.doesNotMatch(ind, /Limitações do histórico HEF/);
  assert.match(ind, /Como calculamos/);
  assert.doesNotMatch(ind, /Snapshot de situação/);
  assert.match(ind, /Exportar CSV/);
  assert.doesNotMatch(ind, />\s*JSON\s*</);
  assert.doesNotMatch(ind, /exportar\(\"json\"\)/);

  const indSvc = fs.readFileSync(
    path.resolve(rootDir, "../api/src/indicadores/indicadores.service.ts"),
    "utf8",
  );
  assert.doesNotMatch(indSvc, /Snapshot de situação do parque não é uptime/);
  assert.doesNotMatch(
    indSvc,
    /nota:\s*"MTTR\/MTBF\/disponibilidade só saem com paradas registradas\. Snapshot/,
  );
  assert.match(indSvc, /situação atual do parque retrata o momento/);
  assert.doesNotMatch(indSvc, /nota:.*\buptime\b/i);

  const capex = read("src/app/(app)/gestao/capex/page.tsx");
  assert.match(capex, /Fim de suporte \(EoS\)/);
  assert.match(capex, /Fim de vida útil \(EoL\)/);
  assert.doesNotMatch(capex, />EoS</);
  assert.doesNotMatch(capex, />EoL</);

  const rel = read("src/app/(app)/gestao/relatorios/page.tsx");
  assert.doesNotMatch(rel, /pdfkit|exceljs/i);
  assert.doesNotMatch(rel, />\s*JSON\s*</);
  assert.match(rel, /Planilha|PDF/);

  const fin = read("src/app/(app)/financeiro/page.tsx");
  assert.doesNotMatch(fin, /Breakdown/);
  assert.match(fin, /Custos por equipamento|Detalhamento|Custos por/);

  const ficha = read("src/lib/mobile-ficha.ts");
  assert.doesNotMatch(ficha, /End of Life/);
  assert.match(ficha, /fim de vida útil|vida útil/i);
});

test("N29: telas estratégicas com progresso e próxima ação", () => {
  const filas = read("src/app/(app)/os/filas/page.tsx");
  assert.match(filas, /atrasada/);
  assert.match(filas, /total/);

  const exec = read("src/app/(app)/gestao/dashboard-executivo/page.tsx");
  assert.match(exec, /de \{maturidade\.total\} domínios avaliados|domínios avaliados/);
  assert.match(exec, /Iniciar avaliação|Continuar avaliação/);

  const mat = read("src/app/(app)/gestao/avaliacao-maturidade/page.tsx");
  assert.match(mat, /domínios avaliados/);
  assert.match(mat, /progressbar|role=\"progressbar\"/);

  const jor = read("src/app/(app)/gestao/jornada-evolucao/page.tsx");
  assert.match(jor, /Em andamento|Concluída|Próxima/);
  assert.match(jor, /href: \"\/gestao\//);

  const conf = read("src/app/(app)/gestao/conformidade/page.tsx");
  assert.match(conf, /requisitos com evidência/);
  assert.match(conf, /Pendências em destaque|lacuna/);
});

test("N31: larguras de formulário em 1920px", () => {
  const css = read("src/styles/workspace.css");
  assert.match(css, /\.bb-form-page/);
  assert.match(css, /\.bb-form-config/);
  assert.match(css, /max-width:\s*1120px|max-width:\s*1280px/);

  const config = read("src/app/(app)/config/page.tsx");
  assert.match(config, /bb-form-config/);
  assert.doesNotMatch(config, /maxWidth:\s*480/);

  const logic = read("src/store/workspace-logic.mjs");
  assert.match(logic, /laudo:\s*\{\s*width:\s*1120/);
});

test("N37: botão Ajuda abre diálogo contextual", () => {
  const top = read("src/components/shell/TopBar.tsx");
  assert.match(top, /BbDialog/);
  assert.match(top, /ajudaParaRota|setAjudaAberta/);
  assert.match(top, /aria-label=\"Ajuda\"/);
  const ajuda = ajudaParaRota("/os");
  assert.match(ajuda.titulo, /Ordens|OS|Ajuda/i);
  assert.ok(ajuda.oQueFazer.length > 0);
  assert.ok(ajuda.atalhos.length > 0);
});

test("N39: Log e Propriedades com altura automática", () => {
  const fw = read("src/components/shell/FloatingWindow.tsx");
  assert.match(fw, /is-auto-height/);
  assert.match(fw, /kind === \"log\"|kind === \"propriedades\"/);
  const css = read("src/styles/workspace.css");
  assert.match(css, /\.bb-win\.is-auto-height/);
  const panels = read("src/components/ws/RecordPanels.tsx");
  assert.match(panels, /Nenhuma alteração registrada/);
});

test("N40: padding inferior do app de campo", () => {
  const frame = read("src/components/mobile/MobileFrame.tsx");
  assert.match(frame, /118px \+ env\(safe-area-inset-bottom\)|calc\(118px/);
  assert.doesNotMatch(frame, /calc\(92px \+ env\(safe-area-inset-bottom\)\)/);
});

test("N42: estado único de permissão com saída útil", () => {
  const portal = read("src/app/(app)/portal/os/[numero]/page.tsx");
  assert.match(portal, /Voltar para minhas OS|Voltar ao início/);
  assert.match(portal, /href=\"\/portal\/abrir-solicitacao\"/);
  assert.match(portal, /href=\"\/portal\/os-abertas\"/);
  assert.doesNotMatch(portal, /href=\"\/portal\"/);
  assert.doesNotMatch(portal, /href=\"\/portal\/os\"/);
  assert.ok(fs.existsSync(path.join(rootDir, "src/app/(app)/portal/abrir-solicitacao/page.tsx")));
  assert.ok(fs.existsSync(path.join(rootDir, "src/app/(app)/portal/os-abertas/page.tsx")));

  const sol = read("src/app/mobile/solicitar/page.tsx");
  assert.match(sol, /Sem permissão/);
  assert.match(sol, /Voltar ao início/);

  const atr = read("src/app/mobile/atribuir/page.tsx");
  assert.match(atr, /Voltar ao início/);
  assert.match(atr, /engenheiro|gestor/i);

  const inv = read("src/app/mobile/inventario-setor/page.tsx");
  assert.match(inv, /semPermissao|eErroPermissao/);
  assert.match(inv, /Voltar ao início/);
  assert.ok(
    inv.indexOf("Sem permissão") >= 0 && inv.indexOf("Nenhum equipamento") >= 0,
    "deve ter os dois textos, mas em ramos exclusivos",
  );
  assert.match(inv, /semPermissao \? \(/);
});

test("N43: vocabulário único no app de campo", () => {
  const abrir = read("src/app/mobile/abrir/page.tsx");
  assert.doesNotMatch(abrir, /Nova requisição/);
  assert.match(abrir, /Abrir chamado/);

  const sol = read("src/app/mobile/solicitar/page.tsx");
  assert.match(sol, /Abrir chamado/);
  assert.doesNotMatch(sol, /Nova solicitação|Nova ordem de serviço/);

  const ped = read("src/app/mobile/pedidos/page.tsx");
  assert.match(ped, /Meus chamados/);
  assert.doesNotMatch(ped, /Ordens em andamento/);

  const frame = read("src/components/mobile/MobileFrame.tsx");
  assert.match(frame, /label: \"Chamados\"/);

  const qr = read("src/app/mobile/qr/qr-inner.tsx");
  assert.match(qr, /Ler QR/);
  assert.match(qr, /Digitar TAG|Buscar pela TAG/);

  const home = read("src/app/mobile/page.tsx");
  assert.match(home, /title=\"Abrir chamado\"/);
  assert.match(home, /title=\"Ler QR\"/);
  assert.doesNotMatch(home, /Abrir ordem de serviço/);
  assert.doesNotMatch(home, /Identificar equipamento/);
});

test("N44: login pede E-mail e N10 permanece intocado", () => {
  const login = read("src/app/login/page.tsx");
  assert.match(login, />E-MAIL</);
  assert.doesNotMatch(login, />USUÁRIO</);
  assert.match(login, /Informe seu e-mail/);
  assert.match(login, /<span[^>]*>Esqueci minha senha<\/span>/);
  assert.doesNotMatch(login, /href=.*Esqueci|onClick=.*[Ee]squeci/);
});

test("N45: notificações agrupadas por assunto", () => {
  const grupos = groupAlerts([
    { id: "1", tipo: "OS_ATRASADA", titulo: "OS-00001 atrasada", href: "/os" },
    { id: "2", tipo: "OS_ATRASADA", titulo: "OS-00002 atrasada", href: "/os" },
    { id: "3", tipo: "OS_ATRASADA", titulo: "OS-00003 atrasada", href: "/os" },
    { id: "4", tipo: "CONTRATO_VENCENDO", titulo: "Contrato X", href: "/contratos" },
  ]);
  assert.equal(grupos.total, 4);
  const ops = grupos.groups.find((g) => g.grupo === "Operações/Serviços");
  assert.ok(ops);
  assert.equal(ops!.items.length, 1);
  assert.equal(ops!.items[0].titulo, "3 OS atrasadas");
  assert.match(String(ops!.items[0].href), /atrasada=1/);
  assert.equal(ops!.total, 3);

  const top = read("src/components/shell/TopBar.tsx");
  assert.match(top, /Ver detalhes|consolidado/);
});
