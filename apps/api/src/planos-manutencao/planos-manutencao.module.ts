import { Module } from "@nestjs/common";
import { FeriadosController, PlanosManutencaoController } from "./planos-manutencao.controller";
import { PlanosManutencaoService } from "./planos-manutencao.service";

@Module({
  controllers: [PlanosManutencaoController, FeriadosController],
  providers: [PlanosManutencaoService],
  exports: [PlanosManutencaoService],
})
export class PlanosManutencaoModule {}
