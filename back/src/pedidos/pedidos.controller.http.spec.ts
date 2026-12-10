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
import { PedidosController } from "./pedidos.controller";
import { PedidosModule } from "./pedidos.module";
import { PedidosService } from "./pedidos.service";

type Metodo = "get" | "post";

/** Las tres rutas de C7-C9. */
const RUTAS: Array<[Metodo, string]> = [
  ["post", "/pedidos"],
  ["get", "/pedidos"],
  ["get", "/pedidos/7"],
];

/** Entorno de producción: sin bypass local, el guard real decide (D15). */
const ENV: Record<string, string> = {
  NODE_ENV: "production",
  ISSUER_BASE_URL: "https://ejemplo.invalid/",
  AUDIENCE: "https://api.ejemplo.invalid",
};

const SUB = "auth0|cliente-a";

const retiro = {
  items: [{ productoId: 10, cantidad: 2 }],
  modalidadEntrega: "RETIRO",
};

const envio = {
  items: [{ productoId: 10, cantidad: 1 }],
  modalidadEntrega: "ENVIO",
  direccionId: 3,
};

/**
 * Borde HTTP de `/pedidos` con el `ValidationPipe` y el `AuthorizationGuard` reales.
 * El spec unitario (`pedidos.controller.spec.ts`) ya cubre metadatos de guard y delegación;
 * acá se prueba el cableado de rutas, el pipe y los códigos de estado.
 */
describe("PedidosController (HTTP)", () => {
  let app: INestApplication;
  const servicio = {
    crearPedido: jest.fn(),
    listarPedidos: jest.fn(),
    obtenerPedido: jest.fn(),
  };

  /**
   * Con `payload` reemplaza solo la validación del token de Auth0 (necesita red) por uno ya
   * validado; el pipe, los decoradores y el servicio siguen siendo los reales.
   */
  async function boot(payload?: Record<string, unknown>) {
    let builder = Test.createTestingModule({
      controllers: [PedidosController],
      providers: [
        { provide: PedidosService, useValue: servicio },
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
      builder = builder.overrideGuard(AuthorizationGuard).useValue(tokenValidado);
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
  const pedir = (metodo: Metodo, ruta: string) =>
    metodo === "get" ? http().get(ruta) : http().post(ruta);

  beforeEach(() => jest.clearAllMocks());
  afterEach(async () => app?.close());

  // CA-12: el módulo que importa AppModule expone el controlador del cliente.
  it("CA-12: PedidosModule registra PedidosController", () => {
    expect(Reflect.getMetadata("controllers", PedidosModule)).toContain(
      PedidosController
    );
  });

  describe("sin token", () => {
    beforeEach(() => boot());

    // CA-3, CA-4 (D9): sin token, 401 en las tres rutas y el servicio no se toca.
    it.each(RUTAS)("CA-3 CA-4: %s %s responde 401", async (metodo, ruta) => {
      await pedir(metodo, ruta).send(retiro).expect(401);
      expect(servicio.crearPedido).not.toHaveBeenCalled();
      expect(servicio.listarPedidos).not.toHaveBeenCalled();
      expect(servicio.obtenerPedido).not.toHaveBeenCalled();
    });
  });

  describe("con token válido", () => {
    beforeEach(() => boot({ sub: SUB }));

    // CA-3: crear un pedido válido devuelve 201 y usa el sub del token.
    it("CA-3: POST /pedidos responde 201 con el detalle creado", async () => {
      servicio.crearPedido.mockResolvedValue({ id: 1, estado: "PENDIENTE" });

      const res = await http().post("/pedidos").send(retiro).expect(201);

      expect(res.body).toEqual({ id: 1, estado: "PENDIENTE" });
      expect(servicio.crearPedido).toHaveBeenCalledWith(
        SUB,
        expect.objectContaining(retiro)
      );
    });

    // CA-3: un token sin sub no identifica al dueño: 401 y nada creado.
    it("CA-3: POST /pedidos con un token sin sub responde 401", async () => {
      await boot({ permissions: [] });

      await http().post("/pedidos").send(retiro).expect(401);
      expect(servicio.crearPedido).not.toHaveBeenCalled();
    });

    // CA-3: el cliente solo manda productoId y cantidad; los precios van por el borde.
    it.each([
      ["precioUnitario", { items: [{ productoId: 10, cantidad: 1, precioUnitario: 1 }] }],
      ["subtotal", { items: [{ productoId: 10, cantidad: 1, subtotal: 1 }] }],
      ["total", { total: 1 }],
      ["estado", { estado: "ENTREGADO" }],
      ["clienteSub", { clienteSub: "auth0|otro" }],
    ])(
      "CA-3: POST /pedidos con %s en el cuerpo responde 400",
      async (_campo, cambios) => {
        await http()
          .post("/pedidos")
          .send({ ...retiro, ...cambios })
          .expect(400);
        expect(servicio.crearPedido).not.toHaveBeenCalled();
      }
    );

    // CA-3: ENVIO sin direccionId se rechaza en el borde.
    it("CA-3: POST /pedidos con ENVIO sin direccionId responde 400", async () => {
      await http()
        .post("/pedidos")
        .send({ ...envio, direccionId: undefined })
        .expect(400);
      expect(servicio.crearPedido).not.toHaveBeenCalled();
    });

    // CA-3, D10: una dirección ajena la rechaza el servicio con 404, que llega tal cual.
    it("CA-3: POST /pedidos con una dirección ajena responde 404", async () => {
      servicio.crearPedido.mockRejectedValueOnce(
        new NotFoundException("Dirección no encontrada")
      );

      await http().post("/pedidos").send(envio).expect(404);
    });

    // CA-4: listar los propios.
    it("CA-4: GET /pedidos responde 200 con los del dueño", async () => {
      servicio.listarPedidos.mockResolvedValue([
        {
          id: 1,
          creadoEn: "2026-12-05T10:00:00.000Z",
          estado: "PENDIENTE",
          modalidadEntrega: "RETIRO",
          total: 3000,
          cantidadItems: 2,
        },
      ]);

      const res = await http().get("/pedidos").expect(200);

      expect(res.body).toHaveLength(1);
      expect(servicio.listarPedidos).toHaveBeenCalledWith(SUB);
    });

    // CA-4: el detalle de un pedido propio.
    it("CA-4: GET /pedidos/7 responde 200 y pasa el id numérico", async () => {
      servicio.obtenerPedido.mockResolvedValue({ id: 7 });

      const res = await http().get("/pedidos/7").expect(200);

      expect(res.body).toEqual({ id: 7 });
      expect(servicio.obtenerPedido).toHaveBeenCalledWith(SUB, 7);
    });

    // CA-4: un id no numérico lo corta el ParseIntPipe antes del servicio.
    it("CA-4: GET /pedidos/abc responde 400", async () => {
      await http().get("/pedidos/abc").expect(400);
      expect(servicio.obtenerPedido).not.toHaveBeenCalled();
    });

    // CA-4, D10: un pedido ajeno o inexistente: el 404 del servicio llega tal cual.
    it("CA-4: GET /pedidos/99 responde 404", async () => {
      servicio.obtenerPedido.mockRejectedValueOnce(
        new NotFoundException("Pedido no encontrado")
      );

      await http().get("/pedidos/99").expect(404);
    });
  });
});
