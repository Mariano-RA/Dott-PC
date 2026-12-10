import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";
import {
  CANAL_NOTIFICACION_POR_DEFECTO,
  Cliente,
} from "./entities/cliente.entity";
import { Direccion } from "./entities/direccion.entity";
import { GuardarPerfilDto, PerfilResponse } from "./dto/perfil.dto";
import { DireccionResponse, GuardarDireccionDto } from "./dto/direccion.dto";

export const MAX_DIRECCIONES_POR_CLIENTE = 10;

const MENSAJE_DIRECCION_NO_ENCONTRADA = "Dirección no encontrada";

/**
 * Perfil y direcciones del cliente (C1-C6). Todos los métodos reciben el `sub` del token
 * como dueño y filtran por él: un recurso de otro cliente se comporta como inexistente (404, D10).
 *
 * Las escrituras de direcciones corren en una transacción que bloquea la fila del cliente
 * (`SELECT ... FOR UPDATE`): así dos pedidos simultáneos del mismo cliente no rompen el tope
 * de 10 ni dejan dos principales.
 */
@Injectable()
export class ClientesService {
  constructor(
    @InjectRepository(Cliente)
    private readonly clientes: Repository<Cliente>,
    @InjectRepository(Direccion)
    private readonly direcciones: Repository<Direccion>,
    @InjectDataSource()
    private readonly dataSource: DataSource
  ) {}

  async obtenerPerfil(sub: string): Promise<PerfilResponse> {
    const cliente = await this.clientes.findOne({ where: { sub } });
    return aPerfilResponse(cliente);
  }

  /**
   * Perfiles de varios clientes en una sola consulta (para listados de administración).
   * Un `sub` sin perfil guardado no aparece en el mapa: quien lo usa decide el valor vacío.
   */
  async obtenerPerfiles(subs: string[]): Promise<Map<string, PerfilResponse>> {
    const unicos = Array.from(new Set(subs));
    if (unicos.length === 0) {
      return new Map();
    }
    const clientes = await this.clientes.find({ where: { sub: In(unicos) } });
    return new Map(
      clientes.map((cliente) => [cliente.sub, aPerfilResponse(cliente)])
    );
  }

  async guardarPerfil(
    sub: string,
    dto: GuardarPerfilDto
  ): Promise<PerfilResponse> {
    return this.dataSource.transaction(async (em) => {
      const cliente = await this.bloquearCliente(em, sub, true);
      cliente.nombre = dto.nombre;
      cliente.apellido = dto.apellido;
      cliente.telefono = dto.telefono;
      cliente.canalNotificacion = dto.canalNotificacion;
      cliente.actualizadoEn = new Date();
      const guardado = await em.getRepository(Cliente).save(cliente);
      return aPerfilResponse(guardado);
    });
  }

  /** C3: la principal primero, después por orden de creación. */
  async listarDirecciones(sub: string): Promise<DireccionResponse[]> {
    const direcciones = await this.direcciones.find({
      where: { clienteSub: sub },
      order: { esPrincipal: "DESC", id: "ASC" },
    });
    return direcciones.map(aDireccionResponse);
  }

  /** Una dirección del dueño o 404. Pensado para que otros módulos (pedidos) la lean. */
  async obtenerDireccion(sub: string, id: number): Promise<DireccionResponse> {
    const direccion = await this.direcciones.findOne({
      where: { id, clienteSub: sub },
    });
    if (!direccion) {
      throw new NotFoundException(MENSAJE_DIRECCION_NO_ENCONTRADA);
    }
    return aDireccionResponse(direccion);
  }

  async crearDireccion(
    sub: string,
    dto: GuardarDireccionDto
  ): Promise<DireccionResponse> {
    return this.dataSource.transaction(async (em) => {
      // La fila de Clientes tiene que existir antes por la FK de Direcciones.
      await this.bloquearCliente(em, sub, true);
      const repo = em.getRepository(Direccion);

      const cantidad = await repo.count({ where: { clienteSub: sub } });
      if (cantidad >= MAX_DIRECCIONES_POR_CLIENTE) {
        throw new BadRequestException(
          `No se pueden tener más de ${MAX_DIRECCIONES_POR_CLIENTE} direcciones`
        );
      }

      const esPrincipal = cantidad === 0 || dto.esPrincipal === true;
      if (esPrincipal) {
        await this.desmarcarPrincipal(repo, sub);
      }

      const direccion = repo.create({
        ...camposEditables(dto),
        clienteSub: sub,
        esPrincipal,
        creadoEn: new Date(),
      });
      return aDireccionResponse(await repo.save(direccion));
    });
  }

