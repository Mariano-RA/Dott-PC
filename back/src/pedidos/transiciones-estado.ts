import { EstadoPedido, ModalidadEntrega } from "./entities/pedido.constants";

/**
 * Transiciones permitidas por D3. `ENTREGADO` y `CANCELADO` no tienen salida: son finales.
 * Que una transición figure acá no alcanza: además tiene que corresponder a la modalidad
 * (`MODALIDAD_REQUERIDA`).
 */
export const TRANSICIONES_PERMITIDAS: Readonly<
  Record<EstadoPedido, readonly EstadoPedido[]>
> = {
  PENDIENTE: ["CONFIRMADO", "CANCELADO"],
  CONFIRMADO: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["ENVIADO", "LISTO_PARA_RETIRAR", "CANCELADO"],
  ENVIADO: ["ENTREGADO"],
  LISTO_PARA_RETIRAR: ["ENTREGADO"],
  ENTREGADO: [],
  CANCELADO: [],
};

/** Estados que solo existen en una de las dos ramas de entrega (D3, D4). */
const MODALIDAD_REQUERIDA: Readonly<
  Partial<Record<EstadoPedido, ModalidadEntrega>>
> = {
  ENVIADO: "ENVIO",
  LISTO_PARA_RETIRAR: "RETIRO",
};

const NOMBRE_MODALIDAD: Readonly<Record<ModalidadEntrega, string>> = {
  ENVIO: "envío",
  RETIRO: "retiro",
};

/**
 * Por qué no se puede pasar de `actual` a `nuevo` en un pedido con esa modalidad, o `null`
 * si la transición es válida. Pasar al mismo estado tampoco es una transición permitida.
 */
export function motivoTransicionInvalida(
  actual: EstadoPedido,
  nuevo: EstadoPedido,
  modalidad: ModalidadEntrega
): string | null {
  if (!TRANSICIONES_PERMITIDAS[actual].includes(nuevo)) {
    return `No se puede pasar de ${actual} a ${nuevo}`;
  }
  const modalidadRequerida = MODALIDAD_REQUERIDA[nuevo];
  if (modalidadRequerida && modalidadRequerida !== modalidad) {
    return `${nuevo} solo corresponde a pedidos con ${NOMBRE_MODALIDAD[modalidadRequerida]}`;
  }
  return null;
}
