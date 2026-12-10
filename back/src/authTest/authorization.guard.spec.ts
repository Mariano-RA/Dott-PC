import { ExecutionContext, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { UnauthorizedError } from "express-oauth2-jwt-bearer";
import { AuthorizationGuard } from "./authorization.guard";

function guardCon(env: Record<string, string>): AuthorizationGuard {
  const config = {
    get: (clave: string) =>
      ({
        ISSUER_BASE_URL: "https://ejemplo.invalid/",
        AUDIENCE: "https://api.ejemplo.invalid",
        ...env,
      }[clave]),
  } as unknown as ConfigService;
  return new AuthorizationGuard(config);
}

function contextoCon(request: any): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

describe("AuthorizationGuard: bypass local (D15)", () => {
  // CA-12 (D15): el bypass local identifica un cliente y habilita la administración de pedidos.
  it("CA-12: con el bypass activo fuera de producción arma sub local-dev y los dos permisos", async () => {
    const request: any = { headers: {} };
    const guard = guardCon({
      NODE_ENV: "development",
      LOCAL_DEV_AUTH_BYPASS: "true",
    });

    await expect(guard.canActivate(contextoCon(request))).resolves.toBe(true);
    expect(request.auth).toEqual({
      payload: {
        sub: "local-dev",
        permissions: ["create:tablas", "manage:pedidos"],
      },
    });
  });

  // CA-12 (D15): en producción el bypass no aplica aunque la variable esté en true.
  it("CA-12: en producción ignora el bypass y valida el token", async () => {
    const request: any = { headers: {} };
    const guard = guardCon({
      NODE_ENV: "production",
      LOCAL_DEV_AUTH_BYPASS: "true",
    });
    const validarToken = jest.fn(async () => {
      throw new UnauthorizedError("sin token");
    });
    (guard as any).authMiddleware = validarToken;

    await expect(
      guard.canActivate(contextoCon(request))
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(validarToken).toHaveBeenCalledTimes(1);
    expect(request.auth).toBeUndefined();
  });
});
