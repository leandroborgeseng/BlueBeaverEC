import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import {
  AbrangenciaPlano,
  type Prisma,
  SituacaoEquipamento,
  StatusPlanoInstancia,
  StatusPlanoManutencao,
  TipoAtividadePlano,
} from "@prisma/client";
import { formatarDataCivil } from "@aion/shared";
import type { AuthUser } from "../auth/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { carregarEstado, gravarEstado } from "./estado-prisma";
import { anteciparItem, gerarDia, reativarDatas } from "./fluxo";
import {
  camposObrigatoriosPlano,
  celulaPrevisto,
  cmpData,
  diffCampos,
  isoDeGravado,
  isoHoje,
  podeProgramarPlano,
  previaDatas,
  resumirPeriodicidade,
  rotuloSituacaoItem,
  dentroDaJanelaAviso,
  type ParametroProxima,
  type Unidade,
} from "./regras";
import { conflitoSeVersao, linhasAuditoria } from "../workspace/registro-versao";

const CAMPOS = [
  "descricao", "status", "abrirComoExterna", "abrangencia", "rondaSetores", "rondaEquipamentos",
  "tipoAtividade", "oficina", "prioridade", "responsavelId", "ocorrenciaPadrao", "causaPadrao",
  "pendenciaPadrao", "procedimentoId", "fornecedorServicoExternoId", "contratoId", "observacao",
  "exigirChecklist", "monitoramentoCorporativo", "usaPeriodicidadeTempo", "periodicidadeAcordadaFornecedor",
  "periodicidadeValor", "periodicidadeUnidade", "notificarDiasAntes", "periodicidadeIdealValor",
  "periodicidadeIdealUnidade", "notificarIdealDiasAntes", "regraSabado", "regraDomingo", "regraFeriado",
  "usarFechamentoQualquerOs", "parametroProxima", "usaContador", "emailsExternos",
] as const;

export const MSG_FECHAMENTO_QUALQUER_OS = "Indisponível: a próxima data só avança com laudo aprovado";

export function rejeitarFechamentoQualquerOs(input: Record<string, unknown>) {
  if (input.usarFechamentoQualquerOs === true) {
    throw new BadRequestException({
      message: MSG_FECHAMENTO_QUALQUER_OS,
      campos: { usarFechamentoQualquerOs: MSG_FECHAMENTO_QUALQUER_OS },
    });
  }
}

export function assertPrograma(user: { perfil: string }) {
  if (!podeProgramarPlano(user.perfil)) {
    throw new ForbiddenException("Só gestor, engenheiro ou administrador pode programar planos");
  }
}

function minutosDeHora(texto: string): number {
  const m = /^(\d{1,4}):([0-5]\d)$/.exec(texto.trim());
  if (!m) throw new BadRequestException("Quantidade de horas no formato hh:mm");
  return Number(m[1]) * 60 + Number(m[2]);
}

