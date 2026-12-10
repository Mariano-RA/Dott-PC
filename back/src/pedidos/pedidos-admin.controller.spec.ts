import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AuthorizationGuard } from "../authTest/authorization.guard";
import { PermissionGuard } from "../authTest/permission.guard";
import { PedidosAdminController } from "./pedidos-admin.controller";
import { PedidosModule } from "./pedidos.module";
import { PedidosService } from "./pedidos.service";

const RUTAS: Array<["get" | "patch", string]> = [
  ["get", "/admin/pedidos"],
  ["get", "/admin/pedidos/1"],
  ["patch", "/admin/pedidos/1/estado"],
];

/** Entorno de producción: sin bypass local, los guards reales deciden. */
const ENV: Record<string, string> = {
  NODE_ENV: "production",
  ISSUER_BASE_URL: "https://ejemplo.invalid/",
  AUDIENCE: "https://api.ejemplo.invalid",
};

describe("PedidosAdminController (HTTP)", () => {
  let app: INestApplication;
  const pedidosService = {
    listarPedidosAdmin: jest
      .fn()
      .mockResolvedValue({ items: [], total: 0, page: 1, limit: 20 }),
    obtenerPedidoAdmin: jest.fn().mockResolvedValue({ id: 1 }),
    cambiarEstado: jest.fn().mockResolvedValue({ id: 1 }),
  };

  /**
   * Con `payload` reemplaza solo la validación del token de Auth0 (que necesita red) por uno
   * ya validado; `PermissionGuard` sigue siendo el real. Sin `payload`, los dos guards son reales.
   */
  async function boot(payload?: Record<string, unknown>) {
    let builder = Test.createTestingModule({
      controllers: [PedidosAdminController],
      providers: [
        { provide: PedidosService, useValue: pedidosService },
        { provide: ConfigService, useValue: { get: (k: string) => ENV[k] } },
      ],
    });
    if (payload) {
      const tokenValidado: CanActivate = {
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().auth = { payload };
          return true;
        },
      };
      builder = builder
        .overrideGuard(AuthorizationGuard)
        .useValue(tokenValidado);
    }
    const moduleRef = await builder.compile();
    app = moduleRef.createNestApplication();
    // Igual que main.ts
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      })
    );
    await app.init();
  }

  const http = () => request(app.getHttpServer());
  const llamar = (metodo: "get" | "patch", ruta: string) =>
    metodo === "get"
      ? http().get(ruta)
      : http().patch(ruta).send({ estado: "CONFIRMADO" });

  beforeEach(() => jest.clearAllMocks());
  afterEach(async () => app?.close());

  // CA-12: el módulo que importa AppModule expone las rutas de administración.
  it("CA-12: PedidosModule registra PedidosAdminController", () => {
    expect(Reflect.getMetadata("controllers", PedidosModule)).toContain(
      PedidosAdminController
    );
  });

  // CA-5: cada handler exige manage:pedidos (PermissionGuard lee el permiso del handler).
  it("CA-5: cada ruta declara los dos guards y el permiso manage:pedidos", () => {
    for (const handler of [
      PedidosAdminController.prototype.listarPedidos,
      PedidosAdminController.prototype.obtenerPedido,
      PedidosAdminController.prototype.cambiarEstado,
    ]) {
      expect(Reflect.getMetadata("permissions", handler)).toEqual([
        "manage:pedidos",
      ]);
      expect(Reflect.getMetadata("__guards__", handler)).toEqual([
        AuthorizationGuard,
        PermissionGuard,
      ]);
    }
  });

  describe("sin token", () => {
    beforeEach(() => boot());

    // CA-5: sin token, 401 en las tres rutas y el servicio no se toca.
    it.each(RUTAS)("CA-5: %s %s responde 401", async (metodo, ruta) => {
      await llamar(metodo, ruta).expect(401);
      expect(pedidosService.listarPedidosAdmin).not.toHaveBeenCalled();
      expect(pedidosService.obtenerPedidoAdmin).not.toHaveBeenCalled();
      expect(pedidosService.cambiarEstado).not.toHaveBeenCalled();
    });
  });

  describe("con token sin el permiso", () => {
    // CA-5: un cliente común (sin permisos) recibe 403.
    it.each(RUTAS)(
      "CA-5: %s %s responde 403 sin permisos",
      async (metodo, ruta) => {
        await boot({ sub: "auth0|cliente", permissions: [] });
        await llamar(metodo, ruta).expect(403);
        expect(pedidosService.cambiarEstado).not.toHaveBeenCalled();
      }
    );

    // CA-5: otro permiso de admin (create:tablas) no alcanza (D9).
    it.each(RUTAS)(
      "CA-5: %s %s responde 403 con create:tablas",
      async (metodo, ruta) => {
        await boot({ sub: "auth0|admin", permissions: ["create:tablas"] });
        await llamar(metodo, ruta).expect(403);
        expect(pedidosService.listarPedidosAdmin).not.toHaveBeenCalled();
      }
    );
  });

  describe("con manage:pedidos", () => {
    beforeEach(() =>
      boot({ sub: "auth0|admin", permissions: ["manage:pedidos"] })
    );

    // CA-5: listado con filtro y paginado convertidos desde la query.
    it("CA-5: GET /admin/pedidos pasa estado, page y limit como números", async () => {
      await http()
        .get("/admin/pedidos?estado=ENVIADO&page=2&limit=50")
        .expect(200);
      expect(pedidosService.listarPedidosAdmin).toHaveBeenCalledWith({
        estado: "ENVIADO",
        page: 2,
        limit: 50,
      });
    });

    // CA-5: sin parámetros, el servicio aplica los valores por defecto.
    it("CA-5: GET /admin/pedidos sin parámetros responde 200", async () => {
      await http().get("/admin/pedidos").expect(200, {
        items: [],
        total: 0,
        page: 1,
        limit: 20,
      });
    });

    // CA-5: parámetros inválidos → 400 (C10).
    it.each([
      "estado=ENTREGAD",
      "page=0",
      "page=abc",
      "limit=0",
      "limit=101",
      "limit=2.5",
      "otro=1",
    ])("CA-5: GET /admin/pedidos?%s responde 400", async (query) => {
      await http().get(`/admin/pedidos?${query}`).expect(400);
      expect(pedidosService.listarPedidosAdmin).not.toHaveBeenCalled();
    });

    // CA-5
    it("CA-5: GET /admin/pedidos/:id pasa el id numérico", async () => {
      await http().get("/admin/pedidos/7").expect(200);
      expect(pedidosService.obtenerPedidoAdmin).toHaveBeenCalledWith(7);
    });

    // CA-5
    it("CA-5: un id no numérico responde 400", async () => {
      await http().get("/admin/pedidos/abc").expect(400);
      await http()
        .patch("/admin/pedidos/abc/estado")
        .send({ estado: "CONFIRMADO" })
        .expect(400);
    });

    // CA-5: el 404 del servicio llega tal cual.
    it("CA-5: un pedido inexistente responde 404", async () => {
      pedidosService.obtenerPedidoAdmin.mockRejectedValueOnce(
        new NotFoundException("Pedido no encontrado")
      );
      await http().get("/admin/pedidos/99").expect(404);
    });

    // CA-6: el autor del cambio es el sub del token (D14).
    it("CA-6: PATCH pasa el sub del token como autor del cambio", async () => {
      await http()
        .patch("/admin/pedidos/3/estado")
        .send({ estado: "CANCELADO", nota: "  Sin stock  " })
        .expect(200);
      expect(pedidosService.cambiarEstado).toHaveBeenCalledWith(
        3,
        { estado: "CANCELADO", nota: "Sin stock" },
        "auth0|admin"
      );
    });

    // CA-6: el cuerpo no puede elegir autor, estado anterior ni otro campo.
    it.each([
      { estado: "CONFIRMADO", usuarioSub: "auth0|otro" },
      { estado: "CONFIRMADO", estadoAnterior: "PENDIENTE" },
      { estado: "NO_EXISTE" },
      {},
      { estado: "CONFIRMADO", nota: "x".repeat(301) },
      { estado: "CONFIRMADO", nota: 5 },
    ])("CA-6: PATCH con cuerpo inválido %j responde 400", async (cuerpo) => {
      await http().patch("/admin/pedidos/1/estado").send(cuerpo).expect(400);
      expect(pedidosService.cambiarEstado).not.toHaveBeenCalled();
    });

    // CA-6: una nota de 300 caracteres es válida (límite de C12).
    it("CA-6: PATCH acepta una nota de 300 caracteres", async () => {
      await http()
        .patch("/admin/pedidos/1/estado")
        .send({ estado: "CONFIRMADO", nota: "x".repeat(300) })
        .expect(200);
    });
  });

  describe("token sin sub", () => {
    // CA-6: sin sub no hay a quién atribuir el cambio: 401 y nada se escribe.
    it("CA-6: PATCH con un token sin sub responde 401", async () => {
      await boot({ permissions: ["manage:pedidos"] });
      await http()
        .patch("/admin/pedidos/1/estado")
        .send({ estado: "CONFIRMADO" })
        .expect(401);
      expect(pedidosService.cambiarEstado).not.toHaveBeenCalled();
    });
  });
});
