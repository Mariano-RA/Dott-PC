import { DireccionEnvio } from "../entities/pedido.entity";
import { EstadoPedido, ModalidadEntrega } from "../entities/pedido.constants";

/** `PedidoResumen` de C8. */
export interface PedidoResumen {
  id: number;
  creadoEn: string;
  estado: EstadoPedido;
  modalidadEntrega: ModalidadEntrega;
  total: number;
  cantidadItems: number;
}

/** `Item` de C9. */
export interface PedidoItemResponse {
  productoId: number;
  producto: string;
  proveedor: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

/** `HistorialItem` de C9: sin `estadoAnterior` ni `usuarioSub` (D14, solo admin). */
export interface HistorialItemResponse {
  estado: EstadoPedido;
  fecha: string;
  nota: string | null;
}

/** `PedidoDetalle` de C9: lo que ve el cliente (sin `clienteSub`). */
export interface PedidoDetalle {
  id: number;
  creadoEn: string;
  actualizadoEn: string;
  estado: EstadoPedido;
  modalidadEntrega: ModalidadEntrega;
  direccionEnvio: DireccionEnvio | null;
  observaciones: string | null;
  total: number;
  items: PedidoItemResponse[];
  historial: HistorialItemResponse[];
}

/** `PedidoAdminResumen` de C10: el resumen con el nombre del cliente ("" si no lo cargó). */
export interface PedidoAdminResumen extends PedidoResumen {
  clienteNombre: string;
  clienteApellido: string;
}

/** Respuesta paginada de C10. */
export interface ListadoPedidosAdmin {
  items: PedidoAdminResumen[];
  total: number;
  page: number;
  limit: number;
}

/** Fila de historial en la vista de admin: suma los campos de auditoría (D14). */
export interface HistorialItemAdmin extends HistorialItemResponse {
  estadoAnterior: EstadoPedido | null;
  usuarioSub: string;
}

export interface ClientePedidoAdmin {
  nombre: string;
  apellido: string;
  telefono: string;
  sub: string;
}

/** Respuesta de C11 y C12. */
export interface PedidoAdminDetalle extends Omit<PedidoDetalle, "historial"> {
  cliente: ClientePedidoAdmin;
  historial: HistorialItemAdmin[];
}
