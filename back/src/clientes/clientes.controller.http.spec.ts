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
import { ClientesController } from "./clientes.controller";
import { ClientesModule } from "./clientes.module";
import { ClientesService } from "./clientes.service";

type Metodo = "get" | "put" | "post" | "delete";

/** Las seis rutas de C1-C6. */
const RUTAS: Array<[Metodo, string]> = [
  ["get", "/cliente/perfil"],
  ["put", "/cliente/perfil"],
  ["get", "/cliente/direcciones"],
  ["post", "/cliente/direcciones"],
  ["put", "/cliente/direcciones/7"],
  ["delete", "/cliente/direcciones/7"],
];

/** Entorno de producción: sin bypass local, los guards reales deciden (D15). */
const ENV: Record<string, string> = {
  NODE_ENV: "production",
  ISSUER_BASE_URL: "https://ejemplo.invalid/",
  AUDIENCE: "https://api.ejemplo.invalid",
};

const SUB = "auth0|cliente-a";

const perfil = {
  nombre: "Ana",
  apellido: "García",
  telefono: "1155554444",
  canalNotificacion: "WHATSAPP",
};

const direccion = {
  alias: "Casa",
  calle: "Av. Siempre Viva",
  numero: "742",
  ciudad: "Rosario",
  provincia: "Santa Fe",
  codigoPostal: "2000",
};

const direccionCreada = {
  id: 5,
  ...direccion,
  pisoDepto: null,
  observaciones: null,
  esPrincipal: true,
};

/**
 * Recorre el borde HTTP de `/cliente/*` con el `ValidationPipe` y el `AuthorizationGuard`
 * reales. Los specs unitarios (`clientes.controller.spec.ts`) ya cubren los metadatos del guard
 * y la delegación; acá se prueba el cableado de rutas, el pipe y los códigos de estado.
 */
