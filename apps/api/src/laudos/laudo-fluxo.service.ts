import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PapelPadraoLaudo, Prisma, StatusAnaliseLaudo, StatusDocumentoLaudo } from "@prisma/client";
import { PERMISSAO_NIVEL, temPermissao } from "@aion/shared";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthUser } from "../auth/current-user.decorator";
import { conflitoSeVersao } from "../workspace/registro-versao";
import {
  certificadoJaEmitidoForaDaVigencia,
  certificadoVigenteNaData,
  snapshotInstrumentoNaData,
  type CertificadoPadraoRef,
} from "./laudo-regras";
import { mensagemBloqueioPadraoLaudoNovo } from "./padrao-regras";
import {
  MSG_CERT_REVISADO_LAUDO,
  MSG_MOTIVO_DEVOLVER,
  MSG_OS_CANCELADA,
  MSG_PARECER,
  decisaoAprovacao,
  ordenarFila,
  perfilPodeDecidir,
  seloLaudo,
  textoSelo,
} from "./laudo-ciclo";

export type PadraoEntrada = {
  instrumentoId: string;
  papel?: "MEDICAO" | "AMBIENTAL" | PapelPadraoLaudo;
  tipoPadrao?: string | null;
};

type CertLinha = CertificadoPadraoRef & { revisaoDeId?: string | null };

/**
 * Ciclo novo do laudo (fluxoAnalise). Não chama gancho de plano: isso fica no L2b.
 * O LaudosService instancia este serviço para não mudar o construtor usado pelos testes legados.
 */
@Injectable()
export class LaudoFluxoService {
  constructor(private readonly prisma: PrismaService) {}

  async listarPadroes(user: AuthUser, id: string) {
    const laudo = await this.carregar(user, id);
    const rows = await this.prisma.laudoPadrao.findMany({ where: { laudoId: id } });
    return {
      versaoRegistro: laudo.versaoRegistro,
      fluxoAnalise: laudo.fluxoAnalise,
      statusDocumento: laudo.statusDocumento,
      statusAnalise: laudo.statusAnalise,
      padroes: rows.map((r) => {
        const snap = (r.snapshot ?? {}) as {
          nome?: string;
          nSerie?: string;
          certificado?: { numero?: string | null; statusNaData?: string | null; dataValidade?: string | null };
        };
        return {
          id: r.id,
          instrumentoId: r.instrumentoId,
          papel: r.papel,
          tipoPadrao: r.tipoPadrao,
          certificadoPadraoId: r.certificadoPadraoId,
          nome: snap.nome ?? "",
          nSerie: snap.nSerie ?? "",
          certificadoNumero: snap.certificado?.numero ?? null,
          statusNaData: snap.certificado?.statusNaData ?? null,
          dataValidade: snap.certificado?.dataValidade ?? null,
        };
      }),
    };
  }

