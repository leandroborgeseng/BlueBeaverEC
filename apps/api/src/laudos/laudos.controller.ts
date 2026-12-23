import { Body, Controller, Get, Param, Patch, Post, Put, Query, Res, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  MinLength,
} from "class-validator";
import { ResultadoLaudo, TipoLaudo } from "@prisma/client";
import type { Response } from "express";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequirePermission } from "../auth/permissions.guard";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator";
import { LaudosService } from "./laudos.service";

class CreateLaudoDto {
  @IsEnum(TipoLaudo)
  tipo!: TipoLaudo;

  @IsString()
  equipamentoTag!: string;

  @IsOptional()
  @IsString()
  procedimentoId?: string;

  @IsOptional()
  @IsString()
  instrumentoId?: string;

  @IsOptional()
  @IsString()
  responsavelTecnicoId?: string;

  @IsOptional()
  @IsString()
  tecnicoNome?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  osNumero?: number;

  @IsOptional()
  @IsArray()
  respostas?: unknown[];

  @IsOptional()
  @IsObject()
  metadados?: Record<string, unknown>;

  @IsOptional()
  @IsEnum(ResultadoLaudo)
  resultado?: ResultadoLaudo;

  @IsOptional()
  @IsString()
  @MinLength(3)
  justificativaRessalva?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  validadeMeses?: number;

  @IsOptional()
  @IsBoolean()
  fluxoAnalise?: boolean;
}

class PromoverAssinaturaDto {
  @IsEnum(ResultadoLaudo)
  resultado!: ResultadoLaudo;

  @IsOptional()
  @IsString()
  @MinLength(3)
  justificativaRessalva?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  validadeMeses?: number;
}

class PatchLaudoDto {
  @IsOptional()
  @IsArray()
  respostas?: unknown[];

  @IsOptional()
  @IsObject()
  metadados?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  instrumentoId?: string;

  @IsOptional()
  @IsString()
  tecnicoNome?: string;

  @IsOptional()
  @IsString()
  responsavelTecnicoId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  osNumero?: number;

  @IsOptional()
  @IsString()
  justificativaRessalva?: string;
}

class RetificarDto {
  @IsString()
  @MinLength(3)
  justificativa!: string;

  @IsOptional()
  @IsArray()
  respostas?: unknown[];

  @IsOptional()
  @IsEnum(ResultadoLaudo)
  resultado?: ResultadoLaudo;

  @IsOptional()
  @IsString()
  justificativaRessalva?: string;
}

class VisivelPortalDto {
  @IsBoolean()
  visivel!: boolean;
}

class DefinirPadroesDto {
  @IsArray()
  padroes!: Array<{ instrumentoId: string; papel?: "MEDICAO" | "AMBIENTAL"; tipoPadrao?: string | null }>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  versaoRegistro?: number;
}

class AprovarAnaliseDto {
  @IsOptional()
  @IsString()
  parecer?: string;

  @IsOptional()
  @IsEnum(ResultadoLaudo)
  resultado?: ResultadoLaudo;

  @IsOptional()
  @IsString()
  justificativaRessalva?: string;
}

class ReprovarAnaliseDto {
  @IsString({ message: "Parecer obrigatório na reprovação." })
  @MinLength(1, { message: "Parecer obrigatório na reprovação." })
  parecer!: string;
}

class DevolverAnaliseDto {
  @IsString({ message: "Motivo obrigatório para devolver o laudo." })
  @MinLength(1, { message: "Motivo obrigatório para devolver o laudo." })
  motivo!: string;
}

class MedicoesDto {
  @IsArray()
  medicoes!: Array<{
    itemId: string;
    pontoId: string;
    leituras: Array<number | null | undefined>;
    laudoPadraoId?: string | null;
    ordem?: number;
  }>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  versaoRegistro?: number;
}

@Controller("laudos")
@UseGuards(JwtAuthGuard)
@RequirePermission("laudos", PERMISSAO_NIVEL.LEITURA)
export class LaudosController {
  constructor(private readonly laudos: LaudosService) {}

  /** Fila de análise. Rota estática antes de `:id`. RN-L41: filtros + contador. */
  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Get("aguardando-analise")
  fila(
    @CurrentUser() user: AuthUser,
    @Query("tipo") tipo?: string,
    @Query("procedimento") procedimento?: string,
    @Query("tecnico") tecnico?: string,
    @Query("oficina") oficina?: string,
    @Query("de") de?: string,
    @Query("ate") ate?: string,
  ) {
    return this.laudos.filaAnalise(user, { tipo, procedimento, tecnico, oficina, de, ate });
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query("tipo") tipo?: TipoLaudo,
    @Query("equipamentoTag") equipamentoTag?: string,
    @Query("resultado") resultado?: ResultadoLaudo,
  ) {
    return this.laudos.list(user.estabelecimentoId, tipo, equipamentoTag, resultado);
  }