  /**
   * C5. `esPrincipal: true` la vuelve principal y desmarca las demás. Una principal no se
   * puede desmarcar sola (quedaría ninguna): se cambia marcando otra.
   */
  async actualizarDireccion(
    sub: string,
    id: number,
    dto: GuardarDireccionDto
  ): Promise<DireccionResponse> {
    return this.dataSource.transaction(async (em) => {
      await this.bloquearCliente(em, sub, false);
      const repo = em.getRepository(Direccion);
      const direccion = await this.buscarDireccionPropia(repo, sub, id);

      if (dto.esPrincipal === true && !direccion.esPrincipal) {
        await this.desmarcarPrincipal(repo, sub);
        direccion.esPrincipal = true;
      }
      Object.assign(direccion, camposEditables(dto));
      return aDireccionResponse(await repo.save(direccion));
    });
  }

  /** C6. Si se borra la principal y quedan otras, pasa a principal la de `id` más bajo. */
  async eliminarDireccion(sub: string, id: number): Promise<void> {
    await this.dataSource.transaction(async (em) => {
      await this.bloquearCliente(em, sub, false);
      const repo = em.getRepository(Direccion);
      const direccion = await this.buscarDireccionPropia(repo, sub, id);
      const eraPrincipal = direccion.esPrincipal;

      await repo.remove(direccion);

      if (eraPrincipal) {
        const siguiente = await repo.findOne({
          where: { clienteSub: sub },
          order: { id: "ASC" },
        });
        if (siguiente) {
          siguiente.esPrincipal = true;
          await repo.save(siguiente);
        }
      }
    });
  }

  /**
   * Bloquea la fila del cliente dentro de la transacción. Con `crearSiFalta`, la crea antes
   * (INSERT IGNORE, para no fallar si otra request la creó al mismo tiempo). Sin ella, un
   * cliente sin fila no puede tener direcciones: responde 404 como cualquier dirección ajena.
   */
  private async bloquearCliente(
    em: EntityManager,
    sub: string,
    crearSiFalta: boolean
  ): Promise<Cliente> {
    const repo = em.getRepository(Cliente);
    if (crearSiFalta) {
      const ahora = new Date();
      await repo
        .createQueryBuilder()
        .insert()
        .values({
          sub,
          canalNotificacion: CANAL_NOTIFICACION_POR_DEFECTO,
          creadoEn: ahora,
          actualizadoEn: ahora,
        })
        .orIgnore()
        .execute();
    }
    const cliente = await repo.findOne({
      where: { sub },
      lock: { mode: "pessimistic_write" },
    });
    if (!cliente) {
      throw new NotFoundException(MENSAJE_DIRECCION_NO_ENCONTRADA);
    }
    return cliente;
  }

  private async buscarDireccionPropia(
    repo: Repository<Direccion>,
    sub: string,
    id: number
  ): Promise<Direccion> {
    const direccion = await repo.findOne({ where: { id, clienteSub: sub } });
    if (!direccion) {
      throw new NotFoundException(MENSAJE_DIRECCION_NO_ENCONTRADA);
    }
    return direccion;
  }

  private async desmarcarPrincipal(
    repo: Repository<Direccion>,
    sub: string
  ): Promise<void> {
    await repo.update(
      { clienteSub: sub, esPrincipal: true },
      { esPrincipal: false }
    );
  }
}

/** Campos que el cliente puede escribir. Nunca `id`, `clienteSub` ni `esPrincipal`. */
function camposEditables(dto: GuardarDireccionDto) {
  return {
    alias: dto.alias,
    calle: dto.calle,
    numero: dto.numero,
    pisoDepto: textoOpcional(dto.pisoDepto),
    ciudad: dto.ciudad,
    provincia: dto.provincia,
    codigoPostal: dto.codigoPostal,
    observaciones: textoOpcional(dto.observaciones),
  };
}

function textoOpcional(valor: string | null | undefined): string | null {
  return valor ? valor : null;
}

function aPerfilResponse(cliente: Cliente | null): PerfilResponse {
  return {
    nombre: cliente?.nombre ?? "",
    apellido: cliente?.apellido ?? "",
    telefono: cliente?.telefono ?? "",
    canalNotificacion:
      cliente?.canalNotificacion ?? CANAL_NOTIFICACION_POR_DEFECTO,
  };
}

function aDireccionResponse(direccion: Direccion): DireccionResponse {
  return {
    id: direccion.id,
    alias: direccion.alias,
    calle: direccion.calle,
    numero: direccion.numero,
    pisoDepto: direccion.pisoDepto ?? null,
    ciudad: direccion.ciudad,
    provincia: direccion.provincia,
    codigoPostal: direccion.codigoPostal,
    observaciones: direccion.observaciones ?? null,
    esPrincipal: Boolean(direccion.esPrincipal),
  };
}
