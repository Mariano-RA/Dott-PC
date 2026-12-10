import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  SetMetadata,
  UseGuards,
} from "@nestjs/common";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { PermissionGuard } from "../authTest/permission.guard";
import { ClienteSub } from "../clientes/cliente-sub.decorator";
import {
  CambiarEstadoDto,
  ListarPedidosAdminQuery,
} from "./dto/admin-pedidos.dto";
import {
  ListadoPedidosAdmin,
  PedidoAdminDetalle,
} from "./dto/pedido-response.dto";
import { PedidosService } from "./pedidos.service";

export const PERMISO_ADMIN_PEDIDOS = "manage:pedidos";

/**
 * Administración de pedidos (C10-C12). Cada ruta exige token válido y el permiso
 * `manage:pedidos` (D9).
 *
 * `@SetMetadata("permissions", ...)` va en cada método y no en la clase: `PermissionGuard`
 * lee el permiso del handler, y en la clase quedaría sin efecto (dejaría pasar a cualquiera).
 */
@Controller("admin/pedidos")
export class PedidosAdminController {
  constructor(private readonly pedidosService: PedidosService) {}

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", [PERMISO_ADMIN_PEDIDOS])
  @Get()
  listarPedidos(
    @Query() query: ListarPedidosAdminQuery
  ): Promise<ListadoPedidosAdmin> {
    return this.pedidosService.listarPedidosAdmin(query);
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", [PERMISO_ADMIN_PEDIDOS])
  @Get(":id")
  obtenerPedido(
    @Param("id", ParseIntPipe) id: number
  ): Promise<PedidoAdminDetalle> {
    return this.pedidosService.obtenerPedidoAdmin(id);
  }

  /** El autor del cambio sale del token (D14), nunca del cuerpo. */
  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", [PERMISO_ADMIN_PEDIDOS])
  @Patch(":id/estado")
  cambiarEstado(
    @ClienteSub() usuarioSub: string,
    @Param("id", ParseIntPipe) id: number,
    @Body() dto: CambiarEstadoDto
  ): Promise<PedidoAdminDetalle> {
    return this.pedidosService.cambiarEstado(id, dto, usuarioSub);
  }
}
