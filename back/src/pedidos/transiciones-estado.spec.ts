import {
  ESTADOS_PEDIDO,
  EstadoPedido,
  MODALIDADES_ENTREGA,
  ModalidadEntrega,
} from "./entities/pedido.constants";
import { motivoTransicionInvalida } from "./transiciones-estado";

/**
 * D3 escrita a mano, independiente de la tabla del código: cada transición válida con las
 * modalidades en las que vale. Todo lo que no figura acá tiene que rechazarse.
 */
const VALIDAS: Array<[EstadoPedido, EstadoPedido, ModalidadEntrega[]]> = [
  ["PENDIENTE", "CONFIRMADO", ["ENVIO", "RETIRO"]],
  ["PENDIENTE", "CANCELADO", ["ENVIO", "RETIRO"]],
  ["CONFIRMADO", "EN_PREPARACION", ["ENVIO", "RETIRO"]],
  ["CONFIRMADO", "CANCELADO", ["ENVIO", "RETIRO"]],
  ["EN_PREPARACION", "ENVIADO", ["ENVIO"]],
  ["EN_PREPARACION", "LISTO_PARA_RETIRAR", ["RETIRO"]],
  ["EN_PREPARACION", "CANCELADO", ["ENVIO", "RETIRO"]],
  ["ENVIADO", "ENTREGADO", ["ENVIO", "RETIRO"]],
  ["LISTO_PARA_RETIRAR", "ENTREGADO", ["ENVIO", "RETIRO"]],
];

function esValida(
  actual: EstadoPedido,
  nuevo: EstadoPedido,
  modalidad: ModalidadEntrega
): boolean {
  return VALIDAS.some(
    ([desde, hacia, modalidades]) =>
      desde === actual && hacia === nuevo && modalidades.includes(modalidad)
  );
}

/** Las 7 x 7 x 2 combinaciones posibles. */
const TODAS = ESTADOS_PEDIDO.flatMap((actual) =>
  ESTADOS_PEDIDO.flatMap((nuevo) =>
    MODALIDADES_ENTREGA.map((modalidad) => [actual, nuevo, modalidad] as const)
  )
);

describe("motivoTransicionInvalida (D3)", () => {
  // CA-6: tabla completa de transiciones, válidas e inválidas, en las dos modalidades.
  it.each(TODAS.filter(([a, n, m]) => esValida(a, n, m)))(
    "CA-6: %s -> %s con %s es válida",
    (actual, nuevo, modalidad) => {
      expect(motivoTransicionInvalida(actual, nuevo, modalidad)).toBeNull();
    }
  );

  // CA-6
  it.each(TODAS.filter(([a, n, m]) => !esValida(a, n, m)))(
    "CA-6: %s -> %s con %s se rechaza",
    (actual, nuevo, modalidad) => {
      expect(motivoTransicionInvalida(actual, nuevo, modalidad)).toEqual(
        expect.any(String)
      );
    }
  );

  // CA-6: la tabla cubre las 98 combinaciones y solo 16 son válidas.
  it("CA-6: hay exactamente 16 combinaciones válidas de 98", () => {
    const validas = TODAS.filter(
      ([a, n, m]) => motivoTransicionInvalida(a, n, m) === null
    );
    expect(TODAS).toHaveLength(98);
    expect(validas).toHaveLength(16);
  });

  // CA-6: ENTREGADO y CANCELADO son finales.
  it.each(["ENTREGADO", "CANCELADO"] as EstadoPedido[])(
    "CA-6: %s no tiene ninguna salida",
    (final) => {
      for (const nuevo of ESTADOS_PEDIDO) {
        for (const modalidad of MODALIDADES_ENTREGA) {
          expect(
            motivoTransicionInvalida(final, nuevo, modalidad)
          ).not.toBeNull();
        }
      }
    }
  );

  // CA-6: mensaje de C12 para una transición fuera de D3.
  it("CA-6: una transición fuera de D3 da el mensaje de C12", () => {
    expect(motivoTransicionInvalida("PENDIENTE", "ENTREGADO", "RETIRO")).toBe(
      "No se puede pasar de PENDIENTE a ENTREGADO"
    );
    expect(motivoTransicionInvalida("CONFIRMADO", "CONFIRMADO", "ENVIO")).toBe(
      "No se puede pasar de CONFIRMADO a CONFIRMADO"
    );
  });

  // CA-6: ENVIADO solo para envío, LISTO_PARA_RETIRAR solo para retiro.
  it("CA-6: explica cuando el estado no corresponde a la modalidad", () => {
    expect(
      motivoTransicionInvalida("EN_PREPARACION", "ENVIADO", "RETIRO")
    ).toBe("ENVIADO solo corresponde a pedidos con envío");
    expect(
      motivoTransicionInvalida("EN_PREPARACION", "LISTO_PARA_RETIRAR", "ENVIO")
    ).toBe("LISTO_PARA_RETIRAR solo corresponde a pedidos con retiro");
  });
});