describe("ClientesController (HTTP)", () => {
  let app: INestApplication;
  const servicio = {
    obtenerPerfil: jest.fn(),
    guardarPerfil: jest.fn(),
    listarDirecciones: jest.fn(),
    crearDireccion: jest.fn(),
    actualizarDireccion: jest.fn(),
    eliminarDireccion: jest.fn(),
  };

  /**
   * Con `payload` reemplaza solo la validación del token de Auth0 (necesita red) por uno ya
   * validado; los decoradores, el pipe y el servicio siguen siendo los reales. Sin `payload`,
   * el `AuthorizationGuard` real decide.
   */
  async function boot(payload?: Record<string, unknown>) {
    let builder = Test.createTestingModule({
      controllers: [ClientesController],
      providers: [
        { provide: ClientesService, useValue: servicio },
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
  const pedir = (metodo: Metodo, ruta: string) => {
    const server = http();
    switch (metodo) {
      case "get":
        return server.get(ruta);
      case "put":
        return server.put(ruta);
      case "post":
        return server.post(ruta);
      case "delete":
        return server.delete(ruta);
    }
  };

  beforeEach(() => jest.clearAllMocks());
  afterEach(async () => app?.close());

  // CA-12: el módulo que importa AppModule expone el controlador del cliente.
  it("CA-12: ClientesModule registra ClientesController", () => {
    expect(Reflect.getMetadata("controllers", ClientesModule)).toContain(
      ClientesController
    );
  });

  describe("sin token", () => {
    beforeEach(() => boot());

    // CA-1, CA-2 (D9): sin token, 401 en las seis rutas y el servicio no se toca.
    it.each(RUTAS)("CA-1 CA-2: %s %s responde 401", async (metodo, ruta) => {
      await pedir(metodo, ruta)
        .send(direccion)
        .expect(401);
      expect(servicio.obtenerPerfil).not.toHaveBeenCalled();
      expect(servicio.guardarPerfil).not.toHaveBeenCalled();
      expect(servicio.listarDirecciones).not.toHaveBeenCalled();
      expect(servicio.crearDireccion).not.toHaveBeenCalled();
      expect(servicio.actualizarDireccion).not.toHaveBeenCalled();
      expect(servicio.eliminarDireccion).not.toHaveBeenCalled();
    });
  });

  describe("perfil (C1, C2) con token válido", () => {
    beforeEach(() => boot({ sub: SUB }));

    // CA-1: la lectura usa el sub del token, no un campo del cuerpo.
    it("CA-1: GET /cliente/perfil responde 200 con el perfil del dueño", async () => {
      servicio.obtenerPerfil.mockResolvedValue({
        nombre: "",
        apellido: "",
        telefono: "",
        canalNotificacion: "EMAIL",
      });

      const res = await http().get("/cliente/perfil").expect(200);

      expect(res.body).toEqual({
        nombre: "",
        apellido: "",
        telefono: "",
        canalNotificacion: "EMAIL",
      });
      expect(servicio.obtenerPerfil).toHaveBeenCalledWith(SUB);
    });

    // CA-1: un token sin sub no identifica al dueño: 401 y nada guardado.
    it("CA-1: GET /cliente/perfil con un token sin sub responde 401", async () => {
      await boot({ permissions: [] });

      await http().get("/cliente/perfil").expect(401);
      expect(servicio.obtenerPerfil).not.toHaveBeenCalled();
    });

    // CA-1: PUT guarda el perfil del dueño.
    it("CA-1: PUT /cliente/perfil guarda el perfil del dueño", async () => {
      servicio.guardarPerfil.mockResolvedValue(perfil);

      const res = await http().put("/cliente/perfil").send(perfil).expect(200);

      expect(res.body).toEqual(perfil);
      expect(servicio.guardarPerfil).toHaveBeenCalledWith(
        SUB,
        expect.objectContaining(perfil)
      );
    });

    // CA-1: el cuerpo no puede elegir el dueño (forbidNonWhitelisted).
    it("CA-1: PUT /cliente/perfil con sub en el cuerpo responde 400", async () => {
      await http()
        .put("/cliente/perfil")
        .send({ ...perfil, sub: "auth0|otro" })
        .expect(400);
      expect(servicio.guardarPerfil).not.toHaveBeenCalled();
    });

    // CA-1: un perfil inválido (C2) se rechaza en el borde.
    it("CA-1: PUT /cliente/perfil con teléfono corto responde 400", async () => {
      await http()
        .put("/cliente/perfil")
        .send({ ...perfil, telefono: "12345" })
        .expect(400);
      expect(servicio.guardarPerfil).not.toHaveBeenCalled();
    });
  });

  describe("direcciones (C3-C6) con token válido", () => {
    beforeEach(() => boot({ sub: SUB }));

    // CA-2: listar las propias.
    it("CA-2: GET /cliente/direcciones responde 200 con las del dueño", async () => {
      servicio.listarDirecciones.mockResolvedValue([direccionCreada]);

      const res = await http().get("/cliente/direcciones").expect(200);

      expect(res.body).toEqual([direccionCreada]);
      expect(servicio.listarDirecciones).toHaveBeenCalledWith(SUB);
    });

    // CA-2: crear devuelve 201.
    it("CA-2: POST /cliente/direcciones responde 201 con la dirección creada", async () => {
      servicio.crearDireccion.mockResolvedValue(direccionCreada);

      const res = await http()
        .post("/cliente/direcciones")
        .send(direccion)
        .expect(201);

      expect(res.body).toEqual(direccionCreada);
      expect(servicio.crearDireccion).toHaveBeenCalledWith(
        SUB,
        expect.objectContaining(direccion)
      );
    });

    // CA-2: el cuerpo no puede elegir el dueño de la dirección.
    it("CA-2: POST /cliente/direcciones con clienteSub en el cuerpo responde 400", async () => {
      await http()
        .post("/cliente/direcciones")
        .send({ ...direccion, clienteSub: "auth0|otro" })
        .expect(400);
      expect(servicio.crearDireccion).not.toHaveBeenCalled();
    });

    // CA-2: una dirección inválida (C4) se rechaza en el borde.
    it("CA-2: POST /cliente/direcciones con alias vacío responde 400", async () => {
      await http()
        .post("/cliente/direcciones")
        .send({ ...direccion, alias: "" })
        .expect(400);
      expect(servicio.crearDireccion).not.toHaveBeenCalled();
    });

    // CA-2: editar una propia.
    it("CA-2: PUT /cliente/direcciones/7 edita la del dueño", async () => {
      servicio.actualizarDireccion.mockResolvedValue(direccionCreada);

      await http()
        .put("/cliente/direcciones/7")
        .send(direccion)
        .expect(200);

      expect(servicio.actualizarDireccion).toHaveBeenCalledWith(
        SUB,
        7,
        expect.objectContaining(direccion)
      );
    });

    // CA-2: un id no numérico lo corta el ParseIntPipe antes del servicio.
    it("CA-2: PUT y DELETE /cliente/direcciones/abc responden 400", async () => {
      await http()
        .put("/cliente/direcciones/abc")
        .send(direccion)
        .expect(400);
      await http().delete("/cliente/direcciones/abc").expect(400);
      expect(servicio.actualizarDireccion).not.toHaveBeenCalled();
      expect(servicio.eliminarDireccion).not.toHaveBeenCalled();
    });

    // CA-2: borrar una propia responde 204 (C6).
    it("CA-2: DELETE /cliente/direcciones/7 responde 204", async () => {
      servicio.eliminarDireccion.mockResolvedValue(undefined);

      await http().delete("/cliente/direcciones/7").expect(204);
      expect(servicio.eliminarDireccion).toHaveBeenCalledWith(SUB, 7);
    });

    // CA-2: una dirección ajena / inexistente: el 404 del servicio llega tal cual (D10).
    it("CA-2: PUT de una dirección ajena responde 404", async () => {
      servicio.actualizarDireccion.mockRejectedValueOnce(
        new NotFoundException("Dirección no encontrada")
      );

      await http()
        .put("/cliente/direcciones/7")
        .send(direccion)
        .expect(404);
    });

    // CA-2, D10
    it("CA-2: DELETE de una dirección ajena responde 404", async () => {
      servicio.eliminarDireccion.mockRejectedValueOnce(
        new NotFoundException("Dirección no encontrada")
      );

      await http().delete("/cliente/direcciones/7").expect(404);
    });
  });
});
