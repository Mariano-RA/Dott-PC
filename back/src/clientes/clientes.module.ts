import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ClientesController } from "./clientes.controller";
import { ClientesService } from "./clientes.service";
import { Cliente } from "./entities/cliente.entity";
import { Direccion } from "./entities/direccion.entity";

@Module({
  imports: [TypeOrmModule.forFeature([Cliente, Direccion])],
  controllers: [ClientesController],
  providers: [ClientesService],
  exports: [ClientesService],
})
export class ClientesModule {}
