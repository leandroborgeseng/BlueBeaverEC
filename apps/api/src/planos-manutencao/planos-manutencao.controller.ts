import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from "@nestjs/common";
import { StatusPlanoManutencao } from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from "class-validator";
import type { Response } from "express";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator";
import { RequirePermission } from "../auth/permissions.guard";
import { tabelaPdf, tabelaXlsx } from "./exportar";
import { PlanosManutencaoService } from "./planos-manutencao.service";

class PlanoBody {
  @IsOptional() @IsString() descricao?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsBoolean() abrirComoExterna?: boolean;
  @IsOptional() @IsString() abrangencia?: string;
  @IsOptional() @IsString() rondaSetores?: string;
  @IsOptional() @IsString() rondaEquipamentos?: string;
  @IsOptional() @IsString() tipoAtividade?: string;
  @IsOptional() @IsString() oficina?: string;
  @IsOptional() @IsString() prioridade?: string;
  @IsOptional() @IsString() responsavelId?: string;
  @IsOptional() @IsString() ocorrenciaPadrao?: string;
  @IsOptional() @IsString() causaPadrao?: string;
  @IsOptional() @IsString() pendenciaPadrao?: string;
  @IsOptional() @IsString() procedimentoId?: string;
  @IsOptional() @IsString() fornecedorServicoExternoId?: string;
  @IsOptional() @IsString() contratoId?: string;
  @IsOptional() @IsString() observacao?: string;
  @IsOptional() @IsBoolean() exigirChecklist?: boolean;
  @IsOptional() @IsBoolean() monitoramentoCorporativo?: boolean;
  @IsOptional() @IsBoolean() usaPeriodicidadeTempo?: boolean;
  @IsOptional() @IsBoolean() periodicidadeAcordadaFornecedor?: boolean;
  @IsOptional() @IsInt() periodicidadeValor?: number;
  @IsOptional() @IsString() periodicidadeUnidade?: string;
  @IsOptional() @IsInt() notificarDiasAntes?: number;
  @IsOptional() @IsInt() periodicidadeIdealValor?: number;
  @IsOptional() @IsString() periodicidadeIdealUnidade?: string;
  @IsOptional() @IsInt() notificarIdealDiasAntes?: number;
  @IsOptional() @IsString() regraSabado?: string;
  @IsOptional() @IsString() regraDomingo?: string;
  @IsOptional() @IsString() regraFeriado?: string;
  @IsOptional() @IsBoolean() usarFechamentoQualquerOs?: boolean;
  @IsOptional() @IsString() parametroProxima?: string;
  @IsOptional() @IsString() emailsExternos?: string;
  @IsOptional() @IsInt() versaoRegistro?: number;
  @IsOptional() @IsBoolean() forcar?: boolean;
}

class StatusBody {
  @IsString() status!: StatusPlanoManutencao;
  @IsOptional() @IsBoolean() aplicarVinculados?: boolean;
}

class IdsBody {
  @IsArray() @IsString({ each: true }) planoIds!: string[];
}

class ItensBody {
  @IsOptional() @IsArray() @IsString({ each: true }) equipamentoIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) setorIds?: string[];
  @IsOptional() @IsString() proximaData?: string;
  @IsOptional() @IsBoolean() vincularLegado?: boolean;
}

class ItemPatchBody {
  @IsOptional() @IsString() proximaData?: string;
  @IsOptional() @IsString() procedimentoId?: string | null;
}

class ModeloBody {
  @IsString() modeloId!: string;
}

class ItemIdsBody {
  @IsArray() @IsString({ each: true }) itemIds!: string[];
}

class RhLinha {
  @IsString() servico!: string;
  @IsString() quantidade!: string;
}
class RhBody {
  @IsArray() @ValidateNested({ each: true }) @Type(() => RhLinha) items!: RhLinha[];
}

class MaterialLinha {
  @IsString() estoqueItemId!: string;
  @IsNumber() quantidade!: number;
}
class MateriaisBody {
  @IsArray() @ValidateNested({ each: true }) @Type(() => MaterialLinha) items!: MaterialLinha[];
}

class ObsLinha {
  @IsOptional() @IsString() colaboradorId?: string;
  @IsOptional() @IsString() usuarioId?: string;
}
class ObsBody {
  @IsArray() @ValidateNested({ each: true }) @Type(() => ObsLinha) items!: ObsLinha[];
}

class RondaBody {
  @IsOptional() @IsArray() @IsString({ each: true }) setorIds?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) equipamentoIds?: string[];
}

class FeriadoBody {
  @IsOptional() @IsString() data?: string;
  @IsOptional() @IsString() nome?: string;
  @IsOptional() @IsBoolean() repeteAnualmente?: boolean;
  @IsOptional() @IsBoolean() ativo?: boolean;
}

