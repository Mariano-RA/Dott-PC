import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { ClienteSub } from "../clientes/cliente-sub.decorator";
import { CrearPedidoDto } from "./dto/crear-pedido.dto";
import { PedidoDetalle, PedidoResumen } from "./dto/pedido-response.dto";
import { PedidosService } from "./pedidos.service";

/**
 * Pedidos del cliente (C7-C9). Solo exigen un token válido (D9); el dueño sale siempre del
 * token (`@ClienteSub`), nunca del cuerpo ni de la URL.
 */
@UseGuards(AuthorizationGuard)
@Controller("pedidos")
export class PedidosController {
  constructor(private readonly pedidosService: PedidosService) {}

  @Post()
  crearPedido(
    @ClienteSub() sub: string,
    @Body() dto: CrearPedidoDto
  ): Promise<PedidoDetalle> {
    return this.pedidosService.crearPedido(sub, dto);
  }

  @Get()
  listarPedidos(@ClienteSub() sub: string): Promise<PedidoResumen[]> {
    return this.pedidosService.listarPedidos(sub);
  }

  @Get(":id")
  obtenerPedido(
    @ClienteSub() sub: string,
    @Param("id", ParseIntPipe) id: number
  ): Promise<PedidoDetalle> {
    return this.pedidosService.obtenerPedido(sub, id);
  }
}
