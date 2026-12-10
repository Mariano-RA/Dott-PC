import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { getDataSourceToken, getRepositoryToken } from "@nestjs/typeorm";
import { FindOperator } from "typeorm";
import {
  ClientesService,
  MAX_DIRECCIONES_POR_CLIENTE,
} from "./clientes.service";
import { Cliente } from "./entities/cliente.entity";
import { Direccion } from "./entities/direccion.entity";
import { GuardarDireccionDto } from "./dto/direccion.dto";
import { GuardarPerfilDto } from "./dto/perfil.dto";

/**
 * Repositorio en memoria con el subconjunto de la API de TypeORM que usa el servicio.
 * Devuelve copias, como una base real: modificar un resultado no cambia lo guardado.
 */
class RepositorioEnMemoria<T extends Record<string, any>> {
  filas: T[] = [];
  private siguienteId = 1;

  constructor(
    private readonly clave: keyof T,
    private readonly autoId: boolean
  ) {}

  create = jest.fn((datos: Partial<T>) => ({ ...datos } as T));

  find = jest.fn(async (opciones: { where?: Partial<T>; order?: any } = {}) =>
    this.ordenar(this.filtrar(opciones.where), opciones.order).map(copiar)
  );

  findOne = jest.fn(
    async (opciones: { where: Partial<T>; order?: any; lock?: any }) => {
      const [fila] = this.ordenar(this.filtrar(opciones.where), opciones.order);
      return fila ? copiar(fila) : null;
    }
  );

  count = jest.fn(
    async (opciones: { where?: Partial<T> } = {}) =>
      this.filtrar(opciones.where).length
  );

  update = jest.fn(async (where: Partial<T>, cambios: Partial<T>) => {
    this.filtrar(where).forEach((fila) => Object.assign(fila, cambios));
  });

  save = jest.fn(async (entidad: T) => {
    if (this.autoId && entidad[this.clave] === undefined) {
      (entidad as any)[this.clave] = this.siguienteId++;
    }
    const existente = this.filas.find(
      (f) => f[this.clave] === entidad[this.clave]
    );
    if (existente) {
      Object.assign(existente, entidad);
    } else {
      this.filas.push(copiar(entidad));
    }
    return copiar(entidad);
  });

  remove = jest.fn(async (entidad: T) => {
    this.filas = this.filas.filter(
      (f) => f[this.clave] !== entidad[this.clave]
    );
    return entidad;
  });

  /** INSERT ... IGNORE: si la clave ya existe no hace nada. */
  createQueryBuilder = jest.fn(() => {
    let valores: T;
    const qb = {
      insert: () => qb,
      values: (v: T) => {
        valores = v;
        return qb;
      },
      orIgnore: () => qb,
      execute: async () => {
        if (!this.filas.some((f) => f[this.clave] === valores[this.clave])) {
          this.filas.push(copiar(valores));
        }
      },
    };
    return qb;
  });

  /** Igualdad, o pertenencia si el valor es un `In(...)` de TypeORM. */
  private filtrar(where: Partial<T> = {}): T[] {
    return this.filas.filter((fila) =>
      Object.entries(where).every(([k, v]) =>
        v instanceof FindOperator && v.type === "in"
          ? (v.value as unknown[]).includes(fila[k])
          : fila[k] === v
      )
    );
  }

  private ordenar(filas: T[], order?: Record<string, "ASC" | "DESC">): T[] {
    if (!order) return [...filas];
    const criterios = Object.entries(order);
    return [...filas].sort((a, b) => {
      for (const [campo, sentido] of criterios) {
        const va = Number(a[campo]);
        const vb = Number(b[campo]);
        if (va !== vb) return sentido === "ASC" ? va - vb : vb - va;
      }
      return 0;
    });
  }
}

function copiar<T>(valor: T): T {
  return { ...valor };
}

const SUB_A = "auth0|cliente-a";
const SUB_B = "auth0|cliente-b";

const perfilValido: GuardarPerfilDto = {
  nombre: "Ana",
  apellido: "García",
  telefono: "1155554444",
  canalNotificacion: "WHATSAPP",
};

function direccionDto(
  cambios: Partial<GuardarDireccionDto> = {}
): GuardarDireccionDto {
  return {
    alias: "Casa",
    calle: "Av. Siempre Viva",
    numero: "742",
    ciudad: "Rosario",
    provincia: "Santa Fe",
    codigoPostal: "2000",
    ...cambios,
  };
}

