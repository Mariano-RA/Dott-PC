"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Badge, Card, CardContent } from "@/components/ui";

import {
  etiquetaEstado,
  etiquetaModalidad,
  fetchPedidos,
  formatearFecha,
  formatearMoneda,
  varianteEstado,
} from "./cuentaApi";

/** CA-7 / C8: lista de pedidos del cliente (estado, fecha y total). */
function PedidoResumen({ pedido }) {
  const items = Number(pedido.cantidadItems) || 0;

  return (
    <Card>
      <CardContent className="py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-foreground">Pedido #{pedido.id}</span>
              <Badge variant={varianteEstado(pedido.estado)}>{etiquetaEstado(pedido.estado)}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatearFecha(pedido.creadoEn)} · {etiquetaModalidad(pedido.modalidadEntrega)} ·{" "}
              {items === 1 ? "1 ítem" : `${items} ítems`}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-base font-semibold text-foreground">
              {formatearMoneda(pedido.total)}
            </span>
            <Link
              href={`/cuenta/pedidos/${pedido.id}`}
              className="inline-flex min-h-10 items-center text-sm font-medium text-red-950 hover:underline md:min-h-0"
            >
              Ver detalle
            </Link>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default function PedidosTab() {
  const [pedidos, setPedidos] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setPedidos(await fetchPedidos());
      setErrorCarga(null);
    } catch (error) {
      setErrorCarga(error?.message || "No se pudieron cargar tus pedidos.");
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (errorCarga) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-danger">{errorCarga}</p>
        </CardContent>
      </Card>
    );
  }

  if (!pedidos) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-muted-foreground">Cargando tus pedidos…</p>
        </CardContent>
      </Card>
    );
  }

  if (pedidos.length === 0) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-muted-foreground">Todavía no hiciste ningún pedido.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {pedidos.map((pedido) => (
        <PedidoResumen key={pedido.id} pedido={pedido} />
      ))}
    </div>
  );
}
