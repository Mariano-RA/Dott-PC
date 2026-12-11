"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import Alert from "@/app/components/Alert";
import SectionTabs, { ADMIN_TABS } from "@/app/components/SectionTabs";
import { Badge, Button, Card, CardContent } from "@/components/ui";
import { useCanAccessAdmin } from "@/hooks/useCanAccessAdmin";
import { formatARS } from "@/lib/formatters";
import { isApiError } from "@/lib/http/fetchJson";
import { cn } from "@/lib/utils";

import {
  ESTADOS,
  ETIQUETA_ESTADO,
  ETIQUETA_MODALIDAD,
  cambiarEstadoPedido,
  fetchPedidoAdmin,
  fetchPedidosAdmin,
  transicionesValidas,
  type Estado,
  type PedidoAdminDetalle,
  type PedidoAdminListado,
  type PedidoAdminResumen,
} from "@/app/components/admin/adminPedidosApi";

const IS_LOCAL_AUTH_BYPASS = process.env.NEXT_PUBLIC_LOCAL_DEV_AUTH_BYPASS === "true";

const LIMITE = 20;

const VARIANTE_ESTADO: Record<Estado, "neutral" | "success" | "warning" | "danger"> = {
  PENDIENTE: "neutral",
  CONFIRMADO: "neutral",
  EN_PREPARACION: "warning",
  ENVIADO: "warning",
  LISTO_PARA_RETIRAR: "warning",
  ENTREGADO: "success",
  CANCELADO: "danger",
};

function formatearFecha(fecha: string): string {
  const date = new Date(fecha);
  if (Number.isNaN(date.getTime())) return fecha;
  return date.toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
}

/** Nombre del cliente del listado, o "Sin perfil" (lo usan la tabla y las tarjetas). */
function nombreCliente(pedido: PedidoAdminResumen): string {
  return [pedido.clienteNombre, pedido.clienteApellido].filter(Boolean).join(" ") || "Sin perfil";
}

/** Traduce el error del proxy/back a un mensaje para el `Alert` (CA-10: mostrar el 403 del back). */
function mensajeError(error: unknown, fallback: string): string {
  if (isApiError(error)) {
    if (error.status === 403) return "No tenés permiso para administrar pedidos (manage:pedidos).";
    if (error.status === 401) return "Tu sesión expiró. Volvé a iniciar sesión.";
    return error.message || fallback;
  }
  return fallback;
}

