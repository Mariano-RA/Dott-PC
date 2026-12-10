import { UnauthorizedException } from "@nestjs/common";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { PermissionGuard } from "../authTest/permission.guard";
import { ClientesController } from "./clientes.controller";
import { extraerClienteSub } from "./cliente-sub.decorator";

describe("ClientesController", () => {
  // CA-1, CA-2 (D9): todo el controlador exige token válido y ningún permiso extra.
  it("CA-1 CA-2: protege todas las rutas solo con AuthorizationGuard", () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, ClientesController);

    expect(guards).toEqual([AuthorizationGuard]);
    expect(guards).not.toContain(PermissionGuard);
  });

  // CA-1, CA-2
  it("CA-1 CA-2: pasa al servicio el sub del token", async () => {
    const service = {
      obtenerPerfil: jest.fn().mockResolvedValue({}),
      eliminarDireccion: jest.fn().mockResolvedValue(undefined),
    } as any;
    const controller = new ClientesController(service);

    await controller.obtenerPerfil("auth0|a");
    await controller.eliminarDireccion("auth0|a", 7);

    expect(service.obtenerPerfil).toHaveBeenCalledWith("auth0|a");
    expect(service.eliminarDireccion).toHaveBeenCalledWith("auth0|a", 7);
  });
});

describe("extraerClienteSub", () => {
  // CA-1
  it("CA-1: devuelve el sub que dejó el guard en req.auth.payload", () => {
    expect(extraerClienteSub({ auth: { payload: { sub: "auth0|a" } } })).toBe(
      "auth0|a"
    );
  });

  // CA-1
  it.each([
    ["sin auth", {}],
    ["sin sub", { auth: { payload: { permissions: [] } } }],
    ["sub vacío", { auth: { payload: { sub: "" } } }],
    ["sub no texto", { auth: { payload: { sub: 12 } } }],
  ])("CA-1: responde 401 %s", (_caso, request) => {
    expect(() => extraerClienteSub(request)).toThrow(UnauthorizedException);
  });
});
