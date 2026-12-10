"use client";

import { etiquetaEstado, formatearFecha } from "./cuentaApi";

/** D3/D4: secuencia de estados según la modalidad de entrega (ENVIADO o LISTO_PARA_RETIRAR). */
const SECUENCIA_ENVIO = ["PENDIENTE", "CONFIRMADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO"];
const SECUENCIA_RETIRO = [
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PREPARACION",
  "LISTO_PARA_RETIRAR",
  "ENTREGADO",
];

/**
 * CA-8: arma la línea de tiempo del pedido.
 * Toma solo `estado`, `fecha` y `nota` de cada fila del historial (C9): el cliente no ve
 * `usuarioSub` ni `estadoAnterior`, que son de auditoría y solo van en la vista de admin (D14).
 */
function construirPasos(historial, modalidadEntrega, estadoActual) {
  const porEstado = new Map((historial ?? []).map((evento) => [evento.estado, evento]));
  const secuencia = modalidadEntrega === "RETIRO" ? SECUENCIA_RETIRO : SECUENCIA_ENVIO;

  const pasos = secuencia.map((estado) => {
    const evento = porEstado.get(estado);
    return {
      estado,
      registrado: Boolean(evento),
      fecha: evento?.fecha ?? null,
      nota: evento?.nota ?? null,
      esActual: estado === estadoActual,
    };
  });

  // Un pedido cancelado corta la rama: se muestran los estados alcanzados y el paso CANCELADO.
  if (estadoActual === "CANCELADO") {
    const cancelado = porEstado.get("CANCELADO");
    return [
      ...pasos.filter((paso) => paso.registrado),
      {
        estado: "CANCELADO",
        registrado: true,
        fecha: cancelado?.fecha ?? null,
        nota: cancelado?.nota ?? null,
        esActual: true,
      },
    ];
  }

  return pasos;
}

function clasePunto(paso) {
  if (!paso.registrado) return "mt-1 h-3 w-3 rounded-full border border-border bg-background";
  if (paso.estado === "CANCELADO") return "mt-1 h-3 w-3 rounded-full bg-danger";
  if (paso.esActual) return "mt-1 h-3 w-3 rounded-full bg-red-950 ring-2 ring-red-300";
  return "mt-1 h-3 w-3 rounded-full bg-red-300";
}

function claseTexto(paso) {
  if (!paso.registrado) return "text-sm text-muted-foreground";
  if (paso.esActual) return "text-sm font-semibold text-foreground";
  return "text-sm text-foreground";
}

export default function PedidoTimeline({ historial, modalidadEntrega, estadoActual }) {
  const pasos = construirPasos(historial, modalidadEntrega, estadoActual);

  return (
    <ol className="space-y-4">
      {pasos.map((paso, index) => {
        const esUltimo = index === pasos.length - 1;

        return (
          <li key={`${paso.estado}-${index}`} className="flex gap-3" aria-current={paso.esActual}>
            <div className="flex flex-col items-center">
              <span className={clasePunto(paso)} aria-hidden="true" />
              {esUltimo ? null : <span className="mt-1 w-px flex-1 bg-border" aria-hidden="true" />}
            </div>
            <div className={esUltimo ? "" : "pb-1"}>
              <p className={claseTexto(paso)}>{etiquetaEstado(paso.estado)}</p>
              {paso.fecha ? (
                <p className="text-xs text-muted-foreground">{formatearFecha(paso.fecha)}</p>
              ) : null}
              {paso.nota ? (
                <p className="text-xs text-muted-foreground">{paso.nota}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