  async definirPadroes(
    user: AuthUser,
    id: string,
    body: { padroes: PadraoEntrada[]; versaoRegistro?: number },
  ) {
    this.exigirEdicao(user);
    const laudo = await this.carregar(user, id);
    if (laudo.statusDocumento !== StatusDocumentoLaudo.RASCUNHO) {
      throw new BadRequestException("Padrões só se alteram no rascunho");
    }
    const conflito = conflitoSeVersao(laudo.versaoRegistro ?? 1, body.versaoRegistro, {
      em: laudo.updatedAt,
    });
    if (conflito) throw new ConflictException(conflito.message);

    const itens = body.padroes ?? [];
    const ids = itens.map((p) => p.instrumentoId);
    if (ids.some((x) => !x)) throw new BadRequestException("Informe o padrão");
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Padrão repetido no laudo");

    const linhas = [];
    for (const p of itens) {
      const aval = await this.avaliarPadrao(user.estabelecimentoId, p.instrumentoId, laudo.dataExecucao);
      linhas.push({ ...p, ...aval });
    }

    await this.prisma.laudoPadrao.deleteMany({ where: { laudoId: id } });
    for (const linha of linhas) {
      await this.prisma.laudoPadrao.create({
        data: {
          laudoId: id,
          instrumentoId: linha.inst.id,
          certificadoPadraoId: linha.cert.id ?? null,
          papel: linha.papel === "AMBIENTAL" ? PapelPadraoLaudo.AMBIENTAL : PapelPadraoLaudo.MEDICAO,
          tipoPadrao: linha.tipoPadrao ?? linha.inst.tipoAnalisador ?? null,
          snapshot: linha.snapshot as Prisma.InputJsonValue,
        },
      });
    }

    const principal = linhas.find((l) => l.papel !== "AMBIENTAL") ?? linhas[0];
    const virarFluxo = laudo.fluxoAnalise || linhas.length > 0;
    await this.prisma.laudo.update({
      where: { id },
      data: {
        ...(virarFluxo ? { fluxoAnalise: true, tecnicoUsuarioId: laudo.tecnicoUsuarioId ?? user.userId } : {}),
        instrumentoId: principal?.inst.id ?? null,
        instrumentoSnapshot: (principal?.snapshot ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    const autor = await this.nome(user);
    await this.auditar(
      user,
      autor,
      laudo,
      "padroes",
      null,
      linhas.map((l) => l.inst.nome).join(", ") || null,
    );
    return this.listarPadroes(user, id);
  }

  /** Emite o laudo e o coloca na fila. Não aprova e não avança plano. */
  async finalizar(user: AuthUser, id: string) {
    this.exigirEdicao(user);
    const laudo = await this.carregar(user, id);
    if (laudo.statusDocumento === StatusDocumentoLaudo.FINAL) {
      throw new BadRequestException("Relatório já está final");
    }
    await this.revalidarPadroes(user.estabelecimentoId, laudo);
    const autor = await this.nome(user);
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        fluxoAnalise: true,
        statusDocumento: StatusDocumentoLaudo.FINAL,
        statusAnalise: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
        enviadoAnaliseEm: new Date(),
        enviadoAnalisePorId: user.userId,
        finalizadoPorId: user.userId,
        finalizadoPorNome: autor,
        finalizadoEm: new Date(),
        tecnicoUsuarioId: laudo.tecnicoUsuarioId ?? user.userId,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "ENVIADO", laudo.statusAnalise, StatusAnaliseLaudo.AGUARDANDO_ANALISE, null, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusAnaliseLaudo.AGUARDANDO_ANALISE);
    return updated;
  }

  async fila(user: AuthUser) {
    this.exigirDecidir(user);
    const rows = await this.prisma.laudo.findMany({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        fluxoAnalise: true,
        statusAnalise: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
      },
    });
    const ids = [...new Set(rows.map((r) => r.equipamentoId))];
    const eqApi = (this.prisma as unknown as { equipamento?: { findMany?: (q: unknown) => Promise<Array<{ id: string; tag: string; nome: string }>> } }).equipamento;
    const eqs = eqApi?.findMany && ids.length
      ? await eqApi.findMany({ where: { id: { in: ids } }, select: { id: true, tag: true, nome: true } })
      : [];
    const porId = new Map(eqs.map((e) => [e.id, e]));
    return ordenarFila(rows).map((l) => ({
      id: l.id,
      numero: l.numero,
      tipo: l.tipo,
      equipamentoTag: porId.get(l.equipamentoId)?.tag ?? "",
      equipamentoNome: porId.get(l.equipamentoId)?.nome ?? "",
      enviadoAnaliseEm: l.enviadoAnaliseEm,
      statusAnalise: l.statusAnalise,
      situacao: textoSelo(seloLaudo(l)),
      tecnicoUsuarioId: l.tecnicoUsuarioId,
      finalizadoPorId: l.finalizadoPorId,
      finalizadoPorNome: l.finalizadoPorNome,
      revisaoNumero: l.revisaoNumero,
      resultado: l.resultado,
    }));
  }

  async aprovar(
    user: AuthUser,
    id: string,
    body: { parecer?: string; resultado?: "APROVADO" | "APROVADO_COM_RESSALVAS"; justificativaRessalva?: string } = {},
  ) {
    const laudo = await this.exigirAguardando(user, id);
    const d = decisaoAprovacao({
      perfil: user.perfil,
      userId: user.userId,
      tecnicoUsuarioId: laudo.tecnicoUsuarioId,
      finalizadoPorId: laudo.finalizadoPorId,
      nivelLaudos: user.permissoesModulos?.laudos,
    });
    if (!d.ok) throw new ForbiddenException(d.message);
    if (await this.osCancelada(user, laudo.osNumero)) throw new BadRequestException(MSG_OS_CANCELADA);
    if (body.resultado === "APROVADO_COM_RESSALVAS" && !body.justificativaRessalva?.trim()) {
      throw new BadRequestException("Justificativa de ressalva obrigatória");
    }
    const autor = await this.nome(user);
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusAnalise: StatusAnaliseLaudo.APROVADO,
        analisadoEm: new Date(),
        analisadoPorId: user.userId,
        analisadoPorNome: autor,
        parecerAnalise: body.parecer?.trim() || null,
        ...(body.resultado ? { resultado: body.resultado } : {}),
        ...(body.justificativaRessalva != null ? { justificativaRessalva: body.justificativaRessalva } : {}),
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "APROVADO", laudo.statusAnalise, StatusAnaliseLaudo.APROVADO, body.parecer?.trim() || null, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusAnaliseLaudo.APROVADO);
    return updated;
  }

  async reprovar(user: AuthUser, id: string, parecer?: string) {
    const laudo = await this.exigirAguardando(user, id);
    this.exigirDecidir(user);
    if (!parecer?.trim()) throw new BadRequestException(MSG_PARECER);
    const autor = await this.nome(user);
    const texto = parecer.trim();
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusAnalise: StatusAnaliseLaudo.REPROVADO,
        analisadoEm: new Date(),
        analisadoPorId: user.userId,
        analisadoPorNome: autor,
        parecerAnalise: texto,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "REPROVADO", laudo.statusAnalise, StatusAnaliseLaudo.REPROVADO, texto, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusAnaliseLaudo.REPROVADO);
    return updated;
  }