const A = PERMISSAO_NIVEL.EDICAO_APROVACAO;
const O = PERMISSAO_NIVEL.EDICAO;

@Controller("planos-manutencao")
@RequirePermission("os", PERMISSAO_NIVEL.LEITURA)
export class PlanosManutencaoController {
  constructor(private readonly svc: PlanosManutencaoService) {}

  @Get()
  listar(@CurrentUser() user: AuthUser, @Query() q: Record<string, string | undefined>) {
    return this.svc.listar(user, q);
  }

  @Post()
  @RequirePermission("os", A)
  criar(@CurrentUser() user: AuthUser, @Body() body: PlanoBody) {
    return this.svc.criar(user, body as unknown as Record<string, unknown>);
  }

  @Get("planejamento/exportar")
  async exportarPlanejamento(
    @CurrentUser() user: AuthUser,
    @Query("formato") formato: string | undefined,
    @Query("inicio") inicio: string | undefined,
    @Query("oficina") oficina: string | undefined,
    @Res() res: Response,
  ) {
    const dados = await this.svc.planejamento(user, inicio, oficina);
    const colunas = ["Plano", "Periodicidade", ...dados.meses];
    const linhas = dados.linhas.map((l) => [
      `${l.codigo} ${l.descricao}`,
      l.periodicidade,
      ...l.celulas.map((c) => String(c.total)),
    ]);
    return enviar(res, formato, "planejamento-planos", colunas, linhas);
  }

  @Get("planejamento")
  planejamento(
    @CurrentUser() user: AuthUser,
    @Query("inicio") inicio?: string,
    @Query("oficina") oficina?: string,
  ) {
    return this.svc.planejamento(user, inicio, oficina);
  }

  @Get("cronograma/exportar")
  async exportarCronograma(
    @CurrentUser() user: AuthUser,
    @Query() q: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const dados = await this.svc.cronograma(user, q);
    const colunas = ["Data", "Plano", "TAG", "Equipamento", "Setor", "Situação", "OS"];
    const linhas = dados.itens.map((i) => [
      i.data ?? "",
      i.plano,
      i.tag ?? "",
      i.equipamento ?? "",
      i.setor ?? "",
      i.situacao,
      i.os?.codigo ?? "",
    ]);
    return enviar(res, q.formato, "cronograma-planos", colunas, linhas);
  }

  @Get("cronograma")
  cronograma(@CurrentUser() user: AuthUser, @Query() q: Record<string, string | undefined>) {
    return this.svc.cronograma(user, q);
  }

  @Get("previsto-realizado/exportar")
  async exportarPrevisto(
    @CurrentUser() user: AuthUser,
    @Query() q: Record<string, string | undefined>,
    @Res() res: Response,
  ) {
    const dados = await this.svc.previstoRealizado(user, q);
    const colunas = ["Plano", "Periodicidade", "Itens", "Em execução", ...dados.meses.map((m) => m.chave)];
    const linhas = dados.linhas.map((l) => [
      `${l.codigo} ${l.descricao}`,
      l.periodicidade,
      String(l.totalItens),
      String(l.emExecucao),
      ...l.colunas.map((c) => (c.percentual == null ? "—" : `${c.P}/${c.R} ${Math.round(c.percentual)}%`)),
    ]);
    return enviar(res, q.formato, "previsto-realizado", colunas, linhas);
  }

  @Get("previsto-realizado")
  previsto(@CurrentUser() user: AuthUser, @Query() q: Record<string, string | undefined>) {
    return this.svc.previstoRealizado(user, q);
  }

  @Get("previstas")
  previstas(@CurrentUser() user: AuthUser, @Query() q: Record<string, string | undefined>) {
    return this.svc.previstas(user, q);
  }

  @Post("previstas/antecipar")
  @RequirePermission("os", A)
  anteciparLote(@CurrentUser() user: AuthUser, @Body() body: ItemIdsBody) {
    return this.svc.anteciparLote(user, body.itemIds);
  }

  @Post("gerar-os")
  @RequirePermission("os", O)
  gerar(@CurrentUser() user: AuthUser) {
    return this.svc.gerarOsDia(user);
  }

  @Get(":id")
  obter(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.obter(user, id);
  }

