import {
  type Prisma,
  type PrismaClient,
  PrioridadeOS,
  type ResultadoLaudo,
  StatusOS,
  TipoOS,
} from "@prisma/client";
import { isoDeGravado, isoHoje, tipoOsDoPlano } from "./regras";
import {
  type EstadoFluxo,
  type ItemF,
  type OcF,
  type OsF,
  type PlanoF,
} from "./fluxo";

type Db = PrismaClient;

function dia(v: Date | null | undefined): string | null {
  return isoDeGravado(v);
}

function data(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  return new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
}

export async function carregarEstado(prisma: Db, estabelecimentoId: string, hoje = isoHoje(), osExtraIds: string[] = []): Promise<EstadoFluxo> {
  const [planos, ocorrencias, feriados, equipamentos, setores, contador] = await Promise.all([
    prisma.planoManutencao.findMany({
      where: { estabelecimentoId },
      include: { itens: true, rondaAlvos: true },
    }),
    prisma.planoManutencaoOcorrencia.findMany({ where: { estabelecimentoId } }),
    prisma.feriado.findMany({ where: { estabelecimentoId } }),
    prisma.equipamento.findMany({
      where: { estabelecimentoId },
      select: { id: true, tag: true, nome: true, setorId: true, situacao: true },
    }),
    prisma.setor.findMany({ where: { estabelecimentoId }, select: { id: true, nome: true } }),
    prisma.contadorSequencia.findUnique({
      where: { estabelecimentoId_chave: { estabelecimentoId, chave: "OS" } },
    }),
  ]);
  const osIds = new Set<string>(osExtraIds);
  for (const o of ocorrencias) if (o.osId) osIds.add(o.osId);
  for (const p of planos) for (const i of p.itens) if (i.osAbertaId) osIds.add(i.osAbertaId);
  const osRows = osIds.size
    ? await prisma.ordemServico.findMany({ where: { id: { in: [...osIds] } } })
    : [];

  const planosF: PlanoF[] = planos.map((p) => ({
    id: p.id,
    estabelecimentoId: p.estabelecimentoId,
    codigo: p.codigo,
    descricao: p.descricao,
    status: p.status,
    abrangencia: p.abrangencia,
    tipoAtividade: p.tipoAtividade,
    oficina: p.oficina,
    prioridade: p.prioridade,
    responsavelId: p.responsavelId,
    procedimentoId: p.procedimentoId,
    contratoId: p.contratoId,
    fornecedorServicoExternoId: p.fornecedorServicoExternoId,
    ocorrenciaPadrao: p.ocorrenciaPadrao,
    causaPadrao: p.causaPadrao,
    pendenciaPadrao: p.pendenciaPadrao,
    observacao: p.observacao,
    exigirChecklist: p.exigirChecklist,
    abrirComoExterna: p.abrirComoExterna,
    usaPeriodicidadeTempo: p.usaPeriodicidadeTempo,
    periodicidadeValor: p.periodicidadeValor,
    periodicidadeUnidade: p.periodicidadeUnidade,
    parametroProxima: p.parametroProxima,
    regraSabado: p.regraSabado,
    regraDomingo: p.regraDomingo,
    regraFeriado: p.regraFeriado,
    usarFechamentoQualquerOs: p.usarFechamentoQualquerOs,
    notificarDiasAntes: p.notificarDiasAntes,
    rondaSetores: p.rondaSetores,
    rondaEquipamentos: p.rondaEquipamentos,
    setoresSelecionados: p.rondaAlvos.filter((a) => a.setorId).map((a) => a.setorId as string),
    equipamentosSelecionados: p.rondaAlvos.filter((a) => a.equipamentoId).map((a) => a.equipamentoId as string),
  }));

  const itens: ItemF[] = planos.flatMap((p) =>
    p.itens.map((i) => ({
      id: i.id,
      planoId: i.planoId,
      equipamentoId: i.equipamentoId,
      setorId: i.setorId,
      procedimentoId: i.procedimentoId,
      proximaData: dia(i.proximaData),
      proximaDataOriginal: dia(i.proximaDataOriginal),
      osAbertaId: i.osAbertaId,
      ativo: i.ativo,
      suspenso: i.suspenso,
    })),
  );

  const ocorrenciasF: OcF[] = ocorrencias.map((o) => ({
    id: o.id,
    planoId: o.planoId,
    itemId: o.itemId,
    dataPrevistaOriginal: dia(o.dataPrevistaOriginal) ?? hoje,
    dataProgramada: dia(o.dataProgramada) ?? hoje,
    status: o.status as OcF["status"],
    osId: o.osId,
    antecipada: o.antecipada,
    realizadaEm: dia(o.realizadaEm),
    resultado: o.resultado,
    atrasoDias: o.atrasoDias,
    rondaSnapshot: o.rondaSnapshot,
  }));

  const os: OsF[] = osRows.map((o) => ({
    id: o.id,
    numero: o.numero,
    codigo: o.codigo ?? `OS-${o.numero}`,
    planoId: o.planoManutencaoId ?? "",
    itemId: o.planoItemId ?? "",
    status: o.status as OsF["status"],
    equipamentoId: o.equipamentoId,
    setorId: o.setorId,
    tipo: o.tipo,
    abertura: dia(o.abertura) ?? hoje,
    fechamento: dia(o.fechamento),
    geradaPeloSistema: o.geradaPeloSistema,
    exigirChecklist: o.exigirChecklist,
    procedimentoId: o.procedimentoId,
    logAbertura: "",
    observacao: o.observacaoRequisicao ?? "",
    antecipada: false,
    contratoId: o.contratoId,
    fornecedorServicoExternoId: null,
    pendencia: o.pendencia,
    oficina: o.oficina ?? "",
    prioridade: o.prioridade,
    responsavelId: o.responsavelId,
  }));

  return {
    hoje,
    seed: 1,
    seqOs: contador?.valor ?? 0,
    planos: planosF,
    itens,
    ocorrencias: ocorrenciasF,
    os,
    feriados: feriados.map((f) => ({
      data: dia(f.data) ?? hoje,
      nome: f.nome,
      repeteAnualmente: f.repeteAnualmente,
      ativo: f.ativo,
    })),
    equipamentos: equipamentos.map((e) => ({
      id: e.id,
      tag: e.tag,
      nome: e.nome,
      setorId: e.setorId,
      situacao: e.situacao,
    })),
    setores,
    logs: [],
  };
}