  /** RN-L44: certificados/laudos vinculados à OS. */
  @Get("os/:osNumero/certificados")
  certificadosOs(@CurrentUser() user: AuthUser, @Param("osNumero") osNumero: string) {
    return this.laudos.certificadosDaOs(user, osNumero);
  }

  @Get(":id/previa")
  previa(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.payloadRelatorio(user.estabelecimentoId, id);
  }

  @Get(":id/relatorio.pdf")
  async relatorioPdf(@CurrentUser() user: AuthUser, @Param("id") id: string, @Res() res: Response) {
    const { pdf, nome } = await this.laudos.relatorioPdf(user.estabelecimentoId, id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${nome.replace(/"/g, "")}"`);
    res.send(pdf);
  }

  @Get(":id/padroes")
  padroes(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.listarPadroes(user, id);
  }

  @Get(":id/medicoes")
  medicoes(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.listarMedicoes(user, id);
  }

  @Get(":id/eventos")
  eventos(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.eventosAnalise(user, id);
  }

  @Get(":id/certificado.pdf")
  async certificadoPdf(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Query("calculos") calculos: string | undefined,
    @Query("assinatura") assinatura: string | undefined,
    @Res() res: Response,
  ) {
    const { pdf, nome } = await this.laudos.certificadoLaudoPdf(user.estabelecimentoId, id, {
      incluirCalculos: calculos === "1" || calculos === "true",
      incluirAssinaturaDigital: assinatura === "1" || assinatura === "true",
    });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="${nome.replace(/"/g, "")}"`);
    res.send(pdf);
  }

  @Get(":id")
  byId(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.byId(user.estabelecimentoId, id);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: CreateLaudoDto) {
    return this.laudos.create(user, {
      ...body,
      respostas: body.respostas as never,
    });
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Patch(":id")
  patch(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: PatchLaudoDto) {
    return this.laudos.atualizarRascunho(user, id, {
      ...body,
      respostas: body.respostas as never,
    });
  }

  /** B17: rascunho passa a usar a revisão vigente do certificado do padrão (recalcula). */
  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post(":id/atualizar-padrao")
  atualizarPadrao(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.atualizarPadraoRascunho(user, id);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Put(":id/padroes")
  definirPadroes(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: DefinirPadroesDto) {
    return this.laudos.definirPadroes(user, id, body);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Put(":id/medicoes")
  salvarMedicoes(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: MedicoesDto) {
    return this.laudos.salvarMedicoes(user, id, body);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post(":id/calcular")
  calcular(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: MedicoesDto) {
    return this.laudos.calcularMedicoes(user, id, body);
  }

  /** Emissão: técnico envia o fluxo novo para análise. Laudo legado continua exigindo aprovação dentro do serviço. */
  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post(":id/finalizar")
  finalizar(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.finalizar(user, id);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/aprovar")
  aprovar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: AprovarAnaliseDto) {
    return this.laudos.aprovarAnalise(user, id, {
      parecer: body.parecer,
      resultado: body.resultado === ResultadoLaudo.APROVADO_COM_RESSALVAS ? "APROVADO_COM_RESSALVAS" : body.resultado === ResultadoLaudo.APROVADO ? "APROVADO" : undefined,
      justificativaRessalva: body.justificativaRessalva,
    });
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/reprovar")
  reprovar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ReprovarAnaliseDto) {
    return this.laudos.reprovarAnalise(user, id, body.parecer);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/devolver")
  devolver(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: DevolverAnaliseDto) {
    return this.laudos.devolverAnalise(user, id, body.motivo);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/retificar")
  retificar(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: RetificarDto) {
    return this.laudos.retificar(user, id, {
      ...body,
      respostas: body.respostas as never,
    });
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/visivel-portal")
  visivel(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: VisivelPortalDto) {
    return this.laudos.setVisivelPortal(user, id, body.visivel);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  @Post(":id/promover-assinatura")
  promover(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body() body: PromoverAssinaturaDto,
  ) {
    return this.laudos.promoverAssinatura(user, id, body);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post("preventiva/:id/gerar-os-corretiva")
  gerarPreventiva(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.gerarOsCorretiva(user, id);
  }

  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO)
  @Post(":id/gerar-os-corretiva")
  gerar(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.gerarOsCorretiva(user, id);
  }
}