  @Patch(":id")
  @RequirePermission("os", A)
  alterar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: PlanoBody) {
    return this.svc.alterar(user, id, body as unknown as Record<string, unknown>);
  }

  @Post(":id/status")
  @RequirePermission("os", A)
  status(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: StatusBody) {
    return this.svc.mudarStatus(user, id, body.status, body.aplicarVinculados);
  }

  @Delete(":id")
  @RequirePermission("os", A)
  excluir(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.excluir(user, id);
  }

  @Post(":id/duplicar")
  @RequirePermission("os", A)
  duplicar(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.duplicar(user, id);
  }

  @Post(":id/vincular")
  @RequirePermission("os", A)
  vincular(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: IdsBody) {
    return this.svc.vincular(user, id, body.planoIds);
  }

  @Post(":id/desvincular")
  @RequirePermission("os", A)
  desvincular(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: IdsBody) {
    return this.svc.desvincular(user, id, body.planoIds);
  }

  @Get(":id/itens")
  itens(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.obter(user, id).then((p) => p.itens);
  }

  @Post(":id/itens/adicionar-ausentes")
  @RequirePermission("os", A)
  ausentes(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ModeloBody) {
    return this.svc.adicionarAusentes(user, id, body.modeloId);
  }

  @Post(":id/itens")
  @RequirePermission("os", A)
  adicionar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ItensBody) {
    return this.svc.adicionarItens(user, id, body);
  }

  @Patch(":id/itens/:itemId")
  @RequirePermission("os", O)
  alterarItem(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Param("itemId") itemId: string,
    @Body() body: ItemPatchBody,
  ) {
    return this.svc.alterarItem(user, id, itemId, body);
  }

  @Delete(":id/itens/:itemId")
  @RequirePermission("os", A)
  removerItem(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("itemId") itemId: string) {
    return this.svc.removerItem(user, id, itemId);
  }

  @Get(":id/itens/:itemId/legado")
  @RequirePermission("os", A)
  legado(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("itemId") itemId: string) {
    return this.svc.legadoDoItem(user, id, itemId);
  }

  @Post(":id/itens/:itemId/vincular-legado")
  @RequirePermission("os", A)
  vincularLegado(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("itemId") itemId: string) {
    return this.svc.vincularLegadoItem(user, id, itemId);
  }

  @Post(":id/itens/:itemId/antecipar")
  @RequirePermission("os", A)
  antecipar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("itemId") itemId: string) {
    return this.svc.antecipar(user, id, itemId);
  }

  @Get(":id/cobertura-modelos")
  cobertura(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.coberturaModelos(user, id);
  }

  @Get(":id/rh")
  rh(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.listarRh(user, id);
  }

  @Put(":id/rh")
  @RequirePermission("os", A)
  salvarRh(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: RhBody) {
    return this.svc.salvarRh(user, id, body.items);
  }

  @Get(":id/materiais")
  materiais(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.listarMateriais(user, id);
  }

  @Put(":id/materiais")
  @RequirePermission("os", A)
  salvarMateriais(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: MateriaisBody) {
    return this.svc.salvarMateriais(user, id, body.items);
  }

  @Get(":id/observadores")
  observadores(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.listarObservadores(user, id);
  }

  @Put(":id/observadores")
  @RequirePermission("os", A)
  salvarObs(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ObsBody) {
    return this.svc.salvarObservadores(user, id, body.items);
  }

  @Get(":id/ronda-alvos")
  ronda(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.listarRonda(user, id);
  }

  @Put(":id/ronda-alvos")
  @RequirePermission("os", A)
  salvarRonda(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: RondaBody) {
    return this.svc.salvarRonda(user, id, body);
  }

  @Get(":id/previa-datas")
  previa(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query("itemId") itemId?: string) {
    return this.svc.previa(user, id, itemId);
  }

  @Get(":id/log")
  log(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query("page") page?: string) {
    return this.svc.listarLog(user, id, Math.max(1, Number(page ?? 1)));
  }

  @Get(":id/ocorrencias")
  ocorrencias(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.svc.ocorrencias(user, id);
  }
}

@Controller("feriados")
@RequirePermission("os", PERMISSAO_NIVEL.LEITURA)
export class FeriadosController {
  constructor(private readonly svc: PlanosManutencaoService) {}

  @Get()
  listar(@CurrentUser() user: AuthUser) {
    return this.svc.feriados(user);
  }

  @Post()
  @RequirePermission("os", A)
  criar(@CurrentUser() user: AuthUser, @Body() body: FeriadoBody) {
    return this.svc.criarFeriado(user, body);
  }

  @Patch(":id")
  @RequirePermission("os", A)
  alterar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: FeriadoBody) {
    return this.svc.alterarFeriado(user, id, body);
  }
}

async function enviar(res: Response, formato: string | undefined, nome: string, colunas: string[], linhas: string[][]) {
  if (formato === "pdf") {
    const buf = await tabelaPdf(nome, colunas, linhas);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nome}.pdf"`);
    res.send(buf);
    return;
  }
  const buf = await tabelaXlsx(nome, colunas, linhas);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${nome}.xlsx"`);
  res.send(buf);
}
