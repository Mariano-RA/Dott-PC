import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import { ClientesService } from "../clientes/clientes.service";
import { PerfilResponse } from "../clientes/dto/perfil.dto";
import { ProductosService } from "../productos/producto.service";
import { Pedido } from "./entities/pedido.entity";
import { EstadoPedido, ModalidadEntrega } from "./entities/pedido.constants";
import { PedidoItem } from "./entities/pedido-item.entity";
import { PedidoHistorial } from "./entities/pedido-historial.entity";
import { PedidosService } from "./pedidos.service";

const SUB_CLIENTE_A = "auth0|cliente-a";
const SUB_CLIENTE_B = "auth0|cliente-b";
const SUB_ADMIN = "auth0|admin";
const SUB_OTRO_ADMIN = "auth0|otro-admin";

/**
 * Tablas en memoria. Las escrituras solo ocurren dentro de `transaction`, que deshace las suyas
 * si el trabajo falla. `bloqueos` imita el `SELECT ... FOR UPDATE` de MySQL: una segunda lectura con
 * lock sobre la misma fila espera a que termine la transacción que la tomó.
 */
class Base {
  pedidos: Pedido[] = [];
  items: PedidoItem[] = [];
  historial: PedidoHistorial[] = [];
  private siguienteHistorialId = 1;
  private bloqueos = new Map<number, Promise<void>>();

  agregarPedido(
    id: number,
    estado: EstadoPedido,
    modalidadEntrega: ModalidadEntrega,
    clienteSub = SUB_CLIENTE_A,
    creadoEn = new Date(Date.UTC(2026, 0, id))
  ): Pedido {
    const pedido = {
      id,
      clienteSub,
      estado,
      modalidadEntrega,
      direccionEnvio: null,
      observaciones: null,
      total: 1000,
      creadoEn,
      actualizadoEn: creadoEn,
    } as Pedido;
    this.pedidos.push(pedido);
    this.items.push({
      id: id * 10,
      pedidoId: id,
      productoId: 7,
      producto: "Producto 7",
      proveedor: "air",
      cantidad: 1,
      precioUnitario: 1000,
      subtotal: 1000,
    } as PedidoItem);
    this.insertarHistorial({
      pedidoId: id,
      estado: "PENDIENTE",
      estadoAnterior: null,
      usuarioSub: clienteSub,
      nota: null,
      fecha: creadoEn,
    });
    return pedido;
  }

  insertarHistorial(fila: Omit<PedidoHistorial, "id" | "pedido">) {
    this.historial.push({
      ...fila,
      id: this.siguienteHistorialId++,
    } as PedidoHistorial);
  }

  conRelaciones(pedido: Pedido): Pedido {
    return {
      ...pedido,
      items: this.items.filter((i) => i.pedidoId === pedido.id),
      historial: this.historial.filter((h) => h.pedidoId === pedido.id),
    };
  }

  /** Espera el lock de la fila y lo toma; devuelve con qué liberarlo. */
  async tomarBloqueo(id: number): Promise<() => void> {
    while (this.bloqueos.has(id)) {
      await this.bloqueos.get(id);
    }
    let liberar: () => void;
    this.bloqueos.set(
      id,
      new Promise<void>((resolve) => {
        liberar = () => {
          this.bloqueos.delete(id);
          resolve();
        };
      })
    );
    return liberar;
  }
}

function cumple(fila: object, where: object = {}) {
  return Object.entries(where).every(([k, v]) => fila[k] === v);
}

/** Repositorio de `Pedido` inyectado en el servicio: solo lectura. */
function crearRepositorioLectura(base: Base) {
  return {
    findAndCount: jest.fn(async (opciones: any) => {
      const filas = base.pedidos
        .filter((p) => cumple(p, opciones.where))
        .sort(
          (a, b) => b.creadoEn.getTime() - a.creadoEn.getTime() || b.id - a.id
        );
      const pagina = filas
        .slice(opciones.skip, opciones.skip + opciones.take)
        .map((p) => base.conRelaciones(p));
      return [pagina, filas.length];
    }),
    findOne: jest.fn(async (opciones: any) => {
      const fila = base.pedidos.find((p) => cumple(p, opciones.where));
      return fila ? base.conRelaciones(fila) : null;
    }),
  };
}