  async devolver(user: AuthUser, id: string, motivo?: string) {
    const laudo = await this.exigirAguardando(user, id);
    this.exigirDecidir(user);
    if (!motivo?.trim()) throw new BadRequestException(MSG_MOTIVO_DEVOLVER);
    const autor = await this.nome(user);
    const texto = motivo.trim();
    const numero = laudo.numero;
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusDocumento: StatusDocumentoLaudo.RASCUNHO,
        statusAnalise: null,
        parecerAnalise: texto,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "DEVOLVIDO", laudo.statusAnalise, StatusDocumentoLaudo.RASCUNHO, texto, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusDocumentoLaudo.RASCUNHO);
    return { ...updated, numero };
  }

  async retificar(
    user: AuthUser,
    id: string,
    data: { justificativa: string; respostas?: unknown[] },
  ) {
    this.exigirDecidir(user);
    if (!data.justificativa?.trim()) throw new BadRequestException("Justificativa de retificação obrigatória");
    const laudo = await this.carregar(user, id);
    if (!laudo.fluxoAnalise) throw new BadRequestException("Retificação do fluxo de análise não se aplica a este laudo");
    if (laudo.statusDocumento !== StatusDocumentoLaudo.FINAL) {
      throw new BadRequestException("Retificação aplica-se a documento final");
    }
    if (laudo.statusAnalise !== StatusAnaliseLaudo.APROVADO && laudo.statusAnalise !== StatusAnaliseLaudo.REPROVADO) {
      throw new BadRequestException("Só laudo já decidido entra em retificação");
    }
    const autor = await this.nome(user);
    const respostasDepois = (data.respostas ?? laudo.respostas) as Prisma.InputJsonValue;
    const revisao = await this.prisma.laudoRevisao.create({
      data: {
        laudoId: laudo.id,
        autorId: user.userId,
        autorNome: autor,
        justificativa: data.justificativa.trim(),
        respostasAntes: laudo.respostas as Prisma.InputJsonValue,
        respostasDepois,
        resultadoAntes: laudo.resultado,
        resultadoDepois: laudo.resultado,
        statusAntes: laudo.statusAnalise,
        statusDepois: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
      },
    });
    const revisaoNumero = (laudo.revisaoNumero ?? 0) + 1;
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusDocumento: StatusDocumentoLaudo.FINAL,
        statusAnalise: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
        revisaoNumero,
        respostas: respostasDepois,
        analisadoEm: null,
        analisadoPorId: null,
        analisadoPorNome: null,
        parecerAnalise: null,
        enviadoAnaliseEm: new Date(),
        enviadoAnalisePorId: user.userId,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "RETIFICADO", laudo.statusAnalise, StatusAnaliseLaudo.AGUARDANDO_ANALISE, data.justificativa.trim(), user, autor);
    await this.auditar(user, autor, laudo, "revisaoNumero", String(laudo.revisaoNumero ?? 0), String(revisaoNumero));
    return { ...updated, revisaoId: revisao.id };
  }

  async reabrir(user: AuthUser, id: string, justificativa: string) {
    this.exigirDecidir(user);
    if (!justificativa?.trim()) throw new BadRequestException("Justificativa obrigatória");
    const laudo = await this.carregar(user, id);
    if (!laudo.fluxoAnalise) throw new BadRequestException("Reabertura do fluxo de análise não se aplica a este laudo");
    if (laudo.statusDocumento !== StatusDocumentoLaudo.FINAL) {
      throw new BadRequestException("Só documento final se reabre");
    }
    const autor = await this.nome(user);
    await this.prisma.laudoRevisao.create({
      data: {
        laudoId: laudo.id,
        autorId: user.userId,
        autorNome: autor,
        justificativa: justificativa.trim(),
        respostasAntes: laudo.respostas as Prisma.InputJsonValue,
        resultadoAntes: laudo.resultado,
        resultadoDepois: null,
        statusAntes: laudo.statusAnalise ?? laudo.statusDocumento,
        statusDepois: StatusDocumentoLaudo.RASCUNHO,
      },
    });
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusDocumento: StatusDocumentoLaudo.RASCUNHO,
        statusAnalise: null,
        resultado: null,
        validadeAte: null,
        visivelPortal: false,
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "REABERTO", laudo.statusAnalise, StatusDocumentoLaudo.RASCUNHO, justificativa.trim(), user, autor);
    await this.auditar(user, autor, laudo, "statusDocumento", laudo.statusDocumento, StatusDocumentoLaudo.RASCUNHO);
    return updated;
  }

  async eventos(user: AuthUser, id: string) {
    await this.carregar(user, id);
    const rows = await this.prisma.laudoAnaliseEvento.findMany({ where: { laudoId: id } });
    return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  private async revalidarPadroes(
    estabelecimentoId: string,
    laudo: { id: string; dataExecucao: Date; instrumentoId: string | null },
  ) {
    const rows = await this.prisma.laudoPadrao.findMany({ where: { laudoId: laudo.id } });
    const ids = new Set(rows.map((r) => r.instrumentoId));
    if (laudo.instrumentoId && !ids.has(laudo.instrumentoId)) {
      await this.avaliarPadrao(estabelecimentoId, laudo.instrumentoId, laudo.dataExecucao);
    }
    for (const row of rows) {
      const aval = await this.avaliarPadrao(estabelecimentoId, row.instrumentoId, laudo.dataExecucao);
      if (row.certificadoPadraoId && aval.cert.id && aval.cert.id !== row.certificadoPadraoId) {
        throw new ConflictException(MSG_CERT_REVISADO_LAUDO);
      }
    }
  }

  /** D4: padrão vencido ou sem certificado vigente na data de execução sempre bloqueia. */
  private async avaliarPadrao(estabelecimentoId: string, instrumentoId: string, dataExecucao: Date) {
    const inst = await this.prisma.instrumentoPadrao.findFirst({
      where: { id: instrumentoId, estabelecimentoId, ativo: true },
    });
    if (!inst) throw new NotFoundException("Instrumento padrão não encontrado");
    const certs = (await this.prisma.certificadoPadrao.findMany({
      where: { instrumentoId },
      include: { pontos: true },
    })) as CertLinha[];
    const folhas = certs.filter((c) => !certs.some((o) => o.revisaoDeId === c.id));
    const vigente = certificadoVigenteNaData(folhas, dataExecucao);
    if (!vigente?.id) {
      const fora = certificadoJaEmitidoForaDaVigencia(folhas, dataExecucao);
      throw new BadRequestException(
        mensagemBloqueioPadraoLaudoNovo({
          nome: inst.nome,
          nSerie: inst.nSerie,
          semCertificado: !fora,
          certificadoNumero: fora?.numero,
          validade: fora?.dataValidade,
        }),
      );
    }
    const snapshot = snapshotInstrumentoNaData({
      instrumento: inst,
      certificados: folhas,
      dataServico: dataExecucao,
      diasAlerta: 60,
    });
    return { inst, cert: vigente, snapshot };
  }

  private async exigirAguardando(user: AuthUser, id: string) {
    const laudo = await this.carregar(user, id);
    if (!laudo.fluxoAnalise || laudo.statusAnalise !== StatusAnaliseLaudo.AGUARDANDO_ANALISE) {
      throw new BadRequestException("Laudo não está aguardando análise");
    }
    return laudo;
  }

  private exigirEdicao(user: AuthUser) {
    if (!temPermissao(user.permissoesModulos, "laudos", PERMISSAO_NIVEL.EDICAO)) {
      throw new ForbiddenException("Sem permissão para emitir o laudo");
    }
  }

  private exigirDecidir(user: AuthUser) {
    const d = perfilPodeDecidir({ perfil: user.perfil, nivelLaudos: user.permissoesModulos?.laudos });
    if (!d.ok) throw new ForbiddenException(d.message);
  }

  private async osCancelada(user: AuthUser, osNumero: number | null) {
    if (osNumero == null) return false;
    const api = (this.prisma as unknown as { ordemServico?: { findFirst?: (q: unknown) => Promise<{ status?: string } | null> } }).ordemServico;
    if (!api?.findFirst) return false;
    const os = await api.findFirst({
      where: { estabelecimentoId: user.estabelecimentoId, numero: osNumero },
    });
    return os?.status === "CANCELADA";
  }

  private async carregar(user: AuthUser, id: string) {
    const laudo = await this.prisma.laudo.findFirst({
      where: { id, estabelecimentoId: user.estabelecimentoId },
    });
    if (!laudo) throw new NotFoundException("Laudo não encontrado");
    return laudo;
  }

  private async nome(user: AuthUser): Promise<string> {
    const usuario = (this.prisma as unknown as {
      usuario?: { findUnique?: (q: unknown) => Promise<{ nome?: string | null } | null> };
    }).usuario;
    if (usuario?.findUnique) {
      const u = await usuario.findUnique({ where: { id: user.userId }, select: { nome: true } });
      if (u?.nome) return u.nome;
    }
    return user.email;
  }

  private async evento(
    laudoId: string,
    acao: string,
    de: string | null,
    para: string | null,
    parecer: string | null,
    user: AuthUser,
    autor: string,
  ) {
    await this.prisma.laudoAnaliseEvento.create({
      data: { laudoId, acao, de, para, parecer, autorId: user.userId, autorNome: autor },
    });
  }

  private async auditar(
    user: AuthUser,
    autor: string,
    laudo: { id: string; versaoRegistro?: number | null },
    campo: string,
    antes: string | null,
    depois: string | null,
  ) {
    await this.prisma.registroAuditoria.create({
      data: {
        estabelecimentoId: user.estabelecimentoId,
        entidade: "Laudo",
        registroId: laudo.id,
        campo,
        valorAnterior: antes,
        valorNovo: depois,
        usuarioId: user.userId,
        usuarioNome: autor,
        versao: laudo.versaoRegistro ?? 1,
      },
    });
  }
}
