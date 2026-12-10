"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useUser } from "@auth0/nextjs-auth0";

import { Badge, Card, CardContent } from "@/components/ui";
import { api } from "@/constants/routes";

import {
  etiquetaEstado,
  etiquetaModalidad,
  fetchPedido,
  formatearFecha,
  formatearMoneda,
  varianteEstado,
} from "@/app/components/cuenta/cuentaApi";
import PedidoTimeline from "@/app/components/cuenta/PedidoTimeline";

const IS_LOCAL_AUTH_BYPASS = process.env.NEXT_PUBLIC_LOCAL_DEV_AUTH_BYPASS === "true";

function Mensaje({ children, variante = "muted" }) {
  const clase = variante === "error" ? "text-sm text-danger" : "text-sm text-muted-foreground";

  return (
    <Card>
      <CardContent className="py-6">
        <p className={clase}>{children}</p>
      </CardContent>
    </Card>
  );
}

/** C9: dirección de envío copiada al momento del pedido (D5). */
function DireccionEnvio({ direccion }) {
  if (!direccion) return null;

  const linea = [direccion.calle, direccion.numero, direccion.pisoDepto].filter(Boolean).join(" ");

  return (
    <div className="space-y-3">
      <h2>Dirección de envío</h2>
      <div className="space-y-1 text-sm text-foreground">
        <p className="font-medium">{direccion.alias}</p>
        <p>{linea}</p>
        <p>
          {direccion.ciudad}, {direccion.provincia} ({direccion.codigoPostal})
        </p>
        {direccion.observaciones ? (
          <p className="text-muted-foreground">{direccion.observaciones}</p>
        ) : null}
      </div>
    </div>
  );
}

function ListaItems({ items }) {
  const lista = Array.isArray(items) ? items : [];

  return (
    <div className="space-y-3">
      <h2>Ítems</h2>

      {/* D3: a 360 px cada ítem es una tarjeta apilada con los mismos datos; desde md: vuelve la tabla. */}
      <ul className="space-y-3 md:hidden">
        {lista.map((item, index) => (
          <li
            key={`${item.productoId}-${index}`}
            className="rounded-md border border-border p-3"
          >
            <p className="break-words text-sm font-medium text-foreground">{item.producto}</p>
            <p className="break-words text-sm text-muted-foreground">{item.proveedor}</p>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Cantidad</dt>
                <dd className="text-foreground">{item.cantidad}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Precio unitario</dt>
                <dd className="text-foreground">{formatearMoneda(item.precioUnitario)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted-foreground">Subtotal</dt>
                <dd className="font-medium text-foreground">{formatearMoneda(item.subtotal)}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2 pr-3 font-medium">Producto</th>
              <th className="py-2 pr-3 font-medium">Proveedor</th>
              <th className="py-2 pr-3 text-right font-medium">Cantidad</th>
              <th className="py-2 pr-3 text-right font-medium">Precio unitario</th>
              <th className="py-2 text-right font-medium">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((item, index) => (
              <tr key={`${item.productoId}-${index}`} className="border-b border-border last:border-0">
                <td className="py-2 pr-3 text-foreground">{item.producto}</td>
                <td className="py-2 pr-3 text-muted-foreground">{item.proveedor}</td>
                <td className="py-2 pr-3 text-right text-foreground">{item.cantidad}</td>
                <td className="py-2 pr-3 text-right text-foreground">
                  {formatearMoneda(item.precioUnitario)}
                </td>
                <td className="py-2 text-right font-medium text-foreground">
                  {formatearMoneda(item.subtotal)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DetallePedido({ pedido }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h1>Pedido #{pedido.id}</h1>
              <Badge variant={varianteEstado(pedido.estado)}>{etiquetaEstado(pedido.estado)}</Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              {formatearFecha(pedido.creadoEn)}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-foreground">
            <p>
              <span className="text-muted-foreground">Modalidad: </span>
              {etiquetaModalidad(pedido.modalidadEntrega)}
            </p>
            <p>
              <span className="text-muted-foreground">Total: </span>
              <span className="font-semibold">{formatearMoneda(pedido.total)}</span>
            </p>
          </div>
          {pedido.observaciones ? (
            <p className="text-sm text-muted-foreground">{pedido.observaciones}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="py-6">
          <ListaItems items={pedido.items} />
        </CardContent>
      </Card>

      {pedido.modalidadEntrega === "ENVIO" ? (
        <Card>
          <CardContent className="py-6">
            <DireccionEnvio direccion={pedido.direccionEnvio} />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="space-y-3 py-6">
          <h2>Seguimiento</h2>
          <PedidoTimeline
            historial={pedido.historial}
            modalidadEntrega={pedido.modalidadEntrega}
            estadoActual={pedido.estado}
          />
        </CardContent>
      </Card>
    </div>
  );
}

export default function PedidoDetallePage() {
  const { user, isLoading: cargandoSesion } = useUser();
  const params = useParams();
  const id = params?.id;

  const [pedido, setPedido] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [cargando, setCargando] = useState(true);

  const returnTo = id ? `/cuenta/pedidos/${id}` : "/cuenta?tab=pedidos";

  // CA-12: sin sesión no se accede; se manda al login de Auth0 volviendo a este pedido.
  useEffect(() => {
    if (IS_LOCAL_AUTH_BYPASS || cargandoSesion || user) return;
    window.location.href = `${api.auth.login}?returnTo=${encodeURIComponent(returnTo)}`;
  }, [cargandoSesion, user, returnTo]);

  useEffect(() => {
    if (!id || (!IS_LOCAL_AUTH_BYPASS && !user)) return;

    let activo = true;

    (async () => {
      try {
        const data = await fetchPedido(id);
        if (!activo) return;
        setPedido(data);
        setErrorCarga(null);
      } catch (error) {
        if (!activo) return;
        setErrorCarga(
          error?.status === 404
            ? "El pedido no existe o no es tuyo."
            : error?.message || "No se pudo cargar el pedido."
        );
      } finally {
        if (activo) setCargando(false);
      }
    })();

    return () => {
      activo = false;
    };
  }, [id, user]);

  return (
    <div className="container-page py-8 md:py-10">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <Link href="/cuenta?tab=pedidos" className="text-sm font-medium text-red-950 hover:underline">
            ← Volver a mis pedidos
          </Link>
        </div>

        {errorCarga ? (
          <Mensaje variante="error">{errorCarga}</Mensaje>
        ) : cargando || !pedido ? (
          <Mensaje>Cargando el pedido…</Mensaje>
        ) : (
          <DetallePedido pedido={pedido} />
        )}
      </div>
    </div>
  );
}
