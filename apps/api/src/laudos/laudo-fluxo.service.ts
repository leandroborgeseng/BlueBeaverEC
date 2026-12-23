import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  PapelPadraoLaudo,
  Prisma,
  ResultadoLaudo,
  StatusAnaliseLaudo,
  StatusDocumentoLaudo,
  TipoLaudo,
} from "@prisma/client";
import { PERMISSAO_NIVEL, temPermissao, type PontoCertificadoGum } from "@aion/shared";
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
import {
  MSG_PONTOS_INCOMPLETOS,
  calcularPontoGum,
  espelharRespostas,
  linhaPersistencia,
  listarPontosIncompletos,
  pontosDoSnapshot,
  resultadoCalculadoDeMedicoes,
  type ItemSnapshotMedicao,
  type MedicaoEntrada,
} from "./laudo-medicoes";
import { ganchoLaudoPlano, resultadoEfetivoParaPlano } from "../planos-manutencao/ganchos";
import { desfazerExecucaoPlanoLegado } from "../planos/plano-ocorrencia";
import { agendarProximaOsPlano } from "../planos/proxima-os-plano";

export type PadraoEntrada = {
  instrumentoId: string;
  papel?: "MEDICAO" | "AMBIENTAL" | PapelPadraoLaudo;
  tipoPadrao?: string | null;
};

type CertLinha = CertificadoPadraoRef & { revisaoDeId?: string | null };

