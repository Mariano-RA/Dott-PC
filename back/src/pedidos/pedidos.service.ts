import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, Repository } from "typeorm";
import { ClientesService } from "../clientes/clientes.service";
import { ProductosService } from "../productos/producto.service";
import { ProductoParaAgente } from "../productos/producto-para-agente";
import { CrearPedidoDto, ItemPedidoDto } from "./dto/crear-pedido.dto";
import {
  HistorialItemResponse,
  PedidoDetalle,
  PedidoItemResponse,
  PedidoResumen,
} from "./dto/pedido-response.dto";
import {
  DireccionEnvio,
  ESTADO_INICIAL,
  Pedido,
} from "./entities/pedido.entity";
import { PedidoItem } from "./entities/pedido-item.entity";
import { PedidoHistorial } from "./entities/pedido-historial.entity";

/** C8: el listado del cliente no pagina; se corta en los 200 más nuevos. */
export const MAX_PEDIDOS_LISTADO = 200;

const MENSAJE_PEDIDO_NO_ENCONTRADO = "Pedido no encontrado";

/** Ítem ya valuado por el servidor, listo para guardar (sin `pedidoId`). */
type ItemValuado = Omit<PedidoItem, "id" | "pedidoId" | "pedido">;

/**
 * Pedidos del cliente (C7-C9). El dueño es siempre el `sub` del token: un pedido de otro
 * cliente se comporta como inexistente (404, D10).
 *
 * Al crear, el cliente solo aporta `productoId` y `cantidad`; los precios salen del catálogo
 * con la misma regla que ve el cliente (`ProductosService.findParaAgentePorIds`, D2).
 */
@Injectable()
export class PedidosService {
  constructor(
    @InjectRepository(Pedido)
    private readonly pedidos: Repository<Pedido>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly productosService: ProductosService,
    private readonly clientesService: ClientesService
  ) {}

  /**
   * C7. Valida y valúa todo antes de escribir; después guarda pedido, ítems y la primera fila
   * del historial en una sola transacción (todo o nada).
   */
  async crearPedido(sub: string, dto: CrearPedidoDto): Promise<PedidoDetalle> {
    validarItems(dto.items);
    const direccionEnvio = await this.direccionParaEnvio(sub, dto);
    const items = await this.valuarItems(dto.items);
    const total = items.reduce((suma, item) => suma + item.subtotal, 0);

    return this.dataSource.transaction(async (em) => {
      const ahora = new Date();
      const pedidosRepo = em.getRepository(Pedido);
      const pedido = await pedidosRepo.save(
        pedidosRepo.create({
          clienteSub: sub,
          estado: ESTADO_INICIAL,
          modalidadEntrega: dto.modalidadEntrega,
          direccionEnvio,
          observaciones: dto.observaciones ? dto.observaciones : null,
          total,
          creadoEn: ahora,
          actualizadoEn: ahora,
        })
      );

      const itemsRepo = em.getRepository(PedidoItem);
      const itemsGuardados = await itemsRepo.save(
        items.map((item) => itemsRepo.create({ ...item, pedidoId: pedido.id }))
      );

      const historialRepo = em.getRepository(PedidoHistorial);
      const filaInicial = await historialRepo.save(
        historialRepo.create({
          pedidoId: pedido.id,
          estado: ESTADO_INICIAL,
          estadoAnterior: null,
          usuarioSub: sub,
          nota: null,
          fecha: ahora,
        })
      );

      return aPedidoDetalle({
        ...pedido,
        items: itemsGuardados,
        historial: [filaInicial],
      });
    });
  }

  /** C8: solo los del dueño, más nuevos primero. Trae de los ítems solo el id, para contarlos. */
  async listarPedidos(sub: string): Promise<PedidoResumen[]> {
    const pedidos = await this.pedidos.find({
      select: {
        id: true,
        creadoEn: true,
        estado: true,
        modalidadEntrega: true,
        total: true,
        items: { id: true },
      },
      where: { clienteSub: sub },
      relations: { items: true },
      order: { creadoEn: "DESC", id: "DESC" },
      take: MAX_PEDIDOS_LISTADO,
    });
    return pedidos.map(aPedidoResumen);
  }

  /** C9: el pedido del dueño con ítems e historial, o 404 (D10). */
  async obtenerPedido(sub: string, id: number): Promise<PedidoDetalle> {
    const pedido = await this.pedidos.findOne({
      where: { id, clienteSub: sub },
      relations: { items: true, historial: true },
      order: { items: { id: "ASC" }, historial: { fecha: "ASC", id: "ASC" } },
    });
    if (!pedido) {
      throw new NotFoundException(MENSAJE_PEDIDO_NO_ENCONTRADO);
    }
    return aPedidoDetalle(pedido);
  }

