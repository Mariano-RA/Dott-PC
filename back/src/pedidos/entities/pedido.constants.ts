/**
 * Constantes de dominio de los pedidos. Este archivo NO importa entidades: vive separado
 * para que `pedido.entity.ts` y `pedido-historial.entity.ts` puedan compartir los enums sin
 * un import circular (que dejaba `ESTADOS_PEDIDO` en `undefined` al construir la metadata).
 */

/** Estados del pedido (D3). El orden no implica transiciones: esas las valida el servicio. */
export const ESTADOS_PEDIDO = [
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PREPARACION",
  "ENVIADO",
  "LISTO_PARA_RETIRAR",
  "ENTREGADO",
  "CANCELADO",
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];
export const ESTADO_INICIAL: EstadoPedido = "PENDIENTE";

/** Modalidad de entrega (D4). */
export const MODALIDADES_ENTREGA = ["ENVIO", "RETIRO"] as const;
export type ModalidadEntrega = (typeof MODALIDADES_ENTREGA)[number];
