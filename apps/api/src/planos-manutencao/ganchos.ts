import type { PrismaClient } from "@prisma/client";
import { isoDeGravado, isoHoje } from "./regras";
import { aprovarLaudo, cancelarOsPlano, fecharOsPlano, reabrirOsPlano, type LancamentosOs } from "./fluxo";
import { carregarEstado, gravarEstado } from "./estado-prisma";

export function laudosQueContamParaOPlano<T extends { statusDocumento?: string | null }>(laudos: T[]): T[] {
  return laudos.filter((l) => l.statusDocumento === "FINAL");
}

async function lancamentosDaOs(prisma: PrismaClient, osId: string): Promise<LancamentosOs> {
  const os = await prisma.ordemServico.findUnique({
    where: { id: osId },
    select: { numero: true, estabelecimentoId: true },
  });
  if (!os) return {};
  const [itens, atendimentos, laudos] = await Promise.all([
    prisma.ordemServicoItem.findMany({ where: { ordemServicoId: osId }, select: { tipo: true, meta: true } }),
    prisma.atendimentoExterno.findMany({
      where: { ordemServicoId: osId },
      select: { status: true, conferenciaEm: true, retornadoEm: true },
    }),
    prisma.laudo.findMany({
      where: { estabelecimentoId: os.estabelecimentoId, osNumero: os.numero },
      select: { dataExecucao: true, resultado: true, statusDocumento: true },
    }),
  ]);
  return {
    itens: itens.map((i) => ({ tipo: i.tipo, meta: (i.meta ?? null) as { kind?: string; dataSolucao?: string; termino?: string; inicio?: string } | null })),
    atendimentos: atendimentos.map((a) => ({
      status: a.status,
      conferenciaEm: isoDeGravado(a.conferenciaEm),
      retornadoEm: isoDeGravado(a.retornadoEm),
    })),
    laudos: laudosQueContamParaOPlano(laudos).map((l) => ({
      dataExecucao: isoDeGravado(l.dataExecucao),
      resultado: l.resultado,
    })),
  };
}

export async function ganchoFecharPlano(
  prisma: PrismaClient,
  estabelecimentoId: string,
  osId: string,
  usuarioId: string | null,
) {
  const antes = await carregarEstado(prisma, estabelecimentoId, isoHoje(), [osId]);
  if (!antes.ocorrencias.some((o) => o.osId === osId)) return;
  const lancamentos = await lancamentosDaOs(prisma, osId);
  const depois = fecharOsPlano(antes, osId, { usuarioId, lancamentos });
  await gravarEstado(prisma, antes, depois, usuarioId);
}

export async function ganchoCancelarPlano(
  prisma: PrismaClient,
  estabelecimentoId: string,
  osId: string,
  usuarioId: string | null,
) {
  const antes = await carregarEstado(prisma, estabelecimentoId, isoHoje(), [osId]);
  if (!antes.ocorrencias.some((o) => o.osId === osId)) return;
  const depois = cancelarOsPlano(antes, osId, usuarioId);
  await gravarEstado(prisma, antes, depois, usuarioId);
}

export async function conferirReaberturaPlano(
  prisma: PrismaClient,
  estabelecimentoId: string,
  osId: string,
  usuarioId: string | null,
): Promise<{ erro: string | null; antes?: Awaited<ReturnType<typeof carregarEstado>>; depois?: ReturnType<typeof reabrirOsPlano>["estado"] }> {
  const antes = await carregarEstado(prisma, estabelecimentoId, isoHoje(), [osId]);
  if (!antes.ocorrencias.some((o) => o.osId === osId)) return { erro: null };
  const r = reabrirOsPlano(antes, osId, usuarioId);
  if (r.erro) return { erro: r.erro };
  return { erro: null, antes, depois: r.estado };
}

export async function aplicarReaberturaPlano(
  prisma: PrismaClient,
  antes: Awaited<ReturnType<typeof carregarEstado>>,
  depois: ReturnType<typeof reabrirOsPlano>["estado"],
  usuarioId: string | null,
) {
  await gravarEstado(prisma, antes, depois, usuarioId);
}

export async function ganchoLaudoPlano(
  prisma: PrismaClient,
  opts: {
    estabelecimentoId: string;
    osNumero?: number | null;
    resultado?: string | null;
    dataExecucao?: Date | string | null;
    usuarioId?: string | null;
  },
) {
  if (!opts.osNumero || !opts.resultado) return;
  const os = await prisma.ordemServico.findFirst({
    where: { estabelecimentoId: opts.estabelecimentoId, numero: opts.osNumero, planoManutencaoId: { not: null } },
    select: { id: true },
  });
  if (!os) return;
  const antes = await carregarEstado(prisma, opts.estabelecimentoId, isoHoje(), [os.id]);
  const data = isoDeGravado(opts.dataExecucao ?? new Date()) ?? isoHoje();
  const depois = aprovarLaudo(antes, os.id, String(opts.resultado ?? ""), data, opts.usuarioId ?? null);
  await gravarEstado(prisma, antes, depois, opts.usuarioId ?? null);
}