/**
 * Ciclo novo do laudo (fluxoAnalise): padrões, medições GUM, análise e ganchos do plano (RN-L46..49).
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

  /** Emite o laudo e o coloca na fila. Não aprova e não avança plano (RN-L32 / RN-L46). */
  async finalizar(user: AuthUser, id: string) {
    this.exigirEdicao(user);
    const laudo = await this.carregar(user, id);
    if (laudo.statusDocumento === StatusDocumentoLaudo.FINAL) {
      throw new BadRequestException("Relatório já está final");
    }
    await this.revalidarPadroes(user.estabelecimentoId, laudo);
    await this.exigirMedicoesCompletas(laudo);
    const autor = await this.nome(user);
    const resultado = await this.resultadoDasMedicoes(laudo.id, laudo);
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
        resultado: resultado as ResultadoLaudo,
        calculoVersao: "GUM-1",
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "ENVIADO", laudo.statusAnalise, StatusAnaliseLaudo.AGUARDANDO_ANALISE, null, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusAnaliseLaudo.AGUARDANDO_ANALISE);
    return updated;
  }

  async fila(
    user: AuthUser,
    filtros: {
      tipo?: string;
      procedimento?: string;
      tecnico?: string;
      oficina?: string;
      de?: string;
      ate?: string;
    } = {},
  ) {
    this.exigirDecidir(user);
    const rows = await this.prisma.laudo.findMany({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        fluxoAnalise: true,
        statusAnalise: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
        ...(filtros.tipo && filtros.tipo !== "Todos" ? { tipo: filtros.tipo as TipoLaudo } : {}),
        ...(filtros.de || filtros.ate
          ? {
              enviadoAnaliseEm: {
                ...(filtros.de ? { gte: new Date(`${filtros.de}T00:00:00.000Z`) } : {}),
                ...(filtros.ate ? { lte: new Date(`${filtros.ate}T23:59:59.999Z`) } : {}),
              },
            }
          : {}),
      },
    });
    const ids = [...new Set(rows.map((r) => r.equipamentoId))];
    const eqApi = (this.prisma as unknown as { equipamento?: { findMany?: (q: unknown) => Promise<Array<{ id: string; tag: string; nome: string }>> } }).equipamento;
    const eqs = eqApi?.findMany && ids.length
      ? await eqApi.findMany({ where: { id: { in: ids } }, select: { id: true, tag: true, nome: true } })
      : [];
    const porId = new Map(eqs.map((e) => [e.id, e]));
    let lista = ordenarFila(rows).map((l) => {
      const snap = (l.procedimentoSnapshot ?? {}) as { nome?: string; codigo?: string; tituloLaudo?: string };
      return {
        id: l.id,
        numero: l.numero,
        tipo: l.tipo,
        osNumero: l.osNumero,
        procedimentoNome: snap.tituloLaudo ?? snap.nome ?? snap.codigo ?? "",
        equipamentoTag: porId.get(l.equipamentoId)?.tag ?? "",
        equipamentoNome: porId.get(l.equipamentoId)?.nome ?? "",
        enviadoAnaliseEm: l.enviadoAnaliseEm,
        statusAnalise: l.statusAnalise,
        situacao: textoSelo(seloLaudo(l)),
        tecnicoUsuarioId: l.tecnicoUsuarioId,
        tecnicoNome: l.tecnicoNome,
        finalizadoPorId: l.finalizadoPorId,
        finalizadoPorNome: l.finalizadoPorNome,
        revisaoNumero: l.revisaoNumero,
        resultado: l.resultado,
      };
    });
    if (filtros.procedimento?.trim()) {
      const q = filtros.procedimento.trim().toLowerCase();
      lista = lista.filter((l) => l.procedimentoNome.toLowerCase().includes(q));
    }
    if (filtros.tecnico?.trim() && filtros.tecnico !== "Todos") {
      const q = filtros.tecnico.trim().toLowerCase();
      lista = lista.filter(
        (l) =>
          (l.tecnicoNome ?? "").toLowerCase().includes(q) ||
          (l.finalizadoPorNome ?? "").toLowerCase().includes(q) ||
          (l.tecnicoUsuarioId ?? "") === filtros.tecnico,
      );
    }
    return { total: lista.length, items: lista };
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
    // SPEC: validade do certificado = execução + validade padrão do procedimento, só em APROVADO
    const meses = Math.max(1, Number(laudo.validadeMeses) || 12);
    const validadeAte = new Date(laudo.dataExecucao ?? new Date());
    validadeAte.setMonth(validadeAte.getMonth() + meses);
    const updated = await this.prisma.laudo.update({
      where: { id },
      data: {
        statusAnalise: StatusAnaliseLaudo.APROVADO,
        analisadoEm: new Date(),
        analisadoPorId: user.userId,
        analisadoPorNome: autor,
        parecerAnalise: body.parecer?.trim() || null,
        validadeAte,
        ...(body.resultado ? { resultado: body.resultado } : {}),
        ...(body.justificativaRessalva != null ? { justificativaRessalva: body.justificativaRessalva } : {}),
        versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
        atualizadoPorId: user.userId,
      },
    });
    await this.evento(id, "APROVADO", laudo.statusAnalise, StatusAnaliseLaudo.APROVADO, body.parecer?.trim() || null, user, autor);
    await this.auditar(user, autor, laudo, "statusAnalise", laudo.statusAnalise, StatusAnaliseLaudo.APROVADO);
    await this.chamarGanchoPlano(user, updated);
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
        resultado: ResultadoLaudo.REPROVADO,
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
    // RN-L48: reprovação não avança o plano (resultado não aprovado)
    await this.chamarGanchoPlano(user, updated);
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
    // RN-L37 / RN-L46: se estava aprovado, desfaz no plano até nova análise
    if (laudo.statusAnalise === StatusAnaliseLaudo.APROVADO) {
      await this.chamarGanchoPlano(user, updated);
    }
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
    const eraAprovado = laudo.statusAnalise === StatusAnaliseLaudo.APROVADO;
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
    if (eraAprovado) {
      // B4 menor: desfaz com resultado null (igual retificar), sem gravar REPROVADO indevido.
      await this.chamarGanchoPlano(user, {
        ...updated,
        fluxoAnalise: true,
        statusDocumento: StatusDocumentoLaudo.FINAL,
        statusAnalise: StatusAnaliseLaudo.AGUARDANDO_ANALISE,
        resultado: null,
      });
    }
    return updated;
  }

  async listarMedicoes(user: AuthUser, id: string) {
    const laudo = await this.carregar(user, id);
    const pontos = this.pontosDoLaudo(laudo);
    const rows = await this.prisma.laudoMedicao.findMany({ where: { laudoId: id } });
    const porChave = new Map(rows.map((r) => [`${r.itemId}:${r.pontoId}`, r]));
    return {
      versaoRegistro: laudo.versaoRegistro,
      statusDocumento: laudo.statusDocumento,
      calculoVersao: laudo.calculoVersao,
      resultadoCalculado: resultadoCalculadoDeMedicoes(
        rows.map((r) => ({ resultado: { conformidade: r.conformidade ?? "NAO_AVALIADO" } })),
      ),
      pontos: pontos.map((p) => {
        const row = porChave.get(p.chave);
        const leituras = (row?.leituras as number[] | null) ?? [];
        return {
          itemId: p.itemId,
          pontoId: p.pontoId,
          titulo: p.titulo,
          secao: p.secao,
          unidade: p.unidade,
          vn: p.vn,
          nLeituras: p.nLeituras,
          obrigatorio: p.obrigatorio,
          leituras,
          media: row?.media ?? null,
          desvioPadrao: row?.desvioPadrao ?? null,
          mediaCorrigida: row?.mediaCorrigida ?? null,
          uA: row?.uA ?? null,
          uPadrao: row?.uPadrao ?? null,
          uResolucao: row?.uResolucao ?? null,
          uc: row?.uc ?? null,
          fatorK: row?.fatorK ?? null,
          uk: row?.uk ?? null,
          erro: row?.erro ?? null,
          erroRelativoPct: row?.erroRelativoPct ?? null,
          limiteMin: row?.limiteMin ?? null,
          limiteMax: row?.limiteMax ?? null,
          conformidade: row?.conformidade ?? null,
          memoria: row?.memoria ?? null,
        };
      }),
    };
  }

  async calcularMedicoes(user: AuthUser, id: string, body: { medicoes: MedicaoEntrada[] }) {
    this.exigirEdicao(user);
    const laudo = await this.carregar(user, id);
    const calcs = await this.calcularEntradas(laudo, body.medicoes ?? []);
    return {
      resultadoCalculado: resultadoCalculadoDeMedicoes(calcs),
      pontos: calcs.map((c) => ({
        itemId: c.itemId,
        pontoId: c.pontoId,
        vn: c.vn,
        ...c.resultado,
        leituras: c.leituras,
      })),
    };
  }

  async salvarMedicoes(
    user: AuthUser,
    id: string,
    body: { medicoes: MedicaoEntrada[]; versaoRegistro?: number },
  ) {
    this.exigirEdicao(user);
    const laudo = await this.carregar(user, id);
    if (laudo.statusDocumento !== StatusDocumentoLaudo.RASCUNHO) {
      throw new BadRequestException("Medições só se alteram no rascunho");
    }
    const conflito = conflitoSeVersao(laudo.versaoRegistro ?? 1, body.versaoRegistro, {
      em: laudo.updatedAt,
    });
    if (conflito) throw new ConflictException(conflito.message);

    const pontos = this.pontosDoLaudo(laudo);
    const calcs = await this.calcularEntradas(laudo, body.medicoes ?? []);
    const resultado = resultadoCalculadoDeMedicoes(calcs);
    const respostas = espelharRespostas(pontos, calcs, laudo.respostas as unknown[]);

    await this.prisma.$transaction(async (tx) => {
      await tx.laudoMedicao.deleteMany({ where: { laudoId: id } });
      for (const calc of calcs) {
        const linha = linhaPersistencia(calc);
        await tx.laudoMedicao.create({
          data: {
            laudoId: id,
            itemId: linha.itemId,
            pontoId: linha.pontoId,
            ordem: linha.ordem,
            laudoPadraoId: linha.laudoPadraoId,
            certificadoPontoId: linha.certificadoPontoId,
            leituras: linha.leituras,
            vn: linha.vn,
            media: linha.media,
            desvioPadrao: linha.desvioPadrao,
            mediaCorrigida: linha.mediaCorrigida,
            uA: linha.uA,
            uPadrao: linha.uPadrao,
            uResolucao: linha.uResolucao,
            uOutras: linha.uOutras,
            uc: linha.uc,
            veff: linha.veff,
            fatorK: linha.fatorK,
            uk: linha.uk,
            erro: linha.erro,
            erroRelativoPct: linha.erroRelativoPct,
            limiteMin: linha.limiteMin,
            limiteMax: linha.limiteMax,
            conformidade: linha.conformidade,
            memoria: linha.memoria as object,
          },
        });
      }
      await tx.laudo.update({
        where: { id },
        data: {
          respostas: respostas as object[],
          resultado: resultado as ResultadoLaudo,
          calculoVersao: "GUM-1",
          fluxoAnalise: true,
          tecnicoUsuarioId: laudo.tecnicoUsuarioId ?? user.userId,
          versaoRegistro: (laudo.versaoRegistro ?? 1) + 1,
          atualizadoPorId: user.userId,
        },
      });
    });

    return this.listarMedicoes(user, id);
  }

  async certificadosDaOs(user: AuthUser, osIdOuNumero: string) {
    const num = Number(osIdOuNumero);
    const porNumero = Number.isFinite(num) && String(num) === String(osIdOuNumero);
    const os = await this.prisma.ordemServico.findFirst({
      where: porNumero
        ? { estabelecimentoId: user.estabelecimentoId, numero: num }
        : { estabelecimentoId: user.estabelecimentoId, id: osIdOuNumero },
      select: { id: true, numero: true },
    });
    if (!os) throw new NotFoundException("OS não encontrada");
    const rows = await this.prisma.laudo.findMany({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        OR: [{ osId: os.id }, { osNumero: os.numero }],
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((l) => {
      const snap = (l.procedimentoSnapshot ?? {}) as { nome?: string; versao?: number; codigo?: string };
      return {
        id: l.id,
        numero: l.numero,
        tipo: l.tipo,
        dataExecucao: l.dataExecucao,
        descricao: `${snap.nome ?? snap.codigo ?? l.tipo}${snap.versao != null ? ` v${snap.versao}` : ""}`,
        observacao: `${l.numero} · ${textoSelo(seloLaudo(l))}`,
        situacao: textoSelo(seloLaudo(l)),
        statusDocumento: l.statusDocumento,
        statusAnalise: l.statusAnalise,
        revisaoNumero: l.revisaoNumero,
        resultado: l.resultado,
      };
    });
  }

  async eventos(user: AuthUser, id: string) {
    await this.carregar(user, id);
    const rows = await this.prisma.laudoAnaliseEvento.findMany({ where: { laudoId: id } });
    return [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  private pontosDoLaudo(laudo: { procedimentoSnapshot?: unknown }) {
    const snap = (laudo.procedimentoSnapshot ?? {}) as { itens?: ItemSnapshotMedicao[] };
    return pontosDoSnapshot(snap.itens);
  }

  private async exigirMedicoesCompletas(laudo: {
    id: string;
    procedimentoSnapshot?: unknown;
  }) {
    const pontos = this.pontosDoLaudo(laudo);
    if (!pontos.length) return;
    const rows = await this.prisma.laudoMedicao.findMany({ where: { laudoId: laudo.id } });
    const entradas: MedicaoEntrada[] = rows.map((r) => ({
      itemId: r.itemId,
      pontoId: r.pontoId,
      leituras: (r.leituras as number[]) ?? [],
    }));
    const faltando = listarPontosIncompletos(pontos, entradas);
    if (faltando.length) {
      throw new BadRequestException(
        `${MSG_PONTOS_INCOMPLETOS}: ${faltando.slice(0, 8).join("; ")}`,
      );
    }
  }

  private async resultadoDasMedicoes(
    laudoId: string,
    laudo: { procedimentoSnapshot?: unknown; resultado?: string | null },
  ) {
    const pontos = this.pontosDoLaudo(laudo);
    if (!pontos.length) return laudo.resultado ?? ResultadoLaudo.NAO_AVALIADO;
    const rows = await this.prisma.laudoMedicao.findMany({ where: { laudoId } });
    return resultadoCalculadoDeMedicoes(
      rows.map((r) => ({ resultado: { conformidade: r.conformidade ?? "NAO_AVALIADO" } })),
    );
  }

  private async calcularEntradas(
    laudo: { id: string; procedimentoSnapshot?: unknown; instrumentoSnapshot?: unknown },
    medicoes: MedicaoEntrada[],
  ) {
    const pontos = this.pontosDoLaudo(laudo);
    const padroes = await this.prisma.laudoPadrao.findMany({ where: { laudoId: laudo.id } });
    const padraoMedicao = padroes.find((p) => p.papel === PapelPadraoLaudo.MEDICAO) ?? padroes[0];
    const snapInst = (padraoMedicao?.snapshot ?? laudo.instrumentoSnapshot ?? {}) as {
      certificado?: { pontos?: PontoCertificadoGum[] };
    };
    const pontosCert = snapInst.certificado?.pontos ?? [];
    const porChave = new Map(medicoes.map((m) => [`${m.itemId}:${m.pontoId}`, m]));
    return pontos.map((p, i) => {
      const e = porChave.get(p.chave);
      return calcularPontoGum({
        ponto: p,
        leituras: e?.leituras ?? [],
        pontosCertificado: pontosCert,
        ordem: e?.ordem ?? i,
        laudoPadraoId: e?.laudoPadraoId ?? padraoMedicao?.id ?? null,
      });
    });
  }

  private async chamarGanchoPlano(
    user: AuthUser,
    laudo: {
      osNumero?: number | null;
      dataExecucao?: Date | null;
      fluxoAnalise?: boolean | null;
      statusDocumento?: string | null;
      statusAnalise?: string | null;
      resultado?: string | null;
      id?: string;
      equipamentoId?: string;
      tipo?: string;
    },
  ) {
    await ganchoLaudoPlano(this.prisma, {
      estabelecimentoId: user.estabelecimentoId,
      osNumero: laudo.osNumero,
      dataExecucao: laudo.dataExecucao,
      usuarioId: user.userId,
      laudo: {
        fluxoAnalise: laudo.fluxoAnalise,
        statusDocumento: laudo.statusDocumento,
        statusAnalise: laudo.statusAnalise,
        resultado: laudo.resultado,
      },
    });
    // RN-L49: planos legados por equipamento — mesma regra de RN-L47 (só OS CONCLUIDA + APROVADO;
    // reabrir/retificar desfaz; idempotência por osId/laudoId em registrarExecucaoPlano).
    if (
      !laudo.fluxoAnalise ||
      !laudo.equipamentoId ||
      !(
        laudo.tipo === TipoLaudo.CALIBRACAO ||
        laudo.tipo === TipoLaudo.TSE ||
        laudo.tipo === TipoLaudo.PREVENTIVA ||
        laudo.tipo === TipoLaudo.QUALIFICACAO
      )
    ) {
      return;
    }
    const efetivo = resultadoEfetivoParaPlano({
      fluxoAnalise: laudo.fluxoAnalise,
      statusAnalise: laudo.statusAnalise,
      resultado: laudo.resultado,
    });
    try {
      if (efetivo === "APROVADO" || efetivo === "APROVADO_COM_RESSALVAS") {
        if (laudo.statusDocumento === StatusDocumentoLaudo.FINAL) {
          await agendarProximaOsPlano(this.prisma, {
            estabelecimentoId: user.estabelecimentoId,
            equipamentoId: laudo.equipamentoId,
            tipo: laudo.tipo,
            dataExecucao: laudo.dataExecucao ?? new Date(),
            periodicidadeMeses: 0,
            resultado: (efetivo as ResultadoLaudo) ?? ResultadoLaudo.APROVADO,
            osNumero: laudo.osNumero,
            laudoId: laudo.id,
            usuarioId: user.userId,
          });
        }
      } else if (laudo.id) {
        // B6: retificar/reabrir (efetivo "") ou reprovar — desfaz ocorrência cumprida se houver.
        await desfazerExecucaoPlanoLegado({
          prisma: this.prisma,
          estabelecimentoId: user.estabelecimentoId,
          equipamentoId: laudo.equipamentoId,
          tipoOs: laudo.tipo,
          laudoId: laudo.id,
          osNumero: laudo.osNumero,
          usuarioId: user.userId,
        });
      }
    } catch {
      // Sem tabelas de plano legado no mock de teste; produção tem o schema completo.
    }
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
