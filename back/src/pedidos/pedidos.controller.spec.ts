import { GUARDS_METADATA } from "@nestjs/common/constants";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { PermissionGuard } from "../authTest/permission.guard";
import { PedidosController } from "./pedidos.controller";
import { CrearPedidoDto } from "./dto/crear-pedido.dto";

describe("PedidosController", () => {
  // CA-3, CA-4 (D9): todo el controlador exige token válido y ningún permiso extra.
  it("CA-3 CA-4: protege todas las rutas solo con AuthorizationGuard", () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, PedidosController);

    expect(guards).toEqual([AuthorizationGuard]);
    expect(guards).not.toContain(PermissionGuard);
  });

  // CA-3, CA-4
  it("CA-3 CA-4: pasa al servicio el sub del token en las tres rutas", async () => {
    const service = {
      crearPedido: jest.fn().mockResolvedValue({}),
      listarPedidos: jest.fn().mockResolvedValue([]),
      obtenerPedido: jest.fn().mockResolvedValue({}),
    } as any;
    const controller = new PedidosController(service);
    const dto: CrearPedidoDto = {
      items: [{ productoId: 1, cantidad: 1 }],
      modalidadEntrega: "RETIRO",
    };

    await controller.crearPedido("auth0|a", dto);
    await controller.listarPedidos("auth0|a");
    await controller.obtenerPedido("auth0|a", 7);

    expect(service.crearPedido).toHaveBeenCalledWith("auth0|a", dto);
    expect(service.listarPedidos).toHaveBeenCalledWith("auth0|a");
    expect(service.obtenerPedido).toHaveBeenCalledWith("auth0|a", 7);
  });
});