function horaDeMinutos(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

@Injectable()
export class PlanosManutencaoService {
  private readonly log = new Logger(PlanosManutencaoService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron("30 5 * * *", { timeZone: "America/Sao_Paulo" })
  async cronGerarOs() {
    if (process.env.PLANOS_CRON === "0") return;
    const estabs = await this.prisma.estabelecimento.findMany({ where: { ativo: true }, select: { id: true } });
    for (const e of estabs) {
      try {
        await this.gerarDoEstabelecimento(e.id, null);
      } catch (err) {
        this.log.error(`Falha ao gerar OS dos planos em ${e.id}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }

  async gerarDoEstabelecimento(estabelecimentoId: string, usuarioId: string | null) {
    const antes = await carregarEstado(this.prisma, estabelecimentoId, isoHoje());
    const { estado, criadas } = gerarDia(antes, usuarioId);
    await gravarEstado(this.prisma, antes, estado, usuarioId);
    return { criadas: criadas.length };
  }

  async gerarOsDia(user: AuthUser) {
    return this.gerarDoEstabelecimento(user.estabelecimentoId, user.userId);
  }

  private async planoOu404(estabelecimentoId: string, id: string) {
    const plano = await this.prisma.planoManutencao.findFirst({ where: { id, estabelecimentoId } });
    if (!plano) throw new NotFoundException("Plano não encontrado");
    return plano;
  }

  private async proximoCodigo(estabelecimentoId: string) {
    const row = await this.prisma.contadorSequencia.upsert({
      where: { estabelecimentoId_chave: { estabelecimentoId, chave: "PLANO_MANUTENCAO" } },
      create: { estabelecimentoId, chave: "PLANO_MANUTENCAO", valor: 1 },
      update: { valor: { increment: 1 } },
    });
    return row.valor;
  }

  private async registrar(
    planoId: string,
    tipo: string,
    tabela: "PLANO" | "ITEM",
    alteracoes: Array<{ campo: string; de: unknown; para: unknown }>,
    usuarioId: string | null,
    itemId?: string | null,
  ) {
    if (!alteracoes.length && tipo === "ALTERACAO") return;
    await this.prisma.planoManutencaoLog.create({
      data: {
        planoId,
        itemId: itemId ?? null,
        usuarioId,
        tipo: tipo as never,
        tabela,
        alteracoes: alteracoes as unknown as Prisma.InputJsonValue,
      },
    });
  }

  private validar(input: Record<string, unknown>) {
    const campos = camposObrigatoriosPlano({
      descricao: input.descricao as string,
      abrangencia: input.abrangencia as string,
      oficina: input.oficina as string,
      tipoAtividade: input.tipoAtividade as string,
      responsavelId: input.responsavelId as string,
      usaPeriodicidadeTempo: input.usaPeriodicidadeTempo as boolean,
      periodicidadeValor: input.periodicidadeValor as number,
      periodicidadeUnidade: input.periodicidadeUnidade as string,
      parametroProxima: input.parametroProxima as string,
      rondaSetores: input.rondaSetores as string,
      rondaEquipamentos: input.rondaEquipamentos as string,
    });
    if (Object.keys(campos).length) {
      throw new BadRequestException({ message: "Revise os campos obrigatórios", campos });
    }
  }

  private async assertProcedimento(estabelecimentoId: string, id?: string | null) {
    if (!id) return;
    const p = await this.prisma.procedimentoLaudo.findFirst({ where: { id, estabelecimentoId } });
    if (!p || !p.ativo) throw new BadRequestException({ message: "Procedimento inativo ou inexistente", campos: { procedimentoId: "Escolha um procedimento ativo" } });
  }

  async listar(user: AuthUser, q: Record<string, string | undefined>) {
    const page = Math.max(1, Number(q.page ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(q.pageSize ?? 100)));
    const where: Prisma.PlanoManutencaoWhereInput = { estabelecimentoId: user.estabelecimentoId };
    if (q.situacao === "inativos") where.status = StatusPlanoManutencao.INATIVO;
    else if (q.situacao !== "todos") where.status = { in: [StatusPlanoManutencao.ATIVO, StatusPlanoManutencao.PAUSADO] };
    if (q.oficina) where.oficina = { equals: q.oficina, mode: "insensitive" };
    if (q.abrangencia) where.abrangencia = q.abrangencia as AbrangenciaPlano;
    if (q.exibir === "vinculados") where.vinculoGrupoId = { not: null };
    if (q.exibir === "nao-vinculados") where.vinculoGrupoId = null;
    if (q.semResponsavel === "1") where.responsavelId = null;
    const texto = q.q?.trim();
    const em = q.em ?? "descricao";
    if (texto) {
      if (em === "oficina") where.oficina = { contains: texto, mode: "insensitive" };
      else if (em === "responsavel") where.responsavel = { nome: { contains: texto, mode: "insensitive" } };
      else if (em === "equipamento") {
        where.itens = { some: { ativo: true, equipamento: { OR: [{ tag: { contains: texto, mode: "insensitive" } }, { nome: { contains: texto, mode: "insensitive" } }] } } };
      } else if (em === "setor") {
        where.itens = { some: { ativo: true, setor: { nome: { contains: texto, mode: "insensitive" } } } };
      } else where.descricao = { contains: texto, mode: "insensitive" };
    }
    const eq: Prisma.EquipamentoWhereInput = {};
    if (q.tag) eq.tag = { contains: q.tag, mode: "insensitive" };
    if (q.patrimonio) eq.patrimonio = { contains: q.patrimonio, mode: "insensitive" };
    if (q.nSerie) eq.nSerie = { contains: q.nSerie, mode: "insensitive" };
    if (q.modelo) eq.modelo = { nome: { contains: q.modelo, mode: "insensitive" } };
    if (q.equipamentoId) eq.id = q.equipamentoId;
    if (Object.keys(eq).length) where.itens = { some: { ativo: true, equipamento: eq } };
    if (q.setorId) where.itens = { some: { ativo: true, OR: [{ setorId: q.setorId }, { equipamento: { setorId: q.setorId } }] } };

    const [total, rows] = await Promise.all([
      this.prisma.planoManutencao.count({ where }),
      this.prisma.planoManutencao.findMany({
        where,
        include: { responsavel: { select: { id: true, nome: true } }, _count: { select: { itens: { where: { ativo: true } } } } },
        orderBy: [{ oficina: "asc" }, { codigo: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      page,
      pageSize,
      total,
      items: rows.map((p) => ({
        id: p.id,
        codigo: p.codigo,
        descricao: p.descricao,
        oficina: p.oficina,
        abrangencia: p.abrangencia,
        status: p.status,
        periodicidade: resumirPeriodicidade(p.periodicidadeValor, p.periodicidadeUnidade),
        itens: p._count.itens,
        responsavel: p.responsavel?.nome ?? null,
        vinculado: Boolean(p.vinculoGrupoId),
      })),
    };
  }

  async criar(user: AuthUser, input: Record<string, unknown>) {
    assertPrograma(user);
    rejeitarFechamentoQualquerOs(input);
    this.validar(input);
    await this.assertProcedimento(user.estabelecimentoId, input.procedimentoId as string | undefined);
    const codigo = await this.proximoCodigo(user.estabelecimentoId);
    const data = this.dados(input, user.estabelecimentoId, codigo, user.userId);
    const plano = await this.prisma.planoManutencao.create({ data });
    await this.registrar(plano.id, "INCLUSAO", "PLANO", [{ campo: "descricao", de: null, para: plano.descricao }], user.userId);
    return plano;
  }

  private dados(input: Record<string, unknown>, estabelecimentoId: string, codigo: number, createdById: string): Prisma.PlanoManutencaoCreateInput {
    const str = (k: string) => {
      const v = input[k];
      return typeof v === "string" && v.trim() ? v.trim() : null;
    };
    const num = (k: string) => {
      const v = input[k];
      return typeof v === "number" && Number.isFinite(v) ? v : null;
    };
    return {
      estabelecimento: { connect: { id: estabelecimentoId } },
      codigo,
      descricao: String(input.descricao).trim(),
      status: (input.status as StatusPlanoManutencao) ?? StatusPlanoManutencao.ATIVO,
      abrirComoExterna: Boolean(input.abrirComoExterna),
      abrangencia: input.abrangencia as AbrangenciaPlano,
      rondaSetores: (str("rondaSetores") as never) ?? undefined,
      rondaEquipamentos: (str("rondaEquipamentos") as never) ?? undefined,
      tipoAtividade: input.tipoAtividade as TipoAtividadePlano,
      oficina: String(input.oficina).trim(),
      prioridade: (input.prioridade as never) ?? "MEDIA",
      responsavel: input.responsavelId ? { connect: { id: String(input.responsavelId) } } : undefined,
      ocorrenciaPadrao: str("ocorrenciaPadrao"),
      causaPadrao: str("causaPadrao"),
      pendenciaPadrao: str("pendenciaPadrao"),
      procedimento: input.procedimentoId ? { connect: { id: String(input.procedimentoId) } } : undefined,
      fornecedorServicoExterno: input.fornecedorServicoExternoId ? { connect: { id: String(input.fornecedorServicoExternoId) } } : undefined,
      contrato: input.contratoId ? { connect: { id: String(input.contratoId) } } : undefined,
      observacao: str("observacao"),
      exigirChecklist: Boolean(input.exigirChecklist),
      monitoramentoCorporativo: Boolean(input.monitoramentoCorporativo),
      usaPeriodicidadeTempo: input.usaPeriodicidadeTempo !== false,
      periodicidadeAcordadaFornecedor: Boolean(input.periodicidadeAcordadaFornecedor),
      periodicidadeValor: num("periodicidadeValor"),
      periodicidadeUnidade: (str("periodicidadeUnidade") as never) ?? undefined,
      notificarDiasAntes: num("notificarDiasAntes"),
      periodicidadeIdealValor: num("periodicidadeIdealValor"),
      periodicidadeIdealUnidade: (str("periodicidadeIdealUnidade") as never) ?? undefined,
      notificarIdealDiasAntes: num("notificarIdealDiasAntes"),
      regraSabado: (str("regraSabado") as never) ?? undefined,
      regraDomingo: (str("regraDomingo") as never) ?? undefined,
      regraFeriado: (str("regraFeriado") as never) ?? undefined,
      usarFechamentoQualquerOs: Boolean(input.usarFechamentoQualquerOs),
      parametroProxima: (str("parametroProxima") as never) ?? undefined,
      usaContador: false,
      emailsExternos: str("emailsExternos"),
      createdBy: { connect: { id: createdById } },
    };
  }

  async obter(user: AuthUser, id: string) {
    const plano = await this.prisma.planoManutencao.findFirst({
      where: { id, estabelecimentoId: user.estabelecimentoId },
      include: {
        responsavel: { select: { id: true, nome: true } },
        procedimento: { select: { id: true, nome: true, ativo: true } },
        itens: {
          where: { ativo: true },
          include: {
            equipamento: { select: { id: true, tag: true, nome: true, nSerie: true, situacao: true, setor: { select: { id: true, nome: true } }, modelo: { select: { id: true, nome: true } } } },
            setor: { select: { id: true, nome: true } },
            procedimento: { select: { id: true, nome: true } },
            osAberta: { select: { id: true, numero: true, codigo: true, status: true } },
            legado: { select: { id: true, tipo: true, proximaData: true, status: true } },
          },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!plano) throw new NotFoundException("Plano não encontrado");
    const hoje = isoHoje();
    const aguardando = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: { planoId: id, status: { in: ["AGUARDANDO_LAUDO", "BLOQUEADA"] } },
      select: { itemId: true, status: true },
    });
    return {
      ...plano,
      periodicidade: resumirPeriodicidade(plano.periodicidadeValor, plano.periodicidadeUnidade),
      itens: plano.itens.map((i) => {
        const prox = isoDeGravado(i.proximaData);
        const bloqueada = aguardando.some((a) => a.itemId === i.id && a.status === "BLOQUEADA");
        const aguarda = aguardando.some((a) => a.itemId === i.id && a.status === "AGUARDANDO_LAUDO");
        const suspenso = i.suspenso || i.equipamento?.situacao === "INATIVO" || i.equipamento?.situacao === "ARQUIVADO";
        return {
          ...i,
          proximaData: prox,
          proximaDataOriginal: isoDeGravado(i.proximaDataOriginal),
          codigo: i.equipamento?.tag ?? i.setor?.nome ?? "—",
          nSerie: i.equipamento?.nSerie ?? "—",
          descricao: i.equipamento?.nome ?? i.setor?.nome ?? "—",
          setorAtual: i.equipamento?.setor?.nome ?? i.setor?.nome ?? "—",
          situacao: rotuloSituacaoItem({
            suspenso,
            bloqueada,
            aguardandoLaudo: aguarda,
            osAberta: Boolean(i.osAberta),
            dataProgramada: prox,
            hoje,
            notificarDiasAntes: plano.notificarDiasAntes,
          }),
          avisoLegado: i.legado
            ? null
            : undefined,
        };
      }),
    };
  }

  async alterar(user: AuthUser, id: string, input: Record<string, unknown>) {
    assertPrograma(user);
    rejeitarFechamentoQualquerOs(input);
    const atual = await this.planoOu404(user.estabelecimentoId, id);
    const editor = atual.atualizadoPorId
      ? await this.prisma.usuario.findUnique({ where: { id: atual.atualizadoPorId }, select: { nome: true } })
      : null;
    const conflito = conflitoSeVersao(atual.versaoRegistro ?? 1, input.versaoRegistro, {
      nome: editor?.nome,
      em: atual.updatedAt,
      forcar: input.forcar === true,
    });
    if (conflito) {
      const antes = Object.fromEntries(CAMPOS.map((c) => [c, (atual as Record<string, unknown>)[c] ?? null]));
      const depois = { ...antes };
      for (const c of CAMPOS) if (input[c] !== undefined) depois[c] = input[c];
      const diferencas = linhasAuditoria(antes, depois, [...CAMPOS]).map(
        (l) => `${l.campo}: ${l.valorAnterior ?? "—"} → ${l.valorNovo ?? "—"}`,
      );
      throw new ConflictException({ ...conflito, diferencas });
    }
    const merged = { ...atual, ...input };
    this.validar(merged as unknown as Record<string, unknown>);
    if (input.abrangencia && input.abrangencia !== atual.abrangencia) {
      const gerou = await this.prisma.ordemServico.count({ where: { planoManutencaoId: id } });
      if (gerou) throw new ConflictException("A abrangência não muda depois que o plano gerou OS");
    }
    if (input.procedimentoId) await this.assertProcedimento(user.estabelecimentoId, String(input.procedimentoId));
    const antes = Object.fromEntries(CAMPOS.map((c) => [c, (atual as Record<string, unknown>)[c] ?? null]));
    const data: Prisma.PlanoManutencaoUpdateInput = {};
    for (const c of CAMPOS) {
      if (input[c] !== undefined) (data as Record<string, unknown>)[c] = input[c] === "" ? null : input[c];
    }
    if (input.responsavelId !== undefined) {
      data.responsavel = input.responsavelId ? { connect: { id: String(input.responsavelId) } } : { disconnect: true };
      delete (data as { responsavelId?: unknown }).responsavelId;
    }
    if (input.procedimentoId !== undefined) {
      data.procedimento = input.procedimentoId ? { connect: { id: String(input.procedimentoId) } } : { disconnect: true };
      delete (data as { procedimentoId?: unknown }).procedimentoId;
    }
    if (input.fornecedorServicoExternoId !== undefined) {
      data.fornecedorServicoExterno = input.fornecedorServicoExternoId
        ? { connect: { id: String(input.fornecedorServicoExternoId) } }
        : { disconnect: true };
      delete (data as { fornecedorServicoExternoId?: unknown }).fornecedorServicoExternoId;
    }
    if (input.contratoId !== undefined) {
      data.contrato = input.contratoId ? { connect: { id: String(input.contratoId) } } : { disconnect: true };
      delete (data as { contratoId?: unknown }).contratoId;
    }
    data.versaoRegistro = { increment: 1 };
    data.atualizadoPorId = user.userId;
    const salvo = await this.prisma.planoManutencao.update({ where: { id }, data });
    const depois = Object.fromEntries(CAMPOS.map((c) => [c, (salvo as Record<string, unknown>)[c] ?? null]));
    const linhas = linhasAuditoria(antes, depois, [...CAMPOS]);
    await this.registrar(id, "ALTERACAO", "PLANO", linhas.length ? linhas : diffCampos(antes, depois, [...CAMPOS]), user.userId);
    if (linhas.length) {
      await this.prisma.registroAuditoria.createMany({
        data: linhas.map((l) => ({
          estabelecimentoId: user.estabelecimentoId,
          entidade: "plano",
          registroId: id,
          campo: l.campo,
          valorAnterior: l.valorAnterior,
          valorNovo: l.valorNovo,
          usuarioId: user.userId,
          usuarioNome: editor?.nome ?? null,
          versao: (atual.versaoRegistro ?? 1) + 1,
        })),
      });
    }
    return salvo;
  }

  async mudarStatus(user: AuthUser, id: string, status: StatusPlanoManutencao, aplicarVinculados?: boolean) {
    assertPrograma(user);
    const plano = await this.planoOu404(user.estabelecimentoId, id);
    const ids = [plano.id];
    if (plano.vinculoGrupoId) {
      const outros = await this.prisma.planoManutencao.findMany({
        where: { vinculoGrupoId: plano.vinculoGrupoId, id: { not: plano.id }, estabelecimentoId: user.estabelecimentoId },
        select: { id: true },
      });
      if (outros.length && !aplicarVinculados) {
        throw new ConflictException({
          message: `Esta alteração será aplicada aos outros ${outros.length} planos vinculados`,
          vinculados: outros.length,
          requerConfirmacao: true,
        });
      }
      if (aplicarVinculados) ids.push(...outros.map((o) => o.id));
    }
    for (const pid of ids) {
      const atual = await this.prisma.planoManutencao.findUnique({ where: { id: pid } });
      if (!atual) continue;
      await this.prisma.planoManutencao.update({ where: { id: pid }, data: { status } });
      const tipo = status === "PAUSADO" ? "PAUSA" : status === "INATIVO" ? "DESATIVACAO" : atual.status === "INATIVO" ? "ATIVACAO" : "REATIVACAO";
      await this.registrar(pid, tipo, "PLANO", [{ campo: "status", de: atual.status, para: status }], user.userId);
      if (status === "INATIVO" || status === "PAUSADO") await this.devolverLegadoDoPlano(pid, user.userId);
      if (status === "ATIVO") {
        const antes = await carregarEstado(this.prisma, user.estabelecimentoId);
        const depois = reativarDatas(antes, pid);
        await gravarEstado(this.prisma, antes, depois, user.userId);
      }
    }
    return { status, aplicados: ids.length };
  }

  private async devolverLegadoDoPlano(planoId: string, usuarioId: string | null) {
    const itens = await this.prisma.planoManutencaoItem.findMany({ where: { planoId }, select: { id: true } });
    if (!itens.length) return;
    await this.prisma.planoInstancia.updateMany({
      where: { planoItemId: { in: itens.map((i) => i.id) } },
      data: { planoItemId: null },
    });
    await this.registrar(planoId, "DESVINCULO", "PLANO", [{ campo: "planoItemId", de: "vinculado", para: null }], usuarioId);
  }

  async excluir(user: AuthUser, id: string) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, id);
    const gerou = await this.prisma.ordemServico.count({ where: { planoManutencaoId: id } });
    if (gerou) {
      throw new ConflictException("O plano já gerou OS. A ação disponível é desativar.");
    }
    const registro = { campo: "plano", de: id, para: null };
    await this.prisma.planoManutencao.delete({ where: { id } });
    return { ok: true, log: { tipo: "EXCLUSAO", tabela: "PLANO", alteracoes: [registro] } };
  }

  async duplicar(user: AuthUser, id: string) {
    assertPrograma(user);
    const plano = await this.prisma.planoManutencao.findFirst({
      where: { id, estabelecimentoId: user.estabelecimentoId },
      include: { rh: true, materiais: true, observadores: true },
    });
    if (!plano) throw new NotFoundException("Plano não encontrado");
    const codigo = await this.proximoCodigo(user.estabelecimentoId);
    const copia = await this.prisma.planoManutencao.create({
      data: {
        estabelecimentoId: plano.estabelecimentoId,
        codigo,
        descricao: `Cópia de ${plano.descricao}`,
        status: StatusPlanoManutencao.PAUSADO,
        abrirComoExterna: plano.abrirComoExterna,
        abrangencia: plano.abrangencia,
        rondaSetores: plano.rondaSetores,
        rondaEquipamentos: plano.rondaEquipamentos,
        tipoAtividade: plano.tipoAtividade,
        oficina: plano.oficina,
        prioridade: plano.prioridade,
        responsavelId: plano.responsavelId,
        ocorrenciaPadrao: plano.ocorrenciaPadrao,
        causaPadrao: plano.causaPadrao,
        pendenciaPadrao: plano.pendenciaPadrao,
        procedimentoId: plano.procedimentoId,
        fornecedorServicoExternoId: plano.fornecedorServicoExternoId,
        contratoId: plano.contratoId,
        observacao: plano.observacao,
        exigirChecklist: plano.exigirChecklist,
        monitoramentoCorporativo: plano.monitoramentoCorporativo,
        usaPeriodicidadeTempo: plano.usaPeriodicidadeTempo,
        periodicidadeAcordadaFornecedor: plano.periodicidadeAcordadaFornecedor,
        periodicidadeValor: plano.periodicidadeValor,
        periodicidadeUnidade: plano.periodicidadeUnidade,
        notificarDiasAntes: plano.notificarDiasAntes,
        periodicidadeIdealValor: plano.periodicidadeIdealValor,
        periodicidadeIdealUnidade: plano.periodicidadeIdealUnidade,
        notificarIdealDiasAntes: plano.notificarIdealDiasAntes,
        regraSabado: plano.regraSabado,
        regraDomingo: plano.regraDomingo,
        regraFeriado: plano.regraFeriado,
        // RN21 desativada: a cópia nunca herda o fechamento por qualquer OS.
        usarFechamentoQualquerOs: false,
        parametroProxima: plano.parametroProxima,
        usaContador: plano.usaContador,
        emailsExternos: plano.emailsExternos,
        vinculoGrupoId: null,
        createdById: user.userId,
        rh: { create: plano.rh.map((r) => ({ servico: r.servico, minutos: r.minutos })) },
        materiais: { create: plano.materiais.map((m) => ({ estoqueItemId: m.estoqueItemId, quantidade: m.quantidade })) },
        observadores: { create: plano.observadores.map((o) => ({ colaboradorId: o.colaboradorId, usuarioId: o.usuarioId })) },
      },
    });
    await this.registrar(copia.id, "INCLUSAO", "PLANO", [{ campo: "descricao", de: plano.descricao, para: copia.descricao }], user.userId);
    return copia;
  }

  async vincular(user: AuthUser, id: string, planoIds: string[]) {
    assertPrograma(user);
    const plano = await this.planoOu404(user.estabelecimentoId, id);
    const grupo = plano.vinculoGrupoId ?? `vinc-${plano.id}`;
    const ids = [...new Set([id, ...planoIds])];
    await this.prisma.planoManutencao.updateMany({
      where: { id: { in: ids }, estabelecimentoId: user.estabelecimentoId },
      data: { vinculoGrupoId: grupo },
    });
    for (const pid of ids) {
      await this.registrar(pid, "VINCULO", "PLANO", [{ campo: "vinculoGrupoId", de: null, para: grupo }], user.userId);
    }
    return { vinculoGrupoId: grupo, planos: ids.length };
  }

  async desvincular(user: AuthUser, id: string, planoIds?: string[]) {
    assertPrograma(user);
    const plano = await this.planoOu404(user.estabelecimentoId, id);
    const ids = planoIds?.length ? planoIds : [id];
    await this.prisma.planoManutencao.updateMany({
      where: { id: { in: ids }, estabelecimentoId: user.estabelecimentoId },
      data: { vinculoGrupoId: null },
    });
    for (const pid of ids) {
      await this.registrar(pid, "DESVINCULO", "PLANO", [{ campo: "vinculoGrupoId", de: plano.vinculoGrupoId, para: null }], user.userId);
    }
    return { ok: true };
  }

  async adicionarItens(
    user: AuthUser,
    planoId: string,
    body: { equipamentoIds?: string[]; setorIds?: string[]; proximaData?: string; vincularLegado?: boolean },
  ) {
    assertPrograma(user);
    const plano = await this.planoOu404(user.estabelecimentoId, planoId);
    if (!body.proximaData || !/^\d{4}-\d{2}-\d{2}$/.test(body.proximaData)) {
      throw new BadRequestException({ message: "Informe a próxima data", campos: { proximaData: "Informe a próxima data" } });
    }
    const avisos: string[] = [];
    const criados: string[] = [];
    const data = new Date(`${body.proximaData}T00:00:00.000Z`);
    if (plano.abrangencia === AbrangenciaPlano.EQUIPAMENTOS) {
      for (const equipamentoId of body.equipamentoIds ?? []) {
        const eq = await this.prisma.equipamento.findFirst({ where: { id: equipamentoId, estabelecimentoId: user.estabelecimentoId } });
        if (!eq) throw new NotFoundException("Equipamento não encontrado");
        if (eq.situacao === SituacaoEquipamento.INATIVO || eq.situacao === SituacaoEquipamento.ARQUIVADO) {
          throw new BadRequestException("Não é possível incluir equipamento inativo ou arquivado");
        }
        const dup = await this.prisma.planoManutencaoItem.findFirst({ where: { planoId, equipamentoId, ativo: true } });
        if (dup) continue;
        const legado = await this.instanciaLegado(user.estabelecimentoId, equipamentoId, plano.tipoAtividade);
        let proxima = data;
        let original = data;
        if (legado && body.vincularLegado && legado.proximaData) {
          proxima = legado.proximaData;
          original = legado.proximaData;
        } else if (legado) {
          avisos.push(
            `Este equipamento já tem plano ${plano.tipoAtividade} no cronograma (próxima ${formatarDataCivil(legado.proximaData)})`,
          );
        }
        const item = await this.prisma.planoManutencaoItem.create({
          data: { planoId, equipamentoId, proximaData: proxima, proximaDataOriginal: original },
        });
        if (legado && body.vincularLegado) {
          await this.prisma.planoInstancia.update({ where: { id: legado.id }, data: { planoItemId: item.id } });
          await this.registrar(planoId, "VINCULO", "ITEM", [{ campo: "planoItemId", de: null, para: item.id }], user.userId, item.id);
        }
        await this.registrar(planoId, "INCLUSAO", "ITEM", [{ campo: "equipamento", de: null, para: eq.tag }], user.userId, item.id);
        criados.push(item.id);
      }
    } else {
      for (const setorId of body.setorIds ?? []) {
        const setor = await this.prisma.setor.findFirst({ where: { id: setorId, estabelecimentoId: user.estabelecimentoId } });
        if (!setor) throw new NotFoundException("Setor não encontrado");
        const dup = await this.prisma.planoManutencaoItem.findFirst({ where: { planoId, setorId, ativo: true } });
        if (dup) continue;
        const item = await this.prisma.planoManutencaoItem.create({
          data: { planoId, setorId, proximaData: data, proximaDataOriginal: data },
        });
        await this.registrar(planoId, "INCLUSAO", "ITEM", [{ campo: "setor", de: null, para: setor.nome }], user.userId, item.id);
        criados.push(item.id);
      }
    }
    return { criados, avisos };
  }

  private async instanciaLegado(estabelecimentoId: string, equipamentoId: string, tipo: TipoAtividadePlano) {
    return this.prisma.planoInstancia.findFirst({
      where: {
        estabelecimentoId,
        equipamentoId,
        tipo,
        planoItemId: null,
        status: { not: StatusPlanoInstancia.DESATIVADO },
      },
    });
  }

  async legadoDoItem(user: AuthUser, planoId: string, itemId: string) {
    assertPrograma(user);
    const plano = await this.planoOu404(user.estabelecimentoId, planoId);
    const item = await this.prisma.planoManutencaoItem.findFirst({ where: { id: itemId, planoId } });
    if (!item?.equipamentoId) return { instancia: null };
    const inst = await this.instanciaLegado(user.estabelecimentoId, item.equipamentoId, plano.tipoAtividade);
    if (!inst) return { instancia: null };
    return {
      instancia: {
        id: inst.id,
        tipo: inst.tipo,
        proximaData: isoDeGravado(inst.proximaData),
        status: inst.status,
        mensagem: `Este equipamento já tem plano ${inst.tipo} no cronograma (próxima ${formatarDataCivil(inst.proximaData)})`,
      },
    };
  }

  async vincularLegadoItem(user: AuthUser, planoId: string, itemId: string) {
    assertPrograma(user);
    const info = await this.legadoDoItem(user, planoId, itemId);
    if (!info.instancia) throw new NotFoundException("Não há plano legado vinculável");
    const inst = await this.prisma.planoInstancia.findUnique({ where: { id: info.instancia.id } });
    await this.prisma.planoInstancia.update({ where: { id: info.instancia.id }, data: { planoItemId: itemId } });
    if (inst?.proximaData) {
      await this.prisma.planoManutencaoItem.update({
        where: { id: itemId },
        data: { proximaData: inst.proximaData, proximaDataOriginal: inst.proximaData },
      });
    }
    await this.registrar(planoId, "VINCULO", "ITEM", [{ campo: "planoItemId", de: null, para: itemId }], user.userId, itemId);
    return { ok: true };
  }

  async alterarItem(user: AuthUser, planoId: string, itemId: string, body: { proximaData?: string; procedimentoId?: string | null }) {
    const item = await this.prisma.planoManutencaoItem.findFirst({ where: { id: itemId, planoId, plano: { estabelecimentoId: user.estabelecimentoId } } });
    if (!item) throw new NotFoundException("Item não encontrado");
    if (body.proximaData !== undefined) assertPrograma(user);
    if (body.procedimentoId) await this.assertProcedimento(user.estabelecimentoId, body.procedimentoId);
    const antes = { proximaData: isoDeGravado(item.proximaData), procedimentoId: item.procedimentoId };
    const data: Prisma.PlanoManutencaoItemUpdateInput = {};
    if (body.proximaData !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(body.proximaData)) {
        throw new BadRequestException({ message: "Data inválida", campos: { proximaData: "Use AAAA-MM-DD" } });
      }
      const d = new Date(`${body.proximaData}T00:00:00.000Z`);
      data.proximaData = d;
      data.proximaDataOriginal = d;
    }
    if (body.procedimentoId !== undefined) {
      data.procedimento = body.procedimentoId ? { connect: { id: body.procedimentoId } } : { disconnect: true };
    }
    const salvo = await this.prisma.planoManutencaoItem.update({ where: { id: itemId }, data });
    const depois = { proximaData: isoDeGravado(salvo.proximaData), procedimentoId: salvo.procedimentoId };
    await this.registrar(planoId, "ALTERACAO", "ITEM", diffCampos(antes, depois, ["proximaData", "procedimentoId"]), user.userId, itemId);
    return salvo;
  }

  async removerItem(user: AuthUser, planoId: string, itemId: string) {
    assertPrograma(user);
    const item = await this.prisma.planoManutencaoItem.findFirst({ where: { id: itemId, planoId, plano: { estabelecimentoId: user.estabelecimentoId } } });
    if (!item) throw new NotFoundException("Item não encontrado");
    await this.prisma.planoInstancia.updateMany({ where: { planoItemId: itemId }, data: { planoItemId: null } });
    await this.prisma.planoManutencaoItem.update({ where: { id: itemId }, data: { ativo: false } });
    await this.registrar(planoId, "EXCLUSAO", "ITEM", [{ campo: "ativo", de: true, para: false }], user.userId, itemId);
    await this.registrar(planoId, "DESVINCULO", "ITEM", [{ campo: "planoItemId", de: itemId, para: null }], user.userId, itemId);
    return { ok: true };
  }

  async antecipar(user: AuthUser, planoId: string, itemId: string) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, planoId);
    const antes = await carregarEstado(this.prisma, user.estabelecimentoId);
    const r = anteciparItem(antes, itemId, user.userId);
    if (r.erro) throw new ConflictException(r.erro);
    await gravarEstado(this.prisma, antes, r.estado, user.userId);
    return { ok: true };
  }

  async anteciparLote(user: AuthUser, itemIds: string[]) {
    assertPrograma(user);
    const antes = await carregarEstado(this.prisma, user.estabelecimentoId);
    let estado = antes;
    const erros: string[] = [];
    for (const id of itemIds) {
      const r = anteciparItem(estado, id, user.userId);
      if (r.erro) erros.push(`${id}: ${r.erro}`);
      else estado = r.estado;
    }
    await gravarEstado(this.prisma, antes, estado, user.userId);
    return { ok: erros.length === 0, erros };
  }

  async coberturaModelos(user: AuthUser, planoId: string) {
    const plano = await this.prisma.planoManutencao.findFirst({
      where: { id: planoId, estabelecimentoId: user.estabelecimentoId },
      include: { itens: { where: { ativo: true, equipamentoId: { not: null } }, include: { equipamento: { select: { modeloId: true } } } } },
    });
    if (!plano) throw new NotFoundException("Plano não encontrado");
    const incluidos = new Map<string, number>();
    for (const i of plano.itens) {
      const mid = i.equipamento?.modeloId;
      if (mid) incluidos.set(mid, (incluidos.get(mid) ?? 0) + 1);
    }
    const modelos = await this.prisma.modelo.findMany({
      where: { id: { in: [...incluidos.keys()] } },
      select: { id: true, nome: true },
    });
    const linhas = [];
    for (const modelo of modelos) {
      const cadastrados = await this.prisma.equipamento.findMany({
        where: {
          estabelecimentoId: user.estabelecimentoId,
          modeloId: modelo.id,
          situacao: { notIn: [SituacaoEquipamento.INATIVO, SituacaoEquipamento.ARQUIVADO] },
        },
        select: { id: true, tag: true, nome: true },
      });
      const idsPlano = new Set(plano.itens.map((i) => i.equipamentoId));
      const ausentes = cadastrados.filter((e) => !idsPlano.has(e.id));
      linhas.push({
        modeloId: modelo.id,
        modelo: modelo.nome,
        cadastrados: cadastrados.length,
        incluidos: incluidos.get(modelo.id) ?? 0,
        ausentes: ausentes.length,
        listaAusentes: ausentes,
      });
    }
    return linhas;
  }

  async adicionarAusentes(user: AuthUser, planoId: string, modeloId: string) {
    assertPrograma(user);
    const cob = await this.coberturaModelos(user, planoId);
    const linha = cob.find((c) => c.modeloId === modeloId);
    if (!linha) throw new NotFoundException("Modelo não está na cobertura");
    return this.adicionarItens(user, planoId, {
      equipamentoIds: linha.listaAusentes.map((e) => e.id),
      proximaData: isoHoje(),
    });
  }

  async listarRh(user: AuthUser, planoId: string) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    const rows = await this.prisma.planoManutencaoRh.findMany({ where: { planoId }, orderBy: { servico: "asc" } });
    const soma = rows.reduce((s, r) => s + r.minutos, 0);
    return { items: rows.map((r) => ({ ...r, quantidade: horaDeMinutos(r.minutos) })), tempoMedio: horaDeMinutos(soma) };
  }

  async salvarRh(user: AuthUser, planoId: string, items: Array<{ servico: string; quantidade: string }>) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, planoId);
    await this.prisma.planoManutencaoRh.deleteMany({ where: { planoId } });
    for (const item of items) {
      await this.prisma.planoManutencaoRh.create({
        data: { planoId, servico: item.servico.trim(), minutos: minutosDeHora(item.quantidade) },
      });
    }
    await this.registrar(planoId, "ALTERACAO", "PLANO", [{ campo: "rh", de: null, para: items.length }], user.userId);
    return this.listarRh(user, planoId);
  }

  async listarMateriais(user: AuthUser, planoId: string) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    return this.prisma.planoManutencaoMaterial.findMany({
      where: { planoId },
      include: { estoqueItem: { select: { id: true, codigo: true, descricao: true, unidade: true } } },
    });
  }

  async salvarMateriais(user: AuthUser, planoId: string, items: Array<{ estoqueItemId: string; quantidade: number }>) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, planoId);
    await this.prisma.planoManutencaoMaterial.deleteMany({ where: { planoId } });
    for (const item of items) {
      await this.prisma.planoManutencaoMaterial.create({
        data: { planoId, estoqueItemId: item.estoqueItemId, quantidade: item.quantidade },
      });
    }
    await this.registrar(planoId, "ALTERACAO", "PLANO", [{ campo: "materiais", de: null, para: items.length }], user.userId);
    return this.listarMateriais(user, planoId);
  }

  async listarObservadores(user: AuthUser, planoId: string) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    return this.prisma.planoManutencaoObservador.findMany({
      where: { planoId },
      include: {
        colaborador: { select: { id: true, nome: true, usuarioId: true } },
        usuario: { select: { id: true, nome: true, email: true } },
      },
    });
  }

  async salvarObservadores(user: AuthUser, planoId: string, items: Array<{ colaboradorId?: string; usuarioId?: string }>) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, planoId);
    await this.prisma.planoManutencaoObservador.deleteMany({ where: { planoId } });
    for (const item of items) {
      if (!item.colaboradorId && !item.usuarioId) continue;
      await this.prisma.planoManutencaoObservador.create({
        data: { planoId, colaboradorId: item.colaboradorId ?? null, usuarioId: item.usuarioId ?? null },
      });
    }
    await this.registrar(planoId, "ALTERACAO", "PLANO", [{ campo: "observadores", de: null, para: items.length }], user.userId);
    return this.listarObservadores(user, planoId);
  }

  async listarRonda(user: AuthUser, planoId: string) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    return this.prisma.planoManutencaoRondaAlvo.findMany({
      where: { planoId },
      include: { setor: { select: { id: true, nome: true } }, equipamento: { select: { id: true, tag: true, nome: true } } },
    });
  }

  async salvarRonda(user: AuthUser, planoId: string, body: { setorIds?: string[]; equipamentoIds?: string[] }) {
    assertPrograma(user);
    await this.planoOu404(user.estabelecimentoId, planoId);
    await this.prisma.planoManutencaoRondaAlvo.deleteMany({ where: { planoId } });
    for (const setorId of body.setorIds ?? []) {
      await this.prisma.planoManutencaoRondaAlvo.create({ data: { planoId, setorId } });
    }
    for (const equipamentoId of body.equipamentoIds ?? []) {
      await this.prisma.planoManutencaoRondaAlvo.create({ data: { planoId, equipamentoId } });
    }
    return this.listarRonda(user, planoId);
  }

  async previa(user: AuthUser, planoId: string, itemId?: string) {
    const plano = await this.planoOu404(user.estabelecimentoId, planoId);
    if (!plano.periodicidadeValor || !plano.periodicidadeUnidade) return [];
    const item = itemId
      ? await this.prisma.planoManutencaoItem.findFirst({ where: { id: itemId, planoId } })
      : await this.prisma.planoManutencaoItem.findFirst({ where: { planoId, ativo: true }, orderBy: { proximaData: "asc" } });
    const inicio = isoDeGravado(item?.proximaData) ?? isoHoje();
    const feriados = await this.feriadosAtivos(user.estabelecimentoId);
    return previaDatas({
      inicio,
      quantidade: 5,
      unidade: plano.periodicidadeUnidade,
      valor: plano.periodicidadeValor,
      parametro: plano.parametroProxima as ParametroProxima,
      regras: { sabado: plano.regraSabado, domingo: plano.regraDomingo, feriado: plano.regraFeriado },
      feriados,
    });
  }

  private async feriadosAtivos(estabelecimentoId: string) {
    const rows = await this.prisma.feriado.findMany({ where: { estabelecimentoId, ativo: true } });
    return rows.map((f) => ({
      data: isoDeGravado(f.data) ?? "",
      nome: f.nome,
      repeteAnualmente: f.repeteAnualmente,
      ativo: f.ativo,
    }));
  }

  async listarLog(user: AuthUser, planoId: string, page = 1) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    const pageSize = 50;
    const [total, rows] = await Promise.all([
      this.prisma.planoManutencaoLog.count({ where: { planoId } }),
      this.prisma.planoManutencaoLog.findMany({
        where: { planoId },
        include: { usuario: { select: { nome: true } }, item: { select: { id: true, equipamento: { select: { tag: true } }, setor: { select: { nome: true } } } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      total,
      page,
      items: rows.map((r) => ({
        id: r.id,
        createdAt: r.createdAt,
        usuario: r.usuario?.nome ?? "Sistema",
        tipo: r.tipo,
        tabela: r.tabela,
        item: r.item?.equipamento?.tag ?? r.item?.setor?.nome ?? null,
        alteracoes: r.alteracoes,
      })),
    };
  }

  async ocorrencias(user: AuthUser, planoId: string) {
    await this.planoOu404(user.estabelecimentoId, planoId);
    const rows = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: { planoId },
      include: {
        item: { include: { equipamento: { select: { tag: true, nome: true } }, setor: { select: { nome: true } } } },
        os: { select: { numero: true, codigo: true, status: true } },
      },
      orderBy: { dataPrevistaOriginal: "desc" },
      take: 500,
    });
    return rows.map((o) => ({
      ...o,
      dataPrevistaOriginal: isoDeGravado(o.dataPrevistaOriginal),
      dataProgramada: isoDeGravado(o.dataProgramada),
      realizadaEm: isoDeGravado(o.realizadaEm),
      rotulo: o.status === "AGUARDANDO_LAUDO" ? "Fechada – aguardando laudo" : o.status,
    }));
  }

  async planejamento(user: AuthUser, inicio?: string, oficina?: string) {
    const start = /^\d{4}-\d{2}$/.test(inicio ?? "") ? `${inicio}-01` : `${isoHoje().slice(0, 7)}-01`;
    const meses = Array.from({ length: 12 }, (_, i) => {
      const [y, m] = start.split("-").map(Number);
      const dt = new Date(Date.UTC(y, m - 1 + i, 1));
      return dt.toISOString().slice(0, 7);
    });
    const planos = await this.prisma.planoManutencao.findMany({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        status: { not: StatusPlanoManutencao.INATIVO },
        ...(oficina ? { oficina } : {}),
      },
      include: { itens: { where: { ativo: true }, select: { id: true, proximaData: true, proximaDataOriginal: true } } },
      orderBy: { codigo: "asc" },
    });
    const de = new Date(`${meses[0]}-01T00:00:00.000Z`);
    const ate = new Date(`${meses[11]}-28T00:00:00.000Z`);
    ate.setUTCMonth(ate.getUTCMonth() + 1);
    const ocs = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: { estabelecimentoId: user.estabelecimentoId, dataProgramada: { gte: de, lt: ate }, status: { not: "CANCELADA" } },
      include: { item: { include: { equipamento: { select: { tag: true } }, setor: { select: { nome: true } } } } },
    });
    const linhas = planos.map((p) => {
      const celulas = meses.map((mes) => {
        const lista = ocs.filter((o) => o.planoId === p.id && isoDeGravado(o.dataProgramada)?.startsWith(mes));
        const semOc = p.itens.filter((i) => {
          const d = isoDeGravado(i.proximaData);
          return d?.startsWith(mes) && !ocs.some((o) => o.itemId === i.id && isoDeGravado(o.dataPrevistaOriginal) === isoDeGravado(i.proximaDataOriginal));
        });
        return {
          mes,
          total: lista.length + semOc.length,
          ocorrencias: [
            ...lista.map((o) => ({
              itemId: o.itemId,
              codigo: o.item.equipamento?.tag ?? o.item.setor?.nome ?? "—",
              data: isoDeGravado(o.dataProgramada),
              situacao: o.status,
            })),
            ...semOc.map((i) => ({ itemId: i.id, codigo: "item", data: isoDeGravado(i.proximaData), situacao: "PREVISTA" })),
          ],
        };
      });
      return {
        id: p.id,
        codigo: p.codigo,
        descricao: p.descricao,
        periodicidade: resumirPeriodicidade(p.periodicidadeValor, p.periodicidadeUnidade as Unidade | null),
        celulas,
      };
    });
    const totais = meses.map((mes, idx) => ({ mes, total: linhas.reduce((s, l) => s + l.celulas[idx].total, 0) }));
    return { meses, linhas, totais };
  }

  async cronograma(user: AuthUser, q: Record<string, string | undefined>) {
    const inicio = q.inicio && /^\d{4}-\d{2}-\d{2}$/.test(q.inicio) ? q.inicio : isoHoje();
    const escala = q.escala === "anual" ? "anual" : q.escala === "mensal" ? "mensal" : "semanal";
    const fim = escala === "semanal" ? addDiasLocal(inicio, 6) : escala === "mensal" ? addDiasLocal(inicio, 30) : addDiasLocal(inicio, 365);
    const where: Prisma.PlanoManutencaoOcorrenciaWhereInput = {
      estabelecimentoId: user.estabelecimentoId,
      dataProgramada: { gte: new Date(`${inicio}T00:00:00.000Z`), lte: new Date(`${fim}T00:00:00.000Z`) },
    };
    if (q.planoId) where.planoId = q.planoId;
    const rows = await this.prisma.planoManutencaoOcorrencia.findMany({
      where,
      include: {
        plano: true,
        os: { select: { numero: true, codigo: true, status: true } },
        item: { include: { equipamento: { include: { setor: true, centroCusto: true, fornecedor: true } }, setor: true } },
      },
      orderBy: { dataProgramada: "asc" },
      take: 2000,
    });
    let itens = rows.map((o) => ({
      id: o.id,
      planoId: o.planoId,
      plano: `${o.plano.codigo} ${o.plano.descricao}`,
      codigoPlano: o.plano.codigo,
      tipoAtividade: o.plano.tipoAtividade,
      oficina: o.plano.oficina,
      data: isoDeGravado(o.dataProgramada),
      dataPrevistaOriginal: isoDeGravado(o.dataPrevistaOriginal),
      status: o.status,
      situacao: rotuloOcorrencia(o.status, isoDeGravado(o.dataPrevistaOriginal), isoHoje()),
      equipamento: o.item.equipamento?.nome ?? null,
      tag: o.item.equipamento?.tag ?? null,
      setor: o.item.equipamento?.setor?.nome ?? o.item.setor?.nome ?? null,
      setorId: o.item.equipamento?.setorId ?? o.item.setorId,
      centroCustoId: o.item.equipamento?.centroCustoId ?? null,
      fornecedorId: o.item.equipamento?.fornecedorId ?? o.plano.fornecedorServicoExternoId,
      equipamentoId: o.item.equipamentoId,
      os: o.os,
      href: `/gestao/planos-manutencao/${o.planoId}`,
    }));
    if (q.setorId) itens = itens.filter((i) => i.setorId === q.setorId);
    if (q.centroCustoId) itens = itens.filter((i) => i.centroCustoId === q.centroCustoId);
    if (q.fornecedorId) itens = itens.filter((i) => i.fornecedorId === q.fornecedorId);
    if (q.tipoAtividade) itens = itens.filter((i) => i.tipoAtividade === q.tipoAtividade);
    if (q.oficina) itens = itens.filter((i) => i.oficina === q.oficina);
    if (q.equipamentoId) itens = itens.filter((i) => i.equipamentoId === q.equipamentoId);
    return { inicio, fim, escala, agrupar: q.agrupar ?? "nenhum", itens };
  }

  async previstoRealizado(user: AuthUser, q: Record<string, string | undefined>) {
    const hoje = isoHoje();
    const ano = Number(q.ano ?? hoje.slice(0, 4));
    const mes = Number(q.mes ?? hoje.slice(5, 7));
    const indice = Number(q.indice ?? 100);
    const fim = new Date(Date.UTC(ano, mes, 0));
    const inicio = new Date(Date.UTC(ano, mes - 12, 1));
    const meses = Array.from({ length: 12 }, (_, i) => {
      const dt = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + i, 1));
      return { ano: dt.getUTCFullYear(), mes: dt.getUTCMonth() + 1, chave: dt.toISOString().slice(0, 7) };
    });
    const planos = await this.prisma.planoManutencao.findMany({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        ...(q.oficina ? { oficina: q.oficina } : {}),
        ...(q.tipoAtividade ? { tipoAtividade: q.tipoAtividade as TipoAtividadePlano } : {}),
      },
      include: { itens: { where: { ativo: true }, select: { id: true, osAbertaId: true } } },
    });
    const ocs = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: { estabelecimentoId: user.estabelecimentoId, dataPrevistaOriginal: { gte: inicio, lte: fim } },
    });
    const abertasAtrasadas = await this.prisma.planoManutencaoOcorrencia.count({
      where: {
        estabelecimentoId: user.estabelecimentoId,
        status: "OS_ABERTA",
        dataPrevistaOriginal: { lt: new Date(`${hoje}T00:00:00.000Z`) },
        os: { status: { in: ["NAO_ATRIBUIDA", "ABERTA", "EM_ANDAMENTO", "AGUARDANDO"] } },
      },
    });
    const linhas = planos.map((p) => {
      const doPlano = ocs.filter((o) => o.planoId === p.id).map((o) => ({
        planoId: o.planoId,
        dataPrevistaOriginal: isoDeGravado(o.dataPrevistaOriginal) ?? "",
        status: o.status,
        realizadaEm: isoDeGravado(o.realizadaEm),
      }));
      const colunas = meses.map((m) => ({
        ...m,
        ...celulaPrevisto(doPlano, m.ano, m.mes, indice),
        ocorrencias: doPlano
          .filter((o) => o.dataPrevistaOriginal.startsWith(m.chave))
          .map((o) => ({ data: o.dataPrevistaOriginal, status: o.status, realizadaEm: o.realizadaEm })),
      }));
      return {
        id: p.id,
        codigo: p.codigo,
        descricao: p.descricao,
        periodicidade: resumirPeriodicidade(p.periodicidadeValor, p.periodicidadeUnidade),
        totalItens: p.itens.length,
        emExecucao: p.itens.filter((i) => i.osAbertaId).length,
        colunas,
      };
    });
    const mesAtual = linhas.flatMap((l) => l.colunas.filter((c) => c.ano === ano && c.mes === mes));
    const p = mesAtual.reduce((s, c) => s + c.P, 0);
    const r = mesAtual.reduce((s, c) => s + c.R, 0);
    return {
      indice,
      indiceGeral: p === 0 ? null : Math.round((r / p) * 100),
      planosAbaixo: linhas.filter((l) => l.colunas.some((c) => c.ano === ano && c.mes === mes && c.abaixo)).length,
      osAtrasadas: abertasAtrasadas,
      meses,
      linhas,
    };
  }

  async previstas(user: AuthUser, q: Record<string, string | undefined>) {
    const de = q.de;
    const ate = q.ate;
    if (!de || !ate) throw new BadRequestException({ message: "Informe o período", campos: { de: "Obrigatório", ate: "Obrigatório" } });
    const itens = await this.prisma.planoManutencaoItem.findMany({
      where: {
        ativo: true,
        plano: { estabelecimentoId: user.estabelecimentoId, ...(q.planoId ? { id: q.planoId } : {}) },
        proximaData: { gte: new Date(`${de}T00:00:00.000Z`), lte: new Date(`${ate}T00:00:00.000Z`) },
      },
      include: {
        plano: { select: { id: true, codigo: true, descricao: true } },
        equipamento: { select: { tag: true, patrimonio: true, nSerie: true, nome: true } },
        setor: { select: { nome: true } },
        osAberta: { select: { numero: true, codigo: true, status: true } },
      },
      orderBy: { proximaData: "asc" },
    });
    const bloqueadas = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: { itemId: { in: itens.map((i) => i.id) }, status: "BLOQUEADA" },
      select: { itemId: true },
    });
    const bloq = new Set(bloqueadas.map((b) => b.itemId));
    return itens.map((i) => ({
      itemId: i.id,
      planoId: i.planoId,
      plano: `${i.plano.codigo} · ${i.plano.descricao}`,
      tag: i.equipamento?.tag ?? "—",
      patrimonio: i.equipamento?.patrimonio ?? "—",
      nSerie: i.equipamento?.nSerie ?? "—",
      descricao: i.equipamento?.nome ?? i.setor?.nome ?? "—",
      dataPrevista: isoDeGravado(i.proximaDataOriginal),
      dataProgramada: isoDeGravado(i.proximaData),
      situacao: i.osAberta ? "OS aberta" : bloq.has(i.id) ? "Bloqueada" : "Previsão",
      os: i.osAberta,
    }));
  }

  async avisos(estabelecimentoId: string) {
    const hoje = isoHoje();
    const planos = await this.prisma.planoManutencao.findMany({
      where: { estabelecimentoId, status: StatusPlanoManutencao.ATIVO },
      include: {
        responsavel: { select: { usuarioId: true } },
        observadores: { include: { usuario: { select: { id: true } }, colaborador: { select: { usuarioId: true } } } },
        itens: { where: { ativo: true, suspenso: false } },
      },
    });
    const atrasadas = await this.prisma.planoManutencaoOcorrencia.findMany({
      where: {
        estabelecimentoId,
        status: "OS_ABERTA",
        dataPrevistaOriginal: { lt: new Date(`${hoje}T00:00:00.000Z`) },
        os: { status: { in: ["NAO_ATRIBUIDA", "ABERTA", "EM_ANDAMENTO", "AGUARDANDO"] } },
      },
      include: { plano: { select: { codigo: true, descricao: true } }, os: { select: { numero: true, codigo: true } } },
      take: 30,
    });
    const items: Array<{ id: string; tipo: string; titulo: string; detalhe: string; href: string; severidade: "info" | "warning" | "danger"; createdAt: string; usuarios: string[] }> = [];
    for (const p of planos) {
      if (p.notificarDiasAntes == null) continue;
      const usuarios = new Set<string>();
      if (p.responsavel?.usuarioId) usuarios.add(p.responsavel.usuarioId);
      for (const o of p.observadores) {
        if (o.usuarioId) usuarios.add(o.usuarioId);
        if (o.colaborador?.usuarioId) usuarios.add(o.colaborador.usuarioId);
      }
      for (const item of p.itens) {
        const prox = isoDeGravado(item.proximaData);
        if (!prox || !dentroDaJanelaAviso(prox, hoje, p.notificarDiasAntes)) continue;
        const dias = Math.max(0, Math.round((Date.parse(`${prox}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86400000));
        items.push({
          id: `plano-vencer-${item.id}`,
          tipo: "PLANO_A_VENCER",
          titulo: `Preventiva em ${dias} dias`,
          detalhe: `Plano ${p.codigo} ${p.descricao}`,
          href: `/gestao/planos-manutencao/${p.id}`,
          severidade: dias <= 2 ? "warning" : "info",
          createdAt: new Date().toISOString(),
          usuarios: [...usuarios],
        });
      }
    }
    for (const oc of atrasadas) {
      items.push({
        id: `plano-os-atrasada-${oc.id}`,
        tipo: "PLANO_OS_ATRASADA",
        titulo: "OS de plano atrasada",
        detalhe: `${oc.os?.codigo ?? ""} · Plano ${oc.plano.codigo} ${oc.plano.descricao}`,
        href: `/os?abrir=${oc.os?.numero ?? ""}`,
        severidade: "danger",
        createdAt: new Date().toISOString(),
        usuarios: [],
      });
    }
    return items;
  }

  async feriados(user: AuthUser) {
    const rows = await this.prisma.feriado.findMany({
      where: { estabelecimentoId: user.estabelecimentoId },
      orderBy: { data: "asc" },
    });
    return rows.map((f) => ({ ...f, data: isoDeGravado(f.data) }));
  }

  async criarFeriado(user: AuthUser, body: { data?: string; nome?: string; repeteAnualmente?: boolean }) {
    assertPrograma(user);
    if (!body.data || !body.nome?.trim()) {
      throw new BadRequestException({ message: "Informe data e nome", campos: { data: body.data ? undefined : "Informe a data", nome: body.nome?.trim() ? undefined : "Informe o nome" } });
    }
    return this.prisma.feriado.create({
      data: {
        estabelecimentoId: user.estabelecimentoId,
        data: new Date(`${body.data}T00:00:00.000Z`),
        nome: body.nome.trim(),
        repeteAnualmente: Boolean(body.repeteAnualmente),
      },
    });
  }

  async alterarFeriado(user: AuthUser, id: string, body: { data?: string; nome?: string; repeteAnualmente?: boolean; ativo?: boolean }) {
    assertPrograma(user);
    const atual = await this.prisma.feriado.findFirst({ where: { id, estabelecimentoId: user.estabelecimentoId } });
    if (!atual) throw new NotFoundException("Feriado não encontrado");
    return this.prisma.feriado.update({
      where: { id },
      data: {
        ...(body.data ? { data: new Date(`${body.data}T00:00:00.000Z`) } : {}),
        ...(body.nome != null ? { nome: body.nome.trim() } : {}),
        ...(body.repeteAnualmente != null ? { repeteAnualmente: body.repeteAnualmente } : {}),
        ...(body.ativo != null ? { ativo: body.ativo } : {}),
      },
    });
  }
}

function addDiasLocal(iso: string, dias: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

function rotuloOcorrencia(status: string, original: string | null, hoje: string): string {
  if (status === "REALIZADA") return "Realizada";
  if (status === "OS_ABERTA") return original && cmpData(original, hoje) < 0 ? "Atrasada" : "OS aberta";
  if (status === "BLOQUEADA") return "Bloqueada";
  if (status === "CANCELADA") return "Cancelada";
  if (status === "AGUARDANDO_LAUDO") return "Fechada – aguardando laudo";
  if (original && cmpData(original, hoje) < 0) return "Atrasada";
  return "Prevista";
}

export { rotuloOcorrencia };