async function checklistDoProcedimento(prisma: Db, procedimentoId: string | null) {
  if (!procedimentoId) return [];
  const proc = await prisma.procedimentoLaudo.findUnique({ where: { id: procedimentoId }, select: { itens: true } });
  const arr = Array.isArray(proc?.itens) ? proc?.itens : [];
  return arr
    .map((raw, i) => {
      const it = raw as { id?: string; pergunta?: string; label?: string };
      const label = String(it.pergunta ?? it.label ?? "").trim();
      if (!label) return null;
      return { id: String(it.id ?? `item-${i + 1}`), label, ok: false };
    })
    .filter((x): x is { id: string; label: string; ok: boolean } => Boolean(x))
    .slice(0, 80);
}

export async function gravarEstado(
  prisma: Db,
  antes: EstadoFluxo,
  depois: EstadoFluxo,
  usuarioId: string | null,
): Promise<void> {
  const mapaOs = new Map<string, string>();
  const osNovas = depois.os.filter((o) => !antes.os.some((a) => a.id === o.id));
  for (const os of osNovas) {
    const plano = depois.planos.find((p) => p.id === os.planoId);
    const row = await prisma.contadorSequencia.upsert({
      where: { estabelecimentoId_chave: { estabelecimentoId: plano?.estabelecimentoId ?? depois.planos[0]?.estabelecimentoId ?? "", chave: "OS" } },
      create: { estabelecimentoId: plano?.estabelecimentoId ?? "", chave: "OS", valor: 1 },
      update: { valor: { increment: 1 } },
    });
    const numero = row.valor;
    const codigo = `OS-${String(numero).padStart(5, "0")}`;
    const criada = await prisma.ordemServico.create({
      data: {
        estabelecimentoId: plano?.estabelecimentoId ?? "",
        numero,
        codigo,
        equipamentoId: os.equipamentoId,
        setorId: os.setorId,
        tipo: tipoOsDoPlano(os.tipo) as TipoOS,
        oficina: os.oficina || null,
        prioridade: (os.prioridade as PrioridadeOS) || PrioridadeOS.MEDIA,
        status: os.responsavelId ? StatusOS.ABERTA : StatusOS.NAO_ATRIBUIDA,
        responsavelId: os.responsavelId,
        contratoId: os.contratoId,
        pendencia: os.pendencia,
        observacaoRequisicao: os.observacao || null,
        planoManutencaoId: os.planoId || null,
        planoItemId: os.itemId || null,
        geradaPeloSistema: true,
        procedimentoId: os.procedimentoId,
        exigirChecklist: os.exigirChecklist,
        logs: {
          create: {
            usuarioId,
            acao: "ABERTURA",
            justificativa: os.logAbertura || `Gerada pelo sistema — Plano ${plano?.codigo ?? ""} ${plano?.descricao ?? ""}`.trim(),
          },
        },
      },
    });
    mapaOs.set(os.id, criada.id);
    const sugerido = await checklistDoProcedimento(prisma, os.procedimentoId);
    if (sugerido.length) {
      await prisma.osChecklistMobile.create({
        data: { ordemServicoId: criada.id, itens: sugerido },
      });
    }
  }

  const idOs = (id: string | null) => (id ? mapaOs.get(id) ?? id : null);

  for (const oc of depois.ocorrencias) {
    const antiga = antes.ocorrencias.find((a) => a.id === oc.id);
    const osId = idOs(oc.osId);
    if (!antiga) {
      await prisma.planoManutencaoOcorrencia.create({
        data: {
          estabelecimentoId: depois.planos.find((p) => p.id === oc.planoId)?.estabelecimentoId ?? "",
          planoId: oc.planoId,
          itemId: oc.itemId,
          dataPrevistaOriginal: data(oc.dataPrevistaOriginal)!,
          dataProgramada: data(oc.dataProgramada)!,
          dataAberturaOs: osId ? new Date() : null,
          osId,
          antecipada: oc.antecipada,
          status: oc.status,
          realizadaEm: data(oc.realizadaEm),
          resultado: (oc.resultado as ResultadoLaudo | null) ?? null,
          atrasoDias: oc.atrasoDias,
          rondaSnapshot: (oc.rondaSnapshot ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
      continue;
    }
    const mudou =
      antiga.status !== oc.status ||
      antiga.osId !== oc.osId ||
      antiga.antecipada !== oc.antecipada ||
      antiga.realizadaEm !== oc.realizadaEm ||
      antiga.resultado !== oc.resultado ||
      antiga.atrasoDias !== oc.atrasoDias ||
      antiga.dataProgramada !== oc.dataProgramada ||
      JSON.stringify(antiga.rondaSnapshot) !== JSON.stringify(oc.rondaSnapshot);
    if (mudou) {
      await prisma.planoManutencaoOcorrencia.update({
        where: { id: oc.id },
        data: {
          dataProgramada: data(oc.dataProgramada)!,
          dataPrevistaOriginal: data(oc.dataPrevistaOriginal)!,
          osId,
          antecipada: oc.antecipada,
          status: oc.status,
          realizadaEm: data(oc.realizadaEm),
          resultado: (oc.resultado as ResultadoLaudo | null) ?? null,
          atrasoDias: oc.atrasoDias,
          ...(oc.rondaSnapshot != null ? { rondaSnapshot: oc.rondaSnapshot as Prisma.InputJsonValue } : {}),
        },
      });
    }
  }

  const idsDepois = new Set(depois.ocorrencias.map((o) => o.id));
  const removidas = antes.ocorrencias.filter((o) => !idsDepois.has(o.id) && !o.osId);
  if (removidas.length) {
    await prisma.planoManutencaoOcorrencia.deleteMany({ where: { id: { in: removidas.map((o) => o.id) } } });
  }

  for (const item of depois.itens) {
    const antigo = antes.itens.find((a) => a.id === item.id);
    if (!antigo) continue;
    const osAbertaId = idOs(item.osAbertaId);
    if (
      antigo.proximaData !== item.proximaData ||
      antigo.proximaDataOriginal !== item.proximaDataOriginal ||
      antigo.osAbertaId !== item.osAbertaId ||
      antigo.suspenso !== item.suspenso
    ) {
      await prisma.planoManutencaoItem.update({
        where: { id: item.id },
        data: {
          proximaData: data(item.proximaData),
          proximaDataOriginal: data(item.proximaDataOriginal),
          osAbertaId,
          suspenso: item.suspenso,
        },
      });
    }
  }

  for (const l of depois.logs) {
    await prisma.planoManutencaoLog.create({
      data: {
        planoId: l.planoId,
        itemId: l.itemId,
        usuarioId: l.usuarioId ?? usuarioId,
        tipo: l.tipo as never,
        tabela: l.tabela,
        alteracoes: l.alteracoes as unknown as Prisma.InputJsonValue,
      },
    });
  }
}