describe("ClientesService", () => {
  let service: ClientesService;
  let clientes: RepositorioEnMemoria<Cliente>;
  let direcciones: RepositorioEnMemoria<Direccion>;
  let dataSource: { transaction: jest.Mock };

  beforeEach(async () => {
    clientes = new RepositorioEnMemoria<Cliente>("sub", false);
    direcciones = new RepositorioEnMemoria<Direccion>("id", true);
    const em = {
      getRepository: (entidad: unknown) =>
        entidad === Cliente ? clientes : direcciones,
    };
    dataSource = { transaction: jest.fn((trabajo) => trabajo(em)) };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ClientesService,
        { provide: getRepositoryToken(Cliente), useValue: clientes },
        { provide: getRepositoryToken(Direccion), useValue: direcciones },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();

    service = moduleRef.get(ClientesService);
  });

  const principales = (sub: string) =>
    direcciones.filas.filter((d) => d.clienteSub === sub && d.esPrincipal);

  describe("perfil", () => {
    // CA-1
    it("CA-1: sin perfil guardado devuelve campos vacíos y canal EMAIL, no error", async () => {
      await expect(service.obtenerPerfil(SUB_A)).resolves.toEqual({
        nombre: "",
        apellido: "",
        telefono: "",
        canalNotificacion: "EMAIL",
      });
    });

    // CA-1
    it("CA-1: guarda el perfil del dueño y lo devuelve al leerlo", async () => {
      const guardado = await service.guardarPerfil(SUB_A, perfilValido);

      expect(guardado).toEqual(perfilValido);
      await expect(service.obtenerPerfil(SUB_A)).resolves.toEqual(perfilValido);
      expect(clientes.filas).toHaveLength(1);
      expect(clientes.filas[0].sub).toBe(SUB_A);
    });

    // CA-1
    it("CA-1: guardar de nuevo reemplaza los datos y conserva la fecha de creación", async () => {
      await service.guardarPerfil(SUB_A, perfilValido);
      const creadoEn = clientes.filas[0].creadoEn;

      await service.guardarPerfil(SUB_A, {
        ...perfilValido,
        nombre: "Ana María",
        canalNotificacion: "AMBOS",
      });

      expect(clientes.filas).toHaveLength(1);
      expect(clientes.filas[0]).toMatchObject({
        nombre: "Ana María",
        canalNotificacion: "AMBOS",
        creadoEn,
      });
    });

    // CA-1
    it("CA-1: un cliente no ve ni pisa el perfil de otro", async () => {
      await service.guardarPerfil(SUB_A, perfilValido);

      await expect(service.obtenerPerfil(SUB_B)).resolves.toEqual({
        nombre: "",
        apellido: "",
        telefono: "",
        canalNotificacion: "EMAIL",
      });
      await service.guardarPerfil(SUB_B, { ...perfilValido, nombre: "Beto" });

      await expect(service.obtenerPerfil(SUB_A)).resolves.toMatchObject({
        nombre: "Ana",
      });
      expect(clientes.findOne).toHaveBeenCalledWith({ where: { sub: SUB_B } });
    });
  });

  describe("obtenerPerfiles (listado de administración)", () => {
    // CA-5: el listado de admin muestra nombre y apellido de cada cliente, en una consulta.
    it("CA-5: devuelve los perfiles pedidos en una sola consulta, sin repetir subs", async () => {
      await service.guardarPerfil(SUB_A, perfilValido);
      await service.guardarPerfil(SUB_B, { ...perfilValido, nombre: "Beto" });
      await service.guardarPerfil("auth0|otro", {
        ...perfilValido,
        nombre: "Otro",
      });
      clientes.find.mockClear();

      const perfiles = await service.obtenerPerfiles([SUB_A, SUB_B, SUB_A]);

      expect(clientes.find).toHaveBeenCalledTimes(1);
      expect([...perfiles.keys()].sort()).toEqual([SUB_A, SUB_B]);
      expect(perfiles.get(SUB_A)).toEqual(perfilValido);
      expect(perfiles.get(SUB_B)?.nombre).toBe("Beto");
    });

    // CA-5: un cliente sin perfil guardado no aparece; quien llama decide el vacío.
    it("CA-5: omite los subs sin perfil guardado", async () => {
      await service.guardarPerfil(SUB_A, perfilValido);

      const perfiles = await service.obtenerPerfiles([SUB_A, SUB_B]);

      expect(perfiles.has(SUB_B)).toBe(false);
      expect(perfiles.size).toBe(1);
    });

    // CA-5: sin subs no consulta la base.
    it("CA-5: con la lista vacía no consulta", async () => {
      const perfiles = await service.obtenerPerfiles([]);

      expect(perfiles.size).toBe(0);
      expect(clientes.find).not.toHaveBeenCalled();
    });
  });

  describe("direcciones", () => {
    // CA-2
    it("CA-2: la primera dirección queda principal aunque no se pida", async () => {
      const creada = await service.crearDireccion(
        SUB_A,
        direccionDto({ esPrincipal: false })
      );

      expect(creada.esPrincipal).toBe(true);
      expect(creada).toEqual({
        id: creada.id,
        alias: "Casa",
        calle: "Av. Siempre Viva",
        numero: "742",
        pisoDepto: null,
        ciudad: "Rosario",
        provincia: "Santa Fe",
        codigoPostal: "2000",
        observaciones: null,
        esPrincipal: true,
      });
    });

    // CA-2
    it("CA-2: crea la fila del cliente antes de la primera dirección (FK)", async () => {
      await service.crearDireccion(SUB_A, direccionDto());

      expect(clientes.filas).toEqual([
        expect.objectContaining({ sub: SUB_A, canalNotificacion: "EMAIL" }),
      ]);
      expect(clientes.findOne).toHaveBeenCalledWith({
        where: { sub: SUB_A },
        lock: { mode: "pessimistic_write" },
      });
    });

    // CA-2
    it("CA-2: una dirección nueva no principal no cambia la principal", async () => {
      const primera = await service.crearDireccion(SUB_A, direccionDto());
      const segunda = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "Trabajo" })
      );

      expect(segunda.esPrincipal).toBe(false);
      expect(principales(SUB_A).map((d) => d.id)).toEqual([primera.id]);
    });

    // CA-2
    it("CA-2: crear una dirección marcada como principal reemplaza a la anterior", async () => {
      await service.crearDireccion(SUB_A, direccionDto());
      const nueva = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "Trabajo", esPrincipal: true })
      );

      expect(principales(SUB_A).map((d) => d.id)).toEqual([nueva.id]);
    });

    // CA-2
    it("CA-2: rechaza con 400 la dirección número 11", async () => {
      for (let i = 0; i < MAX_DIRECCIONES_POR_CLIENTE; i++) {
        await service.crearDireccion(SUB_A, direccionDto({ alias: `D${i}` }));
      }

      await expect(
        service.crearDireccion(SUB_A, direccionDto())
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(direcciones.filas).toHaveLength(MAX_DIRECCIONES_POR_CLIENTE);
    });

    // CA-2
    it("CA-2: el tope de 10 es por cliente", async () => {
      for (let i = 0; i < MAX_DIRECCIONES_POR_CLIENTE; i++) {
        await service.crearDireccion(SUB_A, direccionDto({ alias: `D${i}` }));
      }

      await expect(
        service.crearDireccion(SUB_B, direccionDto())
      ).resolves.toMatchObject({ esPrincipal: true });
    });

    // CA-2
    it("CA-2: el dueño sale del token aunque el cuerpo traiga clienteSub o id", async () => {
      const cuerpoMalicioso = {
        ...direccionDto(),
        clienteSub: SUB_B,
        id: 999,
      } as unknown as GuardarDireccionDto;

      const creada = await service.crearDireccion(SUB_A, cuerpoMalicioso);

      expect(creada.id).not.toBe(999);
      expect(direcciones.filas[0].clienteSub).toBe(SUB_A);
    });

    // CA-2
    it("CA-2: lista solo las direcciones del dueño, la principal primero", async () => {
      const casa = await service.crearDireccion(SUB_A, direccionDto());
      const trabajo = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "Trabajo", esPrincipal: true })
      );
      await service.crearDireccion(SUB_B, direccionDto({ alias: "Ajena" }));

      const lista = await service.listarDirecciones(SUB_A);

      expect(lista.map((d) => d.id)).toEqual([trabajo.id, casa.id]);
      expect(lista.every((d) => d.alias !== "Ajena")).toBe(true);
      expect(lista[0]).not.toHaveProperty("clienteSub");
    });

    // CA-2
    it("CA-2: sin direcciones lista vacío", async () => {
      await expect(service.listarDirecciones(SUB_A)).resolves.toEqual([]);
    });

    // CA-2
    it("CA-2: edita una dirección propia y reemplaza los opcionales", async () => {
      const creada = await service.crearDireccion(
        SUB_A,
        direccionDto({ pisoDepto: "3B", observaciones: "Timbre roto" })
      );

      const editada = await service.actualizarDireccion(
        SUB_A,
        creada.id,
        direccionDto({ calle: "San Martín" })
      );

      expect(editada).toMatchObject({
        id: creada.id,
        calle: "San Martín",
        pisoDepto: null,
        observaciones: null,
        esPrincipal: true,
      });
    });

    // CA-2
    it("CA-2: marcar otra como principal al editar reemplaza a la anterior", async () => {
      await service.crearDireccion(SUB_A, direccionDto());
      const segunda = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "Trabajo" })
      );

      await service.actualizarDireccion(
        SUB_A,
        segunda.id,
        direccionDto({ alias: "Trabajo", esPrincipal: true })
      );

      expect(principales(SUB_A).map((d) => d.id)).toEqual([segunda.id]);
    });

    // CA-2
    it("CA-2: editar la principal con esPrincipal false no la deja sin principal", async () => {
      const primera = await service.crearDireccion(SUB_A, direccionDto());

      const editada = await service.actualizarDireccion(
        SUB_A,
        primera.id,
        direccionDto({ esPrincipal: false })
      );

      expect(editada.esPrincipal).toBe(true);
      expect(principales(SUB_A)).toHaveLength(1);
    });

    // CA-2
    it("CA-2: editar una dirección ajena responde 404 y no la cambia", async () => {
      const ajena = await service.crearDireccion(SUB_B, direccionDto());
      await service.crearDireccion(SUB_A, direccionDto());

      await expect(
        service.actualizarDireccion(
          SUB_A,
          ajena.id,
          direccionDto({ calle: "Hackeada", esPrincipal: true })
        )
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(direcciones.filas.find((d) => d.id === ajena.id)).toMatchObject({
        calle: "Av. Siempre Viva",
        clienteSub: SUB_B,
        esPrincipal: true,
      });
    });

    // CA-2
    it("CA-2: editar sin tener perfil ni direcciones responde 404", async () => {
      await expect(
        service.actualizarDireccion(SUB_A, 1, direccionDto())
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(clientes.filas).toHaveLength(0);
    });

    // CA-2
    it("CA-2: borrar la principal promueve la de id más bajo", async () => {
      const primera = await service.crearDireccion(SUB_A, direccionDto());
      const segunda = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "B" })
      );
      const tercera = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "C", esPrincipal: true })
      );

      await service.eliminarDireccion(SUB_A, tercera.id);

      expect(principales(SUB_A).map((d) => d.id)).toEqual([primera.id]);
      expect(direcciones.filas.map((d) => d.id)).toEqual([
        primera.id,
        segunda.id,
      ]);
    });

    // CA-2
    it("CA-2: borrar una no principal deja la principal como estaba", async () => {
      const primera = await service.crearDireccion(SUB_A, direccionDto());
      const segunda = await service.crearDireccion(
        SUB_A,
        direccionDto({ alias: "B" })
      );

      await service.eliminarDireccion(SUB_A, segunda.id);

      expect(principales(SUB_A).map((d) => d.id)).toEqual([primera.id]);
    });

    // CA-2
    it("CA-2: borrar la única dirección deja la lista vacía", async () => {
      const unica = await service.crearDireccion(SUB_A, direccionDto());

      await service.eliminarDireccion(SUB_A, unica.id);

      await expect(service.listarDirecciones(SUB_A)).resolves.toEqual([]);
    });

    // CA-2
    it("CA-2: borrar una dirección ajena responde 404 y no la borra", async () => {
      const ajena = await service.crearDireccion(SUB_B, direccionDto());
      await service.crearDireccion(SUB_A, direccionDto());

      await expect(
        service.eliminarDireccion(SUB_A, ajena.id)
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(direcciones.filas.some((d) => d.id === ajena.id)).toBe(true);
    });

    // CA-2
    it("CA-2: obtener una dirección ajena responde 404", async () => {
      const ajena = await service.crearDireccion(SUB_B, direccionDto());

      await expect(
        service.obtenerDireccion(SUB_A, ajena.id)
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        service.obtenerDireccion(SUB_B, ajena.id)
      ).resolves.toMatchObject({
        id: ajena.id,
      });
    });

    // CA-2
    it("CA-2: las escrituras corren en una transacción", async () => {
      const creada = await service.crearDireccion(SUB_A, direccionDto());
      await service.actualizarDireccion(SUB_A, creada.id, direccionDto());
      await service.eliminarDireccion(SUB_A, creada.id);

      expect(dataSource.transaction).toHaveBeenCalledTimes(3);
    });
  });
});
