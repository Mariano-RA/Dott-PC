import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import { ClientesService } from "../clientes/clientes.service";
import { DireccionResponse } from "../clientes/dto/direccion.dto";
import { ProductosService } from "../productos/producto.service";
import { ProductoParaAgente } from "../productos/producto-para-agente";
import { CrearPedidoDto } from "./dto/crear-pedido.dto";
import { Pedido } from "./entities/pedido.entity";
import { PedidoItem } from "./entities/pedido-item.entity";
import { PedidoHistorial } from "./entities/pedido-historial.entity";
import { MAX_PEDIDOS_LISTADO, PedidosService } from "./pedidos.service";

const SUB_A = "auth0|cliente-a";
const SUB_B = "auth0|cliente-b";

/** Tablas en memoria. Las escrituras solo existen dentro de `transaction` (ver `crearDataSource`). */
class Base {
  pedidos: Pedido[] = [];
  items: PedidoItem[] = [];
  historial: PedidoHistorial[] = [];
  private ids = { pedidos: 1, items: 1, historial: 1 };

  siguienteId(tabla: keyof Base["ids"]): number {
    return this.ids[tabla]++;
  }

  instantanea() {
    return {
      pedidos: [...this.pedidos],
      items: [...this.items],
      historial: [...this.historial],
    };
  }

  restaurar(copia: ReturnType<Base["instantanea"]>) {
    Object.assign(this, copia);
  }

  /** Pedido con sus relaciones, como lo arma TypeORM con `relations`. */
  conRelaciones(pedido: Pedido): Pedido {
    return {
      ...pedido,
      items: this.items.filter((i) => i.pedidoId === pedido.id),
      historial: this.historial.filter((h) => h.pedidoId === pedido.id),
    };
  }
}

/** Repositorio de lectura de `Pedido` inyectado en el servicio. No tiene `save`: escribir fuera de la transacción rompe. */
function crearRepositorioLectura(base: Base) {
  const cumple = (pedido: Pedido, where: Partial<Pedido>) =>
    Object.entries(where).every(([k, v]) => pedido[k] === v);
  return {
    find: jest.fn(async (opciones: any) => {
      const filas = base.pedidos
        .filter((p) => cumple(p, opciones.where))
        .sort(
          (a, b) =>
            b.creadoEn.getTime() - a.creadoEn.getTime() || b.id - a.id
        );
      return filas.slice(0, opciones.take).map((p) => base.conRelaciones(p));
    }),
    findOne: jest.fn(async (opciones: any) => {
      const fila = base.pedidos.find((p) => cumple(p, opciones.where));
      return fila ? base.conRelaciones(fila) : null;
    }),
  };
}

/** Repositorios de escritura que entrega el EntityManager de la transacción. */
function crearRepositoriosEscritura(base: Base) {
  const repo = <T extends { id?: number }>(
    tabla: "pedidos" | "items" | "historial"
  ) => ({
    create: jest.fn((datos: Partial<T>) => ({ ...datos } as T)),
    save: jest.fn(async (entidad: T | T[]) => {
      const guardar = (e: T) => {
        const fila = { ...e, id: base.siguienteId(tabla) };
        (base[tabla] as any[]).push(fila);
        return { ...fila };
      };
      return Array.isArray(entidad) ? entidad.map(guardar) : guardar(entidad);
    }),
  });
  return {
    pedidos: repo<Pedido>("pedidos"),
    items: repo<PedidoItem>("items"),
    historial: repo<PedidoHistorial>("historial"),
  };
}

/** `transaction` que revierte las tablas si el trabajo falla, como un ROLLBACK. */
function crearDataSource(
  base: Base,
  repos: ReturnType<typeof crearRepositoriosEscritura>
) {
  const em = {
    getRepository: (entidad: unknown) => {
      if (entidad === Pedido) return repos.pedidos;
      if (entidad === PedidoItem) return repos.items;
      if (entidad === PedidoHistorial) return repos.historial;
      throw new Error("Entidad inesperada");
    },
  };
  return {
    transaction: jest.fn(async (trabajo: (em: unknown) => Promise<unknown>) => {
      const copia = base.instantanea();
      try {
        return await trabajo(em);
      } catch (error) {
        base.restaurar(copia);
        throw error;
      }
    }),
  };
}

