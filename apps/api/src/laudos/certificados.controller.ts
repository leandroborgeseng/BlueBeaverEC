import { Body, Controller, Get, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import { TipoLaudo } from "@prisma/client";
import { IsString, MinLength } from "class-validator";
import type { Response } from "express";
import { PERMISSAO_NIVEL } from "@aion/shared";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequirePermission } from "../auth/permissions.guard";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator";
import { LaudosService } from "./laudos.service";

class ReabrirDto {
  @IsString()
  @MinLength(3)
  justificativa!: string;
}

@Controller("certificados")
@UseGuards(JwtAuthGuard)
@RequirePermission("laudos", PERMISSAO_NIVEL.LEITURA)
export class CertificadosController {
  constructor(private readonly laudos: LaudosService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query("tipo") tipo?: TipoLaudo,
    @Query("situacao") situacao?: string,
    @Query("numero") numero?: string,
    @Query("tag") tag?: string,
    @Query("procedimento") procedimento?: string,
    @Query("de") de?: string,
    @Query("ate") ate?: string,
  ) {
    return this.laudos.certificadosListagem(user.estabelecimentoId, {
      tipo,
      situacao,
      numero,
      tag,
      procedimento,
      de,
      ate,
    });
  }

  @Get(":id/documento.pdf")
  async documentoPdf(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Res() res: Response,
  ) {
    const original = await this.laudos.certificadoPdfOriginal(user.estabelecimentoId, id);
    if (original) {
      res.setHeader("Content-Type", original.mimeType || "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${original.nomeArquivo.replace(/"/g, "")}"`,
      );
      res.send(Buffer.from(original.conteudo));
      return;
    }

    const { pdf, nome } = await this.laudos.relatorioPdf(user.estabelecimentoId, id);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${nome.replace(/"/g, "")}"`);
    res.send(pdf);
  }

  @Get(":id/documento")
  documento(@CurrentUser() user: AuthUser, @Param("id") id: string) {
    return this.laudos.certificadoDocumento(user.estabelecimentoId, id);
  }

  @Post(":id/reabrir")
  @RequirePermission("laudos", PERMISSAO_NIVEL.EDICAO_APROVACAO)
  reabrir(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body() body: ReabrirDto) {
    return this.laudos.reabrirCertificado(user, id, body.justificativa);
  }
}