/**
 * `DataSource` con un EntityManager por transacción. El repo de historial solo tiene `insert`:
 * si el servicio intentara editar o borrar filas (`update`, `delete`, `save`), el test rompe.
 */
function crearDataSource(base: Base) {
  return {
    transaction: jest.fn(async (trabajo: (em: unknown) => Promise<unknown>) => {
      // Como un ROLLBACK real: se deshace solo lo que escribió esta transacción.
      const deshacer: Array<() => void> = [];
      const liberaciones: Array<() => void> = [];
      const em = {
        getRepository: (entidad: unknown) => {
          if (entidad === Pedido) {
            return {
              findOne: jest.fn(async (opciones: any) => {
                if (opciones.lock?.mode === "pessimistic_write") {
                  liberaciones.push(await base.tomarBloqueo(opciones.where.id));
                }
                const fila = base.pedidos.find((p) =>
                  cumple(p, opciones.where)
                );
                return fila ? { ...fila } : null;
              }),
              update: jest.fn(async (where: any, cambios: Partial<Pedido>) => {
                for (const pedido of base.pedidos.filter((p) =>
                  cumple(p, where)
                )) {
                  const anterior = { ...pedido };
                  deshacer.push(() => Object.assign(pedido, anterior));
                  Object.assign(pedido, cambios);
                }
              }),
            };
          }
          if (entidad === PedidoHistorial) {
            return {
              insert: jest.fn(async (fila: any) => {
                base.insertarHistorial(fila);
                const insertada = base.historial[base.historial.length - 1];
                deshacer.push(() => {
                  base.historial = base.historial.filter(
                    (h) => h !== insertada
                  );
                });
              }),
            };
          }
          throw new Error("Entidad inesperada en la transacción");
        },
      };
      try {
        return await trabajo(em);
      } catch (error) {
        deshacer.reverse().forEach((paso) => paso());
        throw error;
      } finally {
        liberaciones.forEach((liberar) => liberar());
      }
    }),
  };
}

function perfil(
  nombre: string,
  apellido: string,
  telefono = "341555"
): PerfilResponse {
  return { nombre, apellido, telefono, canalNotificacion: "EMAIL" };
}