function producto(
  id: number,
  precioCliente: number,
  cambios: Partial<ProductoParaAgente> = {}
): ProductoParaAgente {
  return {
    id,
    proveedor: "air",
    codigo: `C${id}`,
    producto: `Producto ${id}`,
    categoria: "procesadores",
    precioUsd: 100,
    precioCliente,
    ...cambios,
  };
}

function direccion(id: number, alias = "Casa"): DireccionResponse {
  return {
    id,
    alias,
    calle: "Av. Siempre Viva",
    numero: "742",
    pisoDepto: "3B",
    ciudad: "Rosario",
    provincia: "Santa Fe",
    codigoPostal: "2000",
    observaciones: null,
    esPrincipal: true,
  };
}

function retiro(items: CrearPedidoDto["items"]): CrearPedidoDto {
  return { items, modalidadEntrega: "RETIRO" };
}

describe("PedidosService", () => {
  let service: PedidosService;
  let base: Base;
  let lectura: ReturnType<typeof crearRepositorioLectura>;
  let escritura: ReturnType<typeof crearRepositoriosEscritura>;
  let dataSource: ReturnType<typeof crearDataSource>;
  let catalogo: ProductoParaAgente[];
  let direccionesPorSub: Record<string, DireccionResponse[]>;
  let productosService: { findParaAgentePorIds: jest.Mock };
  let clientesService: { obtenerDireccion: jest.Mock };

  beforeEach(async () => {
    base = new Base();
    lectura = crearRepositorioLectura(base);
    escritura = crearRepositoriosEscritura(base);
    dataSource = crearDataSource(base, escritura);

    // Mismo contrato que el real: solo devuelve los ids pedidos que están en el catálogo.
    catalogo = [producto(10, 1500), producto(20, 30000, { proveedor: "mega" })];
    productosService = {
      findParaAgentePorIds: jest.fn(async (ids: number[]) =>
        catalogo.filter((p) => ids.includes(p.id))
      ),
    };

    // Mismo contrato que ClientesService.obtenerDireccion: 404 si la dirección no es del dueño.
    direccionesPorSub = { [SUB_A]: [direccion(1)], [SUB_B]: [direccion(2)] };
    clientesService = {
      obtenerDireccion: jest.fn(async (sub: string, id: number) => {
        const encontrada = (direccionesPorSub[sub] ?? []).find(
          (d) => d.id === id
        );
        if (!encontrada) throw new NotFoundException("Dirección no encontrada");
        return encontrada;
      }),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        PedidosService,
        { provide: getRepositoryToken(Pedido), useValue: lectura },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: ProductosService, useValue: productosService },
        { provide: ClientesService, useValue: clientesService },
      ],
    }).compile();

    service = moduleRef.get(PedidosService);
  });

  const nadaEscrito = () => {
    expect(base.pedidos).toHaveLength(0);
    expect(base.items).toHaveLength(0);
    expect(base.historial).toHaveLength(0);
  };

  describe("crearPedido", () => {
    // CA-3
    it("CA-3: calcula precio unitario, subtotal y total con los precios del catálogo", async () => {
      const creado = await service.crearPedido(
        SUB_A,
        retiro([
          { productoId: 10, cantidad: 2 },
          { productoId: 20, cantidad: 1 },
        ])
      );

      expect(creado.items).toEqual([
        {
          productoId: 10,
          producto: "Producto 10",
          proveedor: "air",
          cantidad: 2,
          precioUnitario: 1500,
          subtotal: 3000,
        },
        {
          productoId: 20,
          producto: "Producto 20",
          proveedor: "mega",
          cantidad: 1,
          precioUnitario: 30000,
          subtotal: 30000,
        },
      ]);
      expect(creado.total).toBe(33000);
      expect(base.pedidos[0]).toMatchObject({ clienteSub: SUB_A, total: 33000 });
    });

    // CA-3
    it("CA-3: ignora cualquier precio o total que venga en el cuerpo", async () => {
      const cuerpoConPrecios = {
        items: [{ productoId: 10, cantidad: 3, precioUnitario: 1, subtotal: 3 }],
        modalidadEntrega: "RETIRO",
        total: 3,
        estado: "ENTREGADO",
      } as unknown as CrearPedidoDto;

      const creado = await service.crearPedido(SUB_A, cuerpoConPrecios);

      expect(creado.items[0]).toMatchObject({
        precioUnitario: 1500,
        subtotal: 4500,
      });
      expect(creado.total).toBe(4500);
      expect(creado.estado).toBe("PENDIENTE");
      expect(base.items[0]).toMatchObject({ precioUnitario: 1500, subtotal: 4500 });
    });

    // CA-3
    it("CA-3: guarda una copia de cada ítem con el productoId, ligada al pedido", async () => {
      await service.crearPedido(SUB_A, retiro([{ productoId: 20, cantidad: 4 }]));

      expect(base.items).toEqual([
        {
          id: 1,
          pedidoId: base.pedidos[0].id,
          productoId: 20,
          producto: "Producto 20",
          proveedor: "mega",
          cantidad: 4,
          precioUnitario: 30000,
          subtotal: 120000,
        },
      ]);
    });

    // CA-3
    it("CA-3: consulta los precios una sola vez con todos los ids", async () => {
      await service.crearPedido(
        SUB_A,
        retiro([
          { productoId: 10, cantidad: 1 },
          { productoId: 20, cantidad: 1 },
        ])
      );

      expect(productosService.findParaAgentePorIds).toHaveBeenCalledTimes(1);
      expect(productosService.findParaAgentePorIds).toHaveBeenCalledWith([10, 20]);
    });

    // CA-3
    it("CA-3: crea el pedido en PENDIENTE con una fila de historial del cliente y sin estado anterior", async () => {
      const creado = await service.crearPedido(
        SUB_A,
        retiro([{ productoId: 10, cantidad: 1 }])
      );

      expect(creado.estado).toBe("PENDIENTE");
      expect(base.historial).toEqual([
        expect.objectContaining({
          pedidoId: creado.id,
          estado: "PENDIENTE",
          estadoAnterior: null,
          usuarioSub: SUB_A,
          nota: null,
        }),
      ]);
      expect(base.historial[0].fecha).toEqual(base.pedidos[0].creadoEn);
    });

    // CA-3
    it("CA-3: la respuesta es el PedidoDetalle de C9, sin datos de auditoría ni dueño", async () => {
      const creado = await service.crearPedido(SUB_A, {
        ...retiro([{ productoId: 10, cantidad: 1 }]),
        observaciones: "Llamar antes",
      });

      expect(Object.keys(creado).sort()).toEqual(
        [
          "id",
          "creadoEn",
          "actualizadoEn",
          "estado",
          "modalidadEntrega",
          "direccionEnvio",
          "observaciones",
          "total",
          "items",
          "historial",
        ].sort()
      );
      expect(creado.observaciones).toBe("Llamar antes");
      expect(creado.creadoEn).toBe(base.pedidos[0].creadoEn.toISOString());
      expect(creado.historial).toEqual([
        { estado: "PENDIENTE", fecha: creado.creadoEn, nota: null },
      ]);
    });

    // CA-3
    it("CA-3: con ENVIO guarda una copia de la dirección propia, sin id ni esPrincipal", async () => {
      const creado = await service.crearPedido(SUB_A, {
        items: [{ productoId: 10, cantidad: 1 }],
        modalidadEntrega: "ENVIO",
        direccionId: 1,
      });

      const copia = {
        alias: "Casa",
        calle: "Av. Siempre Viva",
        numero: "742",
        pisoDepto: "3B",
        ciudad: "Rosario",
        provincia: "Santa Fe",
        codigoPostal: "2000",
        observaciones: null,
      };
      expect(clientesService.obtenerDireccion).toHaveBeenCalledWith(SUB_A, 1);
      expect(creado.direccionEnvio).toEqual(copia);
      expect(base.pedidos[0].direccionEnvio).toEqual(copia);
    });

    // CA-3
    it("CA-3: la copia de la dirección no cambia si después se edita la dirección", async () => {
      await service.crearPedido(SUB_A, {
        items: [{ productoId: 10, cantidad: 1 }],
        modalidadEntrega: "ENVIO",
        direccionId: 1,
      });

      direccionesPorSub[SUB_A][0].calle = "Otra calle";

      expect(base.pedidos[0].direccionEnvio.calle).toBe("Av. Siempre Viva");
    });

    // CA-3
    it("CA-3: con ENVIO y una dirección ajena responde 404 y no crea nada", async () => {
      await expect(
        service.crearPedido(SUB_A, {
          items: [{ productoId: 10, cantidad: 1 }],
          modalidadEntrega: "ENVIO",
          direccionId: 2,
        })
      ).rejects.toBeInstanceOf(NotFoundException);
      nadaEscrito();
    });

    // CA-3
    it("CA-3: con ENVIO sin direccionId responde 400 y no crea nada", async () => {
      await expect(
        service.crearPedido(SUB_A, {
          items: [{ productoId: 10, cantidad: 1 }],
          modalidadEntrega: "ENVIO",
        })
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(clientesService.obtenerDireccion).not.toHaveBeenCalled();
      nadaEscrito();
    });

    // CA-3
    it("CA-3: con RETIRO ignora direccionId y no guarda dirección", async () => {
      const creado = await service.crearPedido(SUB_A, {
        items: [{ productoId: 10, cantidad: 1 }],
        modalidadEntrega: "RETIRO",
        direccionId: 2,
      });

      expect(creado.direccionEnvio).toBeNull();
      expect(base.pedidos[0].direccionEnvio).toBeNull();
      expect(clientesService.obtenerDireccion).not.toHaveBeenCalled();
    });

    // CA-3
    it("CA-3: rechaza con 400 un producto inexistente y no crea nada", async () => {
      const error = await service
        .crearPedido(
          SUB_A,
          retiro([
            { productoId: 10, cantidad: 1 },
            { productoId: 99, cantidad: 1 },
          ])
        )
        .catch((e) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.message).toContain("99");
      nadaEscrito();
    });

    // CA-3
    it.each([
      ["precio cero", 0],
      ["precio negativo", -5],
      ["precio no entero", 10.5],
    ])(
      "CA-3: rechaza con 400 un producto con %s",
      async (_caso, precioCliente) => {
        catalogo = [producto(10, precioCliente)];

        await expect(
          service.crearPedido(SUB_A, retiro([{ productoId: 10, cantidad: 1 }]))
        ).rejects.toBeInstanceOf(BadRequestException);
        nadaEscrito();
      }
    );

    // CA-3
    it("CA-3: rechaza con 400 un pedido sin ítems", async () => {
      await expect(
        service.crearPedido(SUB_A, retiro([]))
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(productosService.findParaAgentePorIds).not.toHaveBeenCalled();
      nadaEscrito();
    });

    // CA-3
    it("CA-3: rechaza con 400 un productoId repetido", async () => {
      await expect(
        service.crearPedido(
          SUB_A,
          retiro([
            { productoId: 10, cantidad: 1 },
            { productoId: 10, cantidad: 2 },
          ])
        )
      ).rejects.toBeInstanceOf(BadRequestException);
      nadaEscrito();
    });

    // CA-3
    it("CA-3: todo o nada: si falla el historial no queda ni el pedido ni sus ítems", async () => {
      escritura.historial.save.mockRejectedValueOnce(new Error("fallo de base"));

      await expect(
        service.crearPedido(SUB_A, retiro([{ productoId: 10, cantidad: 1 }]))
      ).rejects.toThrow("fallo de base");
      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      nadaEscrito();
    });

    // CA-3
    it("CA-3: todo o nada: si fallan los ítems no queda el pedido", async () => {
      escritura.items.save.mockRejectedValueOnce(new Error("fallo de base"));

      await expect(
        service.crearPedido(SUB_A, retiro([{ productoId: 10, cantidad: 1 }]))
      ).rejects.toThrow("fallo de base");
      nadaEscrito();
    });
  });

  describe("listarPedidos", () => {
    function sembrarPedido(
      clienteSub: string,
      creadoEn: string,
      cantidadItems: number
    ): Pedido {
      const pedido = {
        id: base.siguienteId("pedidos"),
        clienteSub,
        estado: "PENDIENTE",
        modalidadEntrega: "RETIRO",
        direccionEnvio: null,
        observaciones: null,
        total: 1000 * cantidadItems,
        creadoEn: new Date(creadoEn),
        actualizadoEn: new Date(creadoEn),
      } as Pedido;
      base.pedidos.push(pedido);
      for (let i = 0; i < cantidadItems; i++) {
        base.items.push({
          id: base.siguienteId("items"),
          pedidoId: pedido.id,
          productoId: 10 + i,
          producto: "P",
          proveedor: "air",
          cantidad: 1,
          precioUnitario: 1000,
          subtotal: 1000,
        } as PedidoItem);
      }
      return pedido;
    }

    // CA-4
    it("CA-4: lista solo los pedidos del dueño, más nuevos primero", async () => {
      const viejo = sembrarPedido(SUB_A, "2026-12-01T10:00:00.000Z", 1);
      const nuevo = sembrarPedido(SUB_A, "2026-12-05T10:00:00.000Z", 3);
      sembrarPedido(SUB_B, "2026-12-06T10:00:00.000Z", 1);

      const lista = await service.listarPedidos(SUB_A);

      expect(lista).toEqual([
        {
          id: nuevo.id,
          creadoEn: "2026-12-05T10:00:00.000Z",
          estado: "PENDIENTE",
          modalidadEntrega: "RETIRO",
          total: 3000,
          cantidadItems: 3,
        },
        {
          id: viejo.id,
          creadoEn: "2026-12-01T10:00:00.000Z",
          estado: "PENDIENTE",
          modalidadEntrega: "RETIRO",
          total: 1000,
          cantidadItems: 1,
        },
      ]);
    });

    // CA-4
    it("CA-4: filtra por el sub en la consulta, ordena en la base y corta en 200", async () => {
      await service.listarPedidos(SUB_A);

      expect(lectura.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { clienteSub: SUB_A },
          order: { creadoEn: "DESC", id: "DESC" },
          take: MAX_PEDIDOS_LISTADO,
        })
      );
      expect(MAX_PEDIDOS_LISTADO).toBe(200);
    });

    // CA-4
    it("CA-4: sin pedidos devuelve una lista vacía", async () => {
      sembrarPedido(SUB_B, "2026-12-06T10:00:00.000Z", 1);

      await expect(service.listarPedidos(SUB_A)).resolves.toEqual([]);
    });
  });

  describe("obtenerPedido", () => {
    async function crearPedidoDe(sub: string) {
      return service.crearPedido(sub, {
        items: [
          { productoId: 10, cantidad: 2 },
          { productoId: 20, cantidad: 1 },
        ],
        modalidadEntrega: "ENVIO",
        direccionId: sub === SUB_A ? 1 : 2,
      });
    }

    // CA-4
    it("CA-4: devuelve el detalle propio con ítems e historial", async () => {
      const creado = await crearPedidoDe(SUB_A);

      const detalle = await service.obtenerPedido(SUB_A, creado.id);

      expect(detalle).toEqual(creado);
      expect(detalle.items).toHaveLength(2);
      expect(detalle.historial).toEqual([
        { estado: "PENDIENTE", fecha: detalle.creadoEn, nota: null },
      ]);
    });

    // CA-4
    it("CA-4: el historial del cliente no expone usuarioSub ni estadoAnterior", async () => {
      const creado = await crearPedidoDe(SUB_A);
      base.historial.push({
        id: base.siguienteId("historial"),
        pedidoId: creado.id,
        estado: "CONFIRMADO",
        estadoAnterior: "PENDIENTE",
        usuarioSub: "auth0|admin",
        nota: "Pago recibido",
        fecha: new Date("2030-01-01T00:00:00.000Z"),
      } as PedidoHistorial);

      const detalle = await service.obtenerPedido(SUB_A, creado.id);

      expect(detalle.historial[1]).toEqual({
        estado: "CONFIRMADO",
        fecha: "2030-01-01T00:00:00.000Z",
        nota: "Pago recibido",
      });
      for (const fila of detalle.historial) {
        expect(fila).not.toHaveProperty("usuarioSub");
        expect(fila).not.toHaveProperty("estadoAnterior");
      }
      expect(detalle).not.toHaveProperty("clienteSub");
    });

    // CA-4
    it("CA-4: pide ítems e historial ordenados del más viejo al más nuevo", async () => {
      const creado = await crearPedidoDe(SUB_A);

      await service.obtenerPedido(SUB_A, creado.id);

      expect(lectura.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: creado.id, clienteSub: SUB_A },
          order: {
            items: { id: "ASC" },
            historial: { fecha: "ASC", id: "ASC" },
          },
        })
      );
    });

    // CA-4
    it("CA-4: un pedido ajeno responde 404", async () => {
      const ajeno = await crearPedidoDe(SUB_B);

      await expect(
        service.obtenerPedido(SUB_A, ajeno.id)
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.obtenerPedido(SUB_B, ajeno.id)).resolves.toMatchObject({
        id: ajeno.id,
      });
    });

    // CA-4
    it("CA-4: un pedido inexistente responde 404", async () => {
      await expect(service.obtenerPedido(SUB_A, 12345)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });
  });
});
