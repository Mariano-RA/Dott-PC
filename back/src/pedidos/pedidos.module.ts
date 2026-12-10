import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { ClientesModule } from "../clientes/clientes.module";
import { ProductosModule } from "../productos/producto.module";
import { Pedido } from "./entities/pedido.entity";
import { PedidoItem } from "./entities/pedido-item.entity";
import { PedidoHistorial } from "./entities/pedido-historial.entity";
import { PedidosAdminController } from "./pedidos-admin.controller";
import { PedidosController } from "./pedidos.controller";
import { PedidosService } from "./pedidos.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([Pedido, PedidoItem, PedidoHistorial]),
    // Precios del catálogo (D2) y direcciones del cliente (D5).
    ProductosModule,
    ClientesModule,
  ],
  controllers: [PedidosController, PedidosAdminController],
  providers: [PedidosService],
})
export class PedidosModule {}
