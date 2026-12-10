import {
  DireccionEnvio,
  EstadoPedido,
  ModalidadEntrega,
} from "../entities/pedido.entity";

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