  /**
   * Con ENVIO, copia de una dirección del dueño (404 si es ajena, lo decide `ClientesService`).
   * Con RETIRO no hay dirección, aunque el cuerpo traiga `direccionId`.
   */
  private async direccionParaEnvio(
    sub: string,
    dto: CrearPedidoDto
  ): Promise<DireccionEnvio | null> {
    if (dto.modalidadEntrega !== "ENVIO") {
      return null;
    }
    if (!Number.isInteger(dto.direccionId)) {
      throw new BadRequestException("Un pedido con envío requiere direccionId");
    }
    const direccion = await this.clientesService.obtenerDireccion(
      sub,
      dto.direccionId
    );
    return {
      alias: direccion.alias,
      calle: direccion.calle,
      numero: direccion.numero,
      pisoDepto: direccion.pisoDepto ?? null,
      ciudad: direccion.ciudad,
      provincia: direccion.provincia,
      codigoPostal: direccion.codigoPostal,
      observaciones: direccion.observaciones ?? null,
    };
  }

  /**
   * Precio unitario y subtotal de cada ítem con el precio del catálogo. Un producto que no
   * vuelve (inexistente, de proveedor inactivo o sin precio) rechaza el pedido entero con 400.
   */
  private async valuarItems(items: ItemPedidoDto[]): Promise<ItemValuado[]> {
    const ids = items.map((item) => item.productoId);
    const catalogo = await this.productosService.findParaAgentePorIds(ids);
    const porId = new Map<number, ProductoParaAgente>(
      catalogo
        .filter((producto) => esPrecioValido(producto.precioCliente))
        .map((producto) => [producto.id, producto])
    );

    const faltantes = ids.filter((id) => !porId.has(id));
    if (faltantes.length > 0) {
      throw new BadRequestException(
        `Productos inexistentes o sin precio: ${faltantes.join(", ")}`
      );
    }

    return items.map(({ productoId, cantidad }) => {
      const producto = porId.get(productoId);
      return {
        productoId,
        producto: producto.producto,
        proveedor: producto.proveedor,
        cantidad,
        precioUnitario: producto.precioCliente,
        subtotal: producto.precioCliente * cantidad,
      };
    });
  }
}

/**
 * Reglas que el ValidationPipe ya aplica en el borde; se repiten acá porque de ellas depende
 * la valuación (un id repetido se cobraría dos veces en ítems separados).
 */
function validarItems(items: ItemPedidoDto[] | undefined): void {
  if (!Array.isArray(items) || items.length === 0) {
    throw new BadRequestException("El pedido necesita al menos un ítem");
  }
  const ids = new Set(items.map((item) => item.productoId));
  if (ids.size !== items.length) {
    throw new BadRequestException("items no puede repetir productoId");
  }
}

/** El catálogo redondea a pesos enteros; un precio no entero o no positivo no se vende. */
function esPrecioValido(precio: number): boolean {
  return Number.isInteger(precio) && precio > 0;
}

function aPedidoResumen(pedido: Pedido): PedidoResumen {
  return {
    id: pedido.id,
    creadoEn: aIso(pedido.creadoEn),
    estado: pedido.estado,
    modalidadEntrega: pedido.modalidadEntrega,
    total: pedido.total,
    cantidadItems: pedido.items?.length ?? 0,
  };
}

function aPedidoDetalle(pedido: Pedido): PedidoDetalle {
  return {
    id: pedido.id,
    creadoEn: aIso(pedido.creadoEn),
    actualizadoEn: aIso(pedido.actualizadoEn),
    estado: pedido.estado,
    modalidadEntrega: pedido.modalidadEntrega,
    direccionEnvio: pedido.direccionEnvio ?? null,
    observaciones: pedido.observaciones ?? null,
    total: pedido.total,
    items: (pedido.items ?? []).map(aItemResponse),
    historial: (pedido.historial ?? []).map(aHistorialItemResponse),
  };
}

function aItemResponse(item: PedidoItem): PedidoItemResponse {
  return {
    productoId: item.productoId,
    producto: item.producto,
    proveedor: item.proveedor,
    cantidad: item.cantidad,
    precioUnitario: item.precioUnitario,
    subtotal: item.subtotal,
  };
}

/** Vista del cliente: `estadoAnterior` y `usuarioSub` quedan afuera (D14). */
function aHistorialItemResponse(fila: PedidoHistorial): HistorialItemResponse {
  return {
    estado: fila.estado,
    fecha: aIso(fila.fecha),
    nota: fila.nota ?? null,
  };
}

function aIso(fecha: Date): string {
  return new Date(fecha).toISOString();
}