describe("PedidosService (administración)", () => {
  let service: PedidosService;
  let base: Base;
  let lectura: ReturnType<typeof crearRepositorioLectura>;
  let dataSource: ReturnType<typeof crearDataSource>;
  let perfiles: Record<string, PerfilResponse>;
  let clientesService: {
    obtenerPerfil: jest.Mock;
    obtenerPerfiles: jest.Mock;
  };

  beforeEach(async () => {
    base = new Base();
    lectura = crearRepositorioLectura(base);
    dataSource = crearDataSource(base);

    perfiles = { [SUB_CLIENTE_A]: perfil("Ana", "García") };
    // Mismo contrato que ClientesService: sin perfil, campos vacíos (C1) o ausente del mapa.
    clientesService = {
      obtenerPerfil: jest.fn(
        async (sub: string) => perfiles[sub] ?? perfil("", "", "")
      ),
      obtenerPerfiles: jest.fn(
        async (subs: string[]) =>
          new Map(subs.filter((s) => perfiles[s]).map((s) => [s, perfiles[s]]))
      ),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        PedidosService,
        { provide: getRepositoryToken(Pedido), useValue: lectura },
        { provide: getDataSourceToken(), useValue: dataSource },
        { provide: ProductosService, useValue: {} },
        { provide: ClientesService, useValue: clientesService },
      ],
    }).compile();
    service = moduleRef.get(PedidosService);
  });

  describe("listarPedidosAdmin (C10)", () => {
    // CA-5: ve los pedidos de todos los clientes, más nuevos primero, con nombre y apellido.
    it("CA-5: lista pedidos de todos los clientes con el nombre de cada uno", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO", SUB_CLIENTE_A);
      base.agregarPedido(2, "CONFIRMADO", "ENVIO", SUB_CLIENTE_B);

      const resultado = await service.listarPedidosAdmin({});

      expect(resultado).toEqual({
        items: [
          {
            id: 2,
            creadoEn: "2026-01-02T00:00:00.000Z",
            estado: "CONFIRMADO",
            modalidadEntrega: "ENVIO",
            total: 1000,
            cantidadItems: 1,
            clienteNombre: "",
            clienteApellido: "",
          },
          {
            id: 1,
            creadoEn: "2026-01-01T00:00:00.000Z",
            estado: "PENDIENTE",
            modalidadEntrega: "RETIRO",
            total: 1000,
            cantidadItems: 1,
            clienteNombre: "Ana",
            clienteApellido: "García",
          },
        ],
        total: 2,
        page: 1,
        limit: 20,
      });
    });

    // CA-5: el listado filtra por estado.
    it("CA-5: filtra por estado", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");
      base.agregarPedido(2, "CONFIRMADO", "ENVIO");
      base.agregarPedido(3, "PENDIENTE", "ENVIO");

      const resultado = await service.listarPedidosAdmin({
        estado: "PENDIENTE",
      });

      expect(resultado.items.map((p) => p.id)).toEqual([3, 1]);
      expect(resultado.total).toBe(2);
    });

    // CA-5: el listado pagina en la base (skip/take) y devuelve el total sin paginar.
    it("CA-5: pagina con page y limit", async () => {
      for (let id = 1; id <= 5; id++) {
        base.agregarPedido(id, "PENDIENTE", "RETIRO");
      }

      const resultado = await service.listarPedidosAdmin({ page: 2, limit: 2 });

      expect(resultado.items.map((p) => p.id)).toEqual([3, 2]);
      expect(resultado).toMatchObject({ total: 5, page: 2, limit: 2 });
      expect(lectura.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 2, take: 2 })
      );
    });

    // CA-5: una página más allá del final viene vacía, no es un error.
    it("CA-5: una página sin resultados devuelve items vacío", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const resultado = await service.listarPedidosAdmin({ page: 3 });

      expect(resultado).toEqual({ items: [], total: 1, page: 3, limit: 20 });
    });

    // CA-5: los nombres de toda la página se piden en una sola consulta (sin N+1).
    it("CA-5: busca los perfiles de la página de una sola vez", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO", SUB_CLIENTE_A);
      base.agregarPedido(2, "PENDIENTE", "RETIRO", SUB_CLIENTE_B);
      base.agregarPedido(3, "PENDIENTE", "RETIRO", SUB_CLIENTE_A);

      await service.listarPedidosAdmin({});

      expect(clientesService.obtenerPerfiles).toHaveBeenCalledTimes(1);
      expect(clientesService.obtenerPerfil).not.toHaveBeenCalled();
    });
  });

  describe("obtenerPedidoAdmin (C11)", () => {
    // CA-5, CA-6: el admin ve cualquier pedido, con cliente y auditoría del historial (D14).
    it("CA-5 CA-6: devuelve el pedido con cliente y estadoAnterior/usuarioSub", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO", SUB_CLIENTE_A);

      const detalle = await service.obtenerPedidoAdmin(1);

      expect(detalle.cliente).toEqual({
        nombre: "Ana",
        apellido: "García",
        telefono: "341555",
        sub: SUB_CLIENTE_A,
      });
      expect(detalle.historial).toEqual([
        {
          estado: "PENDIENTE",
          fecha: "2026-01-01T00:00:00.000Z",
          nota: null,
          estadoAnterior: null,
          usuarioSub: SUB_CLIENTE_A,
        },
      ]);
      expect(detalle.items).toHaveLength(1);
      expect(detalle).not.toHaveProperty("clienteSub");
    });

    // CA-5: cliente sin perfil guardado → campos vacíos, no error.
    it("CA-5: un cliente sin perfil aparece con campos vacíos", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO", SUB_CLIENTE_B);

      const detalle = await service.obtenerPedidoAdmin(1);

      expect(detalle.cliente).toEqual({
        nombre: "",
        apellido: "",
        telefono: "",
        sub: SUB_CLIENTE_B,
      });
    });

    // CA-5
    it("CA-5: un pedido inexistente responde 404", async () => {
      await expect(service.obtenerPedidoAdmin(99)).rejects.toBeInstanceOf(
        NotFoundException
      );
    });
  });

  describe("cambiarEstado (C12)", () => {
    // CA-6: un cambio válido actualiza el estado e inserta una fila de historial (D14).
    it("CA-6: cambia el estado y agrega una fila con estado anterior, autor y nota", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const detalle = await service.cambiarEstado(
        1,
        { estado: "CONFIRMADO", nota: "Pago verificado" },
        SUB_ADMIN
      );

      expect(detalle.estado).toBe("CONFIRMADO");
      expect(base.pedidos[0].estado).toBe("CONFIRMADO");
      expect(detalle.historial).toHaveLength(2);
      expect(detalle.historial[1]).toMatchObject({
        estado: "CONFIRMADO",
        estadoAnterior: "PENDIENTE",
        usuarioSub: SUB_ADMIN,
        nota: "Pago verificado",
      });
    });

    // CA-6: actualizadoEn y la fecha de la fila nueva son el momento del cambio.
    it("CA-6: actualiza actualizadoEn con la misma fecha de la fila nueva", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const detalle = await service.cambiarEstado(
        1,
        { estado: "CANCELADO" },
        SUB_ADMIN
      );

      expect(detalle.actualizadoEn).not.toBe(detalle.creadoEn);
      expect(detalle.historial[1].fecha).toBe(detalle.actualizadoEn);
    });

    // CA-6: sin nota (o con nota vacía) la fila guarda null.
    it("CA-6: una nota vacía se guarda como null", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const detalle = await service.cambiarEstado(
        1,
        { estado: "CONFIRMADO", nota: "" },
        SUB_ADMIN
      );

      expect(detalle.historial[1].nota).toBeNull();
    });

    // CA-6: el recorrido completo de envío deja una fila por paso, encadenadas.
    it("CA-6: recorrido de envío hasta ENTREGADO, una fila por cambio", async () => {
      base.agregarPedido(1, "PENDIENTE", "ENVIO");

      for (const estado of [
        "CONFIRMADO",
        "EN_PREPARACION",
        "ENVIADO",
        "ENTREGADO",
      ] as EstadoPedido[]) {
        await service.cambiarEstado(1, { estado }, SUB_ADMIN);
      }
      const detalle = await service.obtenerPedidoAdmin(1);

      expect(
        detalle.historial.map((h) => [h.estadoAnterior, h.estado])
      ).toEqual([
        [null, "PENDIENTE"],
        ["PENDIENTE", "CONFIRMADO"],
        ["CONFIRMADO", "EN_PREPARACION"],
        ["EN_PREPARACION", "ENVIADO"],
        ["ENVIADO", "ENTREGADO"],
      ]);
    });

    // CA-6: el recorrido de retiro pasa por LISTO_PARA_RETIRAR.
    it("CA-6: recorrido de retiro hasta ENTREGADO", async () => {
      base.agregarPedido(1, "CONFIRMADO", "RETIRO");

      await service.cambiarEstado(1, { estado: "EN_PREPARACION" }, SUB_ADMIN);
      await service.cambiarEstado(
        1,
        { estado: "LISTO_PARA_RETIRAR" },
        SUB_ADMIN
      );
      const detalle = await service.cambiarEstado(
        1,
        { estado: "ENTREGADO" },
        SUB_ADMIN
      );

      expect(detalle.estado).toBe("ENTREGADO");
    });

    // CA-6: transición inválida → 400 con el mensaje de C12 y nada escrito.
    it("CA-6: una transición inválida responde 400 y no escribe nada", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");
      const historialAntes = [...base.historial];

      const error = await service
        .cambiarEstado(1, { estado: "ENTREGADO" }, SUB_ADMIN)
        .catch((e) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(error.message).toBe("No se puede pasar de PENDIENTE a ENTREGADO");
      expect(base.pedidos[0].estado).toBe("PENDIENTE");
      expect(base.historial).toEqual(historialAntes);
    });

    // CA-6: ENVIADO solo para pedidos de envío.
    it("CA-6: ENVIADO en un pedido de retiro responde 400", async () => {
      base.agregarPedido(1, "EN_PREPARACION", "RETIRO");

      await expect(
        service.cambiarEstado(1, { estado: "ENVIADO" }, SUB_ADMIN)
      ).rejects.toThrow("ENVIADO solo corresponde a pedidos con envío");
      expect(base.pedidos[0].estado).toBe("EN_PREPARACION");
    });

    // CA-6: LISTO_PARA_RETIRAR solo para pedidos de retiro.
    it("CA-6: LISTO_PARA_RETIRAR en un pedido de envío responde 400", async () => {
      base.agregarPedido(1, "EN_PREPARACION", "ENVIO");

      await expect(
        service.cambiarEstado(1, { estado: "LISTO_PARA_RETIRAR" }, SUB_ADMIN)
      ).rejects.toThrow(
        "LISTO_PARA_RETIRAR solo corresponde a pedidos con retiro"
      );
      expect(base.pedidos[0].estado).toBe("EN_PREPARACION");
    });

    // CA-6: ENTREGADO y CANCELADO son finales.
    it.each(["ENTREGADO", "CANCELADO"] as EstadoPedido[])(
      "CA-6: desde %s no se puede pasar a ningún estado",
      async (final) => {
        base.agregarPedido(1, final, "ENVIO");

        for (const estado of [
          "PENDIENTE",
          "CONFIRMADO",
          "EN_PREPARACION",
          "ENVIADO",
          "LISTO_PARA_RETIRAR",
          "ENTREGADO",
          "CANCELADO",
        ] as EstadoPedido[]) {
          await expect(
            service.cambiarEstado(1, { estado }, SUB_ADMIN)
          ).rejects.toBeInstanceOf(BadRequestException);
        }
        expect(base.pedidos[0].estado).toBe(final);
        expect(base.historial).toHaveLength(1);
      }
    );

    // CA-6
    it("CA-6: un pedido inexistente responde 404", async () => {
      await expect(
        service.cambiarEstado(99, { estado: "CONFIRMADO" }, SUB_ADMIN)
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    // CA-6: el historial solo se inserta; las filas anteriores quedan intactas.
    it("CA-6: no modifica las filas de historial existentes", async () => {
      base.agregarPedido(1, "PENDIENTE", "ENVIO");
      const filaInicial = { ...base.historial[0] };

      await service.cambiarEstado(1, { estado: "CONFIRMADO" }, SUB_ADMIN);

      expect(base.historial[0]).toEqual(filaInicial);
    });

    // CA-6: dos admins cambian el mismo pedido a la vez; el segundo valida contra el estado que
    // dejó el primero. Sin el lock ambos leerían PENDIENTE y quedarían dos filas.
    it("CA-6: dos cambios simultáneos sobre el mismo pedido no se pisan", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const resultados = await Promise.allSettled([
        service.cambiarEstado(1, { estado: "CONFIRMADO" }, SUB_ADMIN),
        service.cambiarEstado(1, { estado: "CONFIRMADO" }, SUB_OTRO_ADMIN),
      ]);

      const rechazados = resultados.filter((r) => r.status === "rejected");
      expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(
        1
      );
      expect(rechazados).toHaveLength(1);
      expect((rechazados[0] as PromiseRejectedResult).reason.message).toBe(
        "No se puede pasar de CONFIRMADO a CONFIRMADO"
      );
      expect(base.historial.map((h) => h.estado)).toEqual([
        "PENDIENTE",
        "CONFIRMADO",
      ]);
    });

    // CA-6: si el primero cancela, el segundo (que quería confirmar) choca con un estado final.
    it("CA-6: un cambio que llega después de una cancelación se rechaza", async () => {
      base.agregarPedido(1, "PENDIENTE", "RETIRO");

      const [cancelar, confirmar] = await Promise.allSettled([
        service.cambiarEstado(1, { estado: "CANCELADO" }, SUB_ADMIN),
        service.cambiarEstado(1, { estado: "CONFIRMADO" }, SUB_OTRO_ADMIN),
      ]);

      expect(cancelar.status).toBe("fulfilled");
      expect(confirmar.status).toBe("rejected");
      expect(base.pedidos[0].estado).toBe("CANCELADO");
    });
  });
});