function AdminPedidosPage() {
  const { canAccess, pending: authPending } = useCanAccessAdmin();
  const router = useRouter();

  const [estadoFiltro, setEstadoFiltro] = useState<Estado | "">("");
  const [page, setPage] = useState(1);
  const [listado, setListado] = useState<PedidoAdminListado | null>(null);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [errorLista, setErrorLista] = useState<string | null>(null);

  const [pedidoId, setPedidoId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<PedidoAdminDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [estadoNuevo, setEstadoNuevo] = useState<Estado | "">("");
  const [nota, setNota] = useState("");
  const [cambiando, setCambiando] = useState(false);

  const [alerta, setAlerta] = useState<{ show: boolean; message: string; type: "error" | "success" }>({
    show: false,
    message: "",
    type: "error",
  });

  const showError = useCallback(
    (message: string) => setAlerta({ show: true, message, type: "error" }),
    []
  );
  const showSuccess = useCallback(
    (message: string) => setAlerta({ show: true, message, type: "success" }),
    []
  );
  const handleCloseAlert = useCallback(
    () => setAlerta((prev) => ({ ...prev, show: false })),
    []
  );

  useEffect(() => {
    if (IS_LOCAL_AUTH_BYPASS || authPending || canAccess) return;
    router.replace("/admin");
  }, [authPending, canAccess, router]);

  const cargarLista = useCallback(async () => {
    setCargandoLista(true);
    try {
      const data = await fetchPedidosAdmin({ estado: estadoFiltro, page, limit: LIMITE });
      setListado(data);
      setErrorLista(null);
    } catch (error) {
      setErrorLista(mensajeError(error, "No se pudieron cargar los pedidos."));
    } finally {
      setCargandoLista(false);
    }
  }, [estadoFiltro, page]);

  useEffect(() => {
    if (!IS_LOCAL_AUTH_BYPASS && (authPending || !canAccess)) return;
    cargarLista();
  }, [authPending, canAccess, cargarLista]);

  const abrirDetalle = useCallback(
    async (id: number) => {
      setPedidoId(id);
      setDetalle(null);
      setEstadoNuevo("");
      setNota("");
      setCargandoDetalle(true);
      try {
        setDetalle(await fetchPedidoAdmin(id));
      } catch (error) {
        showError(mensajeError(error, "No se pudo cargar el pedido."));
        setPedidoId(null);
      } finally {
        setCargandoDetalle(false);
      }
    },
    [showError]
  );

  const cambiarEstado = async () => {
    if (!pedidoId || !estadoNuevo) {
      showError("Elegí el nuevo estado del pedido.");
      return;
    }
    setCambiando(true);
    try {
      const actualizado = await cambiarEstadoPedido(pedidoId, estadoNuevo, nota);
      setDetalle(actualizado);
      setEstadoNuevo("");
      setNota("");
      await cargarLista();
      showSuccess("Estado del pedido actualizado.");
    } catch (error) {
      showError(mensajeError(error, "No se pudo cambiar el estado del pedido."));
    } finally {
      setCambiando(false);
    }
  };

  if (!IS_LOCAL_AUTH_BYPASS && authPending) {
    return (
      <div className="container-page py-8 md:py-10">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <Card>
            <CardContent className="py-6">
              <p>Cargando...</p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!IS_LOCAL_AUTH_BYPASS && !canAccess) {
    return null;
  }

  const totalPaginas = listado ? Math.max(1, Math.ceil(listado.total / (listado.limit || LIMITE))) : 1;
  const proximos = detalle ? transicionesValidas(detalle.estado, detalle.modalidadEntrega) : [];

  return (
    <div className="container-page py-8 md:py-10">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant="danger">Admin</Badge>
          <h1>Pedidos</h1>
        </div>

        <SectionTabs
          ariaLabel="Pestañas"
          activeId="pedidos"
          items={ADMIN_TABS.map((tab) =>
            tab.id === "pedidos"
              ? { id: tab.id, label: tab.label }
              : { id: tab.id, label: tab.label, href: `/admin?tab=${tab.id}` }
          )}
        />

        <Card>
          <CardContent className="space-y-4 px-4 py-5 md:px-6">
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full max-w-xs space-y-1.5">
                <label className="text-sm font-medium text-foreground" htmlFor="filtro-estado">
                  Filtrar por estado
                </label>
                <select
                  id="filtro-estado"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  value={estadoFiltro}
                  onChange={(event) => {
                    setEstadoFiltro(event.target.value as Estado | "");
                    setPage(1);
                  }}
                >
                  <option value="">Todos los estados</option>
                  {ESTADOS.map((estado) => (
                    <option key={estado} value={estado}>
                      {ETIQUETA_ESTADO[estado]}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                variant="secondary"
                loading={cargandoLista}
                className="w-full sm:w-auto"
                onClick={() => cargarLista()}
              >
                Actualizar
              </Button>
            </div>

            {errorLista ? <p className="text-sm text-danger">{errorLista}</p> : null}

            {!errorLista && listado && listado.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay pedidos para mostrar.</p>
            ) : null}

            {!errorLista && listado && listado.items.length > 0 ? (
              <>
                {/* CA-6: en pantalla chica cada pedido es una tarjeta apilada (D3). */}
                <ul className="space-y-3 md:hidden">
                  {listado.items.map((pedido) => (
                    <li
                      key={pedido.id}
                      className={cn(
                        "rounded-md border border-border p-4",
                        pedidoId === pedido.id && "bg-red-50/40"
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-foreground">#{pedido.id}</span>
                        <Badge variant={VARIANTE_ESTADO[pedido.estado]}>
                          {ETIQUETA_ESTADO[pedido.estado]}
                        </Badge>
                      </div>
                      <dl className="mt-3 space-y-1.5 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Fecha</dt>
                          <dd className="text-right">{formatearFecha(pedido.creadoEn)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Cliente</dt>
                          <dd className="text-right">{nombreCliente(pedido)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Entrega</dt>
                          <dd className="text-right">
                            {ETIQUETA_MODALIDAD[pedido.modalidadEntrega]}
                          </dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Ítems</dt>
                          <dd className="text-right">{pedido.cantidadItems}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Total</dt>
                          <dd className="text-right font-medium">{formatARS(pedido.total)}</dd>
                        </div>
                      </dl>
                      <Button
                        type="button"
                        variant="secondary"
                        className="mt-3 w-full"
                        onClick={() => abrirDetalle(pedido.id)}
                      >
                        Ver
                      </Button>
                    </li>
                  ))}
                </ul>

                {/* CA-11: desde md: vuelve la tabla actual. */}
                <div className="hidden overflow-x-auto rounded-md border border-border md:block">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Pedido</th>
                        <th className="px-3 py-2">Fecha</th>
                        <th className="px-3 py-2">Cliente</th>
                        <th className="px-3 py-2">Entrega</th>
                        <th className="px-3 py-2">Ítems</th>
                        <th className="px-3 py-2">Total</th>
                        <th className="px-3 py-2">Estado</th>
                        <th className="px-3 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {listado.items.map((pedido) => (
                        <tr
                          key={pedido.id}
                          className={pedidoId === pedido.id ? "bg-red-50/40" : undefined}
                        >
                          <td className="px-3 py-2 font-medium">#{pedido.id}</td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {formatearFecha(pedido.creadoEn)}
                          </td>
                          <td className="px-3 py-2">{nombreCliente(pedido)}</td>
                          <td className="px-3 py-2">{ETIQUETA_MODALIDAD[pedido.modalidadEntrega]}</td>
                          <td className="px-3 py-2">{pedido.cantidadItems}</td>
                          <td className="px-3 py-2">{formatARS(pedido.total)}</td>
                          <td className="px-3 py-2">
                            <Badge variant={VARIANTE_ESTADO[pedido.estado]}>
                              {ETIQUETA_ESTADO[pedido.estado]}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => abrirDetalle(pedido.id)}
                            >
                              Ver
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}

            {listado && listado.total > listado.limit ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Página {listado.page} de {totalPaginas} ({listado.total} pedidos)
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-10 md:h-8"
                    disabled={cargandoLista || page <= 1}
                    onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-10 md:h-8"
                    disabled={cargandoLista || page >= totalPaginas}
                    onClick={() => setPage((prev) => prev + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {cargandoDetalle ? (
          <Card>
            <CardContent className="py-6">
              <p className="text-sm text-muted-foreground">Cargando el pedido…</p>
            </CardContent>
          </Card>
        ) : null}

        {detalle && !cargandoDetalle ? (
          <Card>
            <CardContent className="space-y-5 px-4 py-5 md:px-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <h2 className="text-lg font-semibold">Pedido #{detalle.id}</h2>
                  <Badge variant={VARIANTE_ESTADO[detalle.estado]}>
                    {ETIQUETA_ESTADO[detalle.estado]}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Creado el {formatearFecha(detalle.creadoEn)}
                </p>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Cliente</h3>
                  <p className="text-sm text-foreground">
                    {[detalle.cliente.nombre, detalle.cliente.apellido].filter(Boolean).join(" ") ||
                      "Sin perfil cargado"}
                  </p>
                  {detalle.cliente.telefono ? (
                    <p className="text-sm text-muted-foreground">{detalle.cliente.telefono}</p>
                  ) : null}
                  <p className="break-all text-xs text-muted-foreground">{detalle.cliente.sub}</p>
                </div>

                <div className="space-y-1">
                  <h3 className="text-sm font-semibold">Entrega</h3>
                  <p className="text-sm text-foreground">
                    {ETIQUETA_MODALIDAD[detalle.modalidadEntrega]}
                  </p>
                  {detalle.direccionEnvio ? (
                    <p className="text-sm text-muted-foreground">
                      {detalle.direccionEnvio.alias} — {detalle.direccionEnvio.calle}{" "}
                      {detalle.direccionEnvio.numero}
                      {detalle.direccionEnvio.pisoDepto ? `, ${detalle.direccionEnvio.pisoDepto}` : ""},{" "}
                      {detalle.direccionEnvio.ciudad}, {detalle.direccionEnvio.provincia} (
                      {detalle.direccionEnvio.codigoPostal})
                    </p>
                  ) : null}
                  {detalle.observaciones ? (
                    <p className="text-sm text-muted-foreground">
                      Observaciones: {detalle.observaciones}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* CA-7: en pantalla chica cada ítem es una tarjeta apilada (D3); desde md: vuelve la tabla. */}
              <div>
                <ul className="space-y-3 md:hidden">
                  {detalle.items.map((item) => (
                    <li
                      key={`${item.productoId}-${item.producto}`}
                      className="rounded-md border border-border p-4"
                    >
                      <p className="font-medium text-foreground">{item.producto}</p>
                      <p className="text-sm text-muted-foreground">{item.proveedor}</p>
                      <dl className="mt-3 space-y-1.5 text-sm">
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Cantidad</dt>
                          <dd className="text-right">{item.cantidad}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Unitario</dt>
                          <dd className="text-right">{formatARS(item.precioUnitario)}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                          <dt className="text-muted-foreground">Subtotal</dt>
                          <dd className="text-right font-medium">{formatARS(item.subtotal)}</dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex items-center justify-between rounded-md border border-border bg-neutral-50 px-4 py-3 text-sm font-semibold md:hidden">
                  <span>Total</span>
                  <span>{formatARS(detalle.total)}</span>
                </div>

                <div className="hidden overflow-x-auto rounded-md border border-border md:block">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead className="bg-neutral-50 text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2">Producto</th>
                        <th className="px-3 py-2">Proveedor</th>
                        <th className="px-3 py-2">Cantidad</th>
                        <th className="px-3 py-2">Unitario</th>
                        <th className="px-3 py-2">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detalle.items.map((item) => (
                        <tr key={`${item.productoId}-${item.producto}`}>
                          <td className="px-3 py-2">{item.producto}</td>
                          <td className="px-3 py-2 text-muted-foreground">{item.proveedor}</td>
                          <td className="px-3 py-2">{item.cantidad}</td>
                          <td className="px-3 py-2">{formatARS(item.precioUnitario)}</td>
                          <td className="px-3 py-2">{formatARS(item.subtotal)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-border font-semibold">
                        <td className="px-3 py-2" colSpan={4}>
                          Total
                        </td>
                        <td className="px-3 py-2">{formatARS(detalle.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold">Historial</h3>
                <ul className="space-y-1">
                  {detalle.historial.map((fila, index) => (
                    <li key={`${fila.estado}-${fila.fecha}-${index}`} className="text-sm">
                      <span className="font-medium">{ETIQUETA_ESTADO[fila.estado]}</span>
                      <span className="text-muted-foreground"> · {formatearFecha(fila.fecha)}</span>
                      {fila.estadoAnterior ? (
                        <span className="text-muted-foreground">
                          {" "}
                          (desde {ETIQUETA_ESTADO[fila.estadoAnterior]})
                        </span>
                      ) : null}
                      {fila.nota ? <span className="text-muted-foreground"> — {fila.nota}</span> : null}
                      <span className="block break-all text-xs text-muted-foreground">
                        {fila.usuarioSub}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 border-t border-border pt-4">
                <h3 className="text-sm font-semibold">Cambiar estado</h3>
                {proximos.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Este pedido no admite más cambios de estado.
                  </p>
                ) : (
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="w-full max-w-xs space-y-1.5">
                      <label className="text-sm font-medium text-foreground" htmlFor="estado-nuevo">
                        Nuevo estado
                      </label>
                      <select
                        id="estado-nuevo"
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                        value={estadoNuevo}
                        disabled={cambiando}
                        onChange={(event) => setEstadoNuevo(event.target.value as Estado | "")}
                      >
                        <option value="">Elegí un estado</option>
                        {proximos.map((estado) => (
                          <option key={estado} value={estado}>
                            {ETIQUETA_ESTADO[estado]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="w-full max-w-sm space-y-1.5">
                      <label className="text-sm font-medium text-foreground" htmlFor="estado-nota">
                        Nota (opcional)
                      </label>
                      <input
                        id="estado-nota"
                        type="text"
                        maxLength={300}
                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                        value={nota}
                        disabled={cambiando}
                        onChange={(event) => setNota(event.target.value)}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="red"
                      loading={cambiando}
                      className="w-full sm:w-auto"
                      disabled={!estadoNuevo}
                      onClick={cambiarEstado}
                    >
                      Guardar estado
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        ) : null}

        <Alert
          alertText={alerta.message}
          action={alerta.show}
          handleCloseAlert={handleCloseAlert}
          type={alerta.type}
        />
      </div>
    </div>
  );
}

export default function AdminPedidosRoute() {
  return <AdminPedidosPage />;
}
