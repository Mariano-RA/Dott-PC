"use client";

import { Fragment, Suspense, useState, useEffect, useRef, useCallback } from "react";
import { Transition } from "@headlessui/react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  ExclamationTriangleIcon,
  ShoppingCartIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import CartCard from "./CartCard";
import Alert from "./Alert";
import { useCartData } from "./hooks/useCartData";
import { api } from "@/constants/routes";

export interface CartProps {
  action: boolean;
  handleCloseCart: (open: boolean) => void;
}

/** Fila en solo lectura de un dato del perfil (D14). */
function ClientRow({ label, value }: { label: string; value?: string }) {
  const texto = String(value ?? "").trim();
  return (
    <div className="flex items-center justify-between gap-3 border-b border-neutral-200 py-1.5 text-sm last:border-b-0">
      <dt className="text-neutral-500">{label}</dt>
      <dd className={texto ? "font-semibold text-neutral-900" : "text-neutral-400"}>
        {texto || "Sin cargar"}
      </dd>
    </div>
  );
}

/**
 * CA-2 / D4: el carrito vive en la Navbar, que no se desmonta al navegar, así que
 * se cierra solo cuando cambia la ruta o la búsqueda. `useSearchParams` obliga a
 * envolverlo en Suspense para no forzar render dinámico en páginas estáticas.
 */
function CartRouteWatcher({ onNavigate }: { onNavigate: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString() ?? "";
  const onNavigateRef = useRef(onNavigate);
  const isFirstRender = useRef(true);

  useEffect(() => {
    onNavigateRef.current = onNavigate;
  }, [onNavigate]);

  useEffect(() => {
    // El primer render solo monta: todavía no hubo navegación.
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    onNavigateRef.current();
  }, [pathname, search]);

  return null;
}

export default function Cart({ action, handleCloseCart }: CartProps) {
  const [open, setOpen] = useState(false);
  // D5: pestaña activa del carrito en móvil (< 640 px). Desde `sm` no se usa.
  const [activeTab, setActiveTab] = useState<"productos" | "datos">("productos");
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const {
    productCart,
    totalCart,
    displayPlans,
    perfil,
    perfilCompleto,
    perfilCargando,
    modalidad,
    setModalidad,
    direcciones,
    direccionId,
    setDireccionId,
    sending,
    isAuthenticated,
    isLoadingUser,
    alerta,
    handleCloseAlert,
    handlePresupuesto,
  } = useCartData(open);

  const closeCart = useCallback(() => {
    setOpen(false);
    handleCloseCart(false);
  }, [handleCloseCart]);

  // D14/D16: a dónde volver tras el login (conserva el carrito en localStorage).
  const [returnTo, setReturnTo] = useState("");
  useEffect(() => {
    setReturnTo(`${window.location.pathname}${window.location.search}`);
  }, []);
  const returnToParam = encodeURIComponent(returnTo);
  const loginUrl = `${api.auth.login}?returnTo=${returnToParam}`;
  // Auth0 (SDK v4) reenvía `screen_hint` en la URL de autorización: abre el registro sin tocar la configuración.
  const signupUrl = `${api.auth.login}?screen_hint=signup&returnTo=${returnToParam}`;

  const enviarDeshabilitado =
    sending || isLoadingUser || !isAuthenticated || !perfilCompleto;

  useEffect(() => {
    if (action) {
      setOpen(true);
      // Cada apertura arranca en "Productos".
      setActiveTab("productos");
    }
  }, [action]);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeCart();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [open, closeCart]);

  useEffect(() => {
    if (open) closeButtonRef.current?.focus();
  }, [open]);

  const hasProducts = Boolean(productCart?.length);

  // CA-3: en móvil, la pestaña activa define qué se ve; desde `sm` se muestra todo.
  const tabClass = (tab: "productos" | "datos") =>
    [
      "flex min-h-[44px] flex-1 items-center justify-center gap-1 border-b-2 px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-600",
      activeTab === tab
        ? "border-red-950 text-red-950"
        : "border-transparent text-neutral-500 hover:text-red-900",
    ].join(" ");

  return (
    <>
      <Transition.Root show={open} as={Fragment}>
        <div className="relative z-20" role="dialog" aria-modal="true" aria-label="Carrito de compras">
          {/* CA-1 / D3: fondo y panel con la misma duración (~200 ms), sincronizados. */}
          <Transition.Child
            as="div"
            className="fixed inset-0 bg-neutral-900/60 transition-opacity"
            enter="ease-out duration-200"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
            onClick={closeCart}
          />

          <div className="fixed inset-x-0 bottom-0 top-16 overflow-hidden">
            <div className="absolute inset-0 overflow-hidden">
              <div className="pointer-events-none absolute inset-y-0 right-0 flex h-full max-w-full pl-0 sm:pl-10">
                <Transition.Child
                  as="div"
                  className="pointer-events-auto flex h-full w-screen max-w-none flex-col sm:max-w-lg"
                  enter="transform transition ease-in-out duration-200"
                  enterFrom="translate-x-full"
                  enterTo="translate-x-0"
                  leave="transform transition ease-in-out duration-200"
                  leaveFrom="translate-x-0"
                  leaveTo="translate-x-full"
                >
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-l border-red-100 bg-white shadow-2xl">
                    <div className="flex shrink-0 items-start justify-between border-b border-red-100 px-4 py-4 sm:px-6">
                      <h2 className="text-lg font-semibold text-neutral-900">
                        Carrito ({productCart?.length ?? 0})
                      </h2>
                      <div className="ml-3 flex h-7 items-center">
                        <button
                          ref={closeButtonRef}
                          type="button"
                          className="relative -m-2 rounded-md p-2 text-neutral-500 hover:bg-red-50 hover:text-red-900"
                          onClick={closeCart}
                        >
                          <span className="absolute -inset-0.5" />
                          <span className="sr-only">Cerrar carrito</span>
                          <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {hasProducts ? (
                      <>
                        {/* CA-3 / D5: pestañas solo por debajo de 640 px y con productos. */}
                        <div
                          role="tablist"
                          aria-label="Secciones del carrito"
                          className="flex shrink-0 border-b border-red-100 sm:hidden"
                        >
                          <button
                            type="button"
                            role="tab"
                            id="cart-tab-productos"
                            aria-selected={activeTab === "productos"}
                            aria-controls="cart-panel-productos"
                            onClick={() => setActiveTab("productos")}
                            className={tabClass("productos")}
                          >
                            Productos
                          </button>
                          <button
                            type="button"
                            role="tab"
                            id="cart-tab-datos"
                            aria-selected={activeTab === "datos"}
                            aria-controls="cart-panel-datos"
                            onClick={() => setActiveTab("datos")}
                            className={tabClass("datos")}
                          >
                            Datos y envío
                          </button>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                          {/* CA-3: pestaña "Productos" (lista y subtotal). */}
                          <div
                            role="tabpanel"
                            id="cart-panel-productos"
                            aria-labelledby="cart-tab-productos"
                            className={activeTab === "productos" ? "block" : "hidden sm:block"}
                          >
                            <ul role="list" className="divide-y divide-neutral-200">
                              {productCart.map((product) => (
                                <li key={product.id}>
                                  <CartCard product={product} />
                                </li>
                              ))}
                            </ul>
                          </div>

                          {/* CA-3: pestaña "Datos y envío" (datos, cuotas, entrega). */}
                          <div
                            role="tabpanel"
                            id="cart-panel-datos"
                            aria-labelledby="cart-tab-datos"
                            className={activeTab === "datos" ? "block" : "hidden sm:block"}
                          >
                            <details className="mt-4 rounded-md border border-neutral-200 bg-neutral-50 open:pb-1 sm:mt-0">
                              <summary className="cursor-pointer list-none px-3 py-2 text-sm font-semibold text-neutral-900 marker:content-none [&::-webkit-details-marker]:hidden">
                                <span className="flex items-center justify-between gap-2">
                                  <span>Valor en cuotas</span>
                                  <span className="text-xs font-medium text-neutral-500">Ver planes</span>
                                </span>
                              </summary>
                              <div className="max-h-36 overflow-y-auto px-3 pb-2">
                                <p className="text-xs text-neutral-500">Referencia (misma fórmula que la calculadora)</p>
                                {displayPlans.map((plan) => (
                                  <div
                                    className="mt-2 flex items-center justify-end gap-2"
                                    key={plan.planKey || plan.label}
                                  >
                                    <p className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-900">
                                      {plan.cuotas > 0
                                        ? `${plan.label || `${plan.cuotas} cuotas`} de:`
                                        : `${plan.label}:`}
                                    </p>
                                    <p className="flex-grow text-right text-sm text-neutral-700">
                                      ${new Intl.NumberFormat("es-AR").format(plan.cuotas > 0 ? plan.porCuota : plan.total)}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </details>
                            <p className="mt-3 text-xs text-neutral-600">Gastos de envío calculados al pagar.</p>

                            {isLoadingUser ? (
                              <p className="mt-3 text-xs text-neutral-500">Cargando tus datos…</p>
                            ) : !isAuthenticated ? (
                              <div className="mt-3 rounded-md border border-neutral-200 bg-neutral-50 p-3">
                                <p className="text-sm text-neutral-700">
                                  <span className="font-semibold">
                                    Iniciá sesión o registrate para continuar.
                                  </span>{" "}
                                  Tu carrito se conserva.
                                </p>
                                <div className="mt-2 flex gap-2">
                                  <a
                                    href={loginUrl}
                                    className="flex min-h-[40px] flex-1 items-center justify-center rounded-md bg-red-950 px-3 py-2 text-sm font-medium text-white hover:bg-red-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
                                  >
                                    Iniciar sesión
                                  </a>
                                  <a
                                    href={signupUrl}
                                    className="flex min-h-[40px] flex-1 items-center justify-center rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-900 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
                                  >
                                    Registrarme
                                  </a>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-3">
                                <p className="text-sm font-semibold text-neutral-900">Tus datos</p>
                                <dl className="mt-1">
                                  <ClientRow label="Nombre" value={perfil?.nombre} />
                                  <ClientRow label="Apellido" value={perfil?.apellido} />
                                  <ClientRow label="Teléfono" value={perfil?.telefono} />
                                </dl>
                                <a
                                  href="/cuenta?tab=datos"
                                  className="mt-1 inline-block text-sm font-medium text-red-700 hover:text-red-600"
                                >
                                  Editar en Mi cuenta
                                </a>
                                {!perfilCompleto && !perfilCargando ? (
                                  <div className="mt-3 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                                    <ExclamationTriangleIcon
                                      className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      Completá tu perfil en{" "}
                                      <a
                                        href="/cuenta?tab=datos"
                                        className="font-medium underline"
                                      >
                                        Mi cuenta
                                      </a>{" "}
                                      para enviar el pedido.
                                    </span>
                                  </div>
                                ) : null}
                              </div>
                            )}

                            <div className="mt-4 space-y-2">
                              <p className="text-sm font-medium text-neutral-800">Entrega</p>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setModalidad("RETIRO")}
                                  aria-pressed={modalidad === "RETIRO"}
                                  className={
                                    modalidad === "RETIRO"
                                      ? "rounded-md border border-red-950 bg-red-50 px-3 py-2 text-sm font-medium text-red-950"
                                      : "rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:border-red-300"
                                  }
                                >
                                  Retiro en el local
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setModalidad("ENVIO")}
                                  aria-pressed={modalidad === "ENVIO"}
                                  className={
                                    modalidad === "ENVIO"
                                      ? "rounded-md border border-red-950 bg-red-50 px-3 py-2 text-sm font-medium text-red-950"
                                      : "rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:border-red-300"
                                  }
                                >
                                  Envío a domicilio
                                </button>
                              </div>

                              {modalidad === "ENVIO" ? (
                                direcciones.length > 0 ? (
                                  <select
                                    aria-label="Dirección de envío"
                                    className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-red-950 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
                                    value={direccionId ?? ""}
                                    onChange={(e) =>
                                      setDireccionId(e.target.value ? Number(e.target.value) : null)
                                    }
                                  >
                                    <option value="">Elegí una dirección</option>
                                    {direcciones.map((direccion) => (
                                      <option key={direccion.id} value={direccion.id}>
                                        {direccion.alias} — {direccion.calle} {direccion.numero},{" "}
                                        {direccion.ciudad}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <p className="text-xs text-neutral-600">
                                    No tenés direcciones cargadas.{" "}
                                    <a
                                      href="/cuenta?tab=direcciones"
                                      className="font-medium text-red-700 hover:text-red-600"
                                    >
                                      Agregá una en Mi cuenta
                                    </a>{" "}
                                    o elegí Retiro.
                                  </p>
                                )
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* CA-3 / D12: pie fijo (subtotal + "Enviar pedido") visible en ambos anchos y pestañas. */}
                        <div className="shrink-0 border-t border-red-100 bg-white px-4 py-4 sm:px-6">
                          <div className="mb-3 flex justify-between text-base font-semibold text-neutral-900">
                            <p>Subtotal</p>
                            <p>${new Intl.NumberFormat("es-AR").format(totalCart)}</p>
                          </div>
                          <button
                            type="button"
                            disabled={enviarDeshabilitado}
                            className="flex min-h-[48px] w-full items-center justify-center rounded-md border border-transparent bg-red-950 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-red-900 disabled:cursor-not-allowed disabled:opacity-60"
                            onClick={handlePresupuesto}
                          >
                            {sending ? "Creando pedido…" : "Enviar pedido"}
                          </button>
                          <div className="mt-3 flex justify-center text-center text-sm text-neutral-600">
                            <p>
                              o
                              <button
                                type="button"
                                className="ms-1 font-medium text-red-700 hover:text-red-600"
                                onClick={closeCart}
                              >
                                Continuar comprando
                                <span aria-hidden="true"> &rarr;</span>
                              </button>
                            </p>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
                        <div className="flex flex-col items-center gap-3 rounded-xl border border-red-100 bg-gradient-to-b from-red-50 to-white p-8 text-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-red-700">
                            <ShoppingCartIcon className="h-6 w-6" aria-hidden="true" />
                          </span>
                          <p className="text-base font-semibold text-red-950">
                            Tu carrito está vacío
                          </p>
                          <p className="text-sm text-neutral-600">
                            Agregá productos para ver el resumen y enviar tu pedido.
                          </p>
                          <button
                            type="button"
                            onClick={closeCart}
                            className="mt-1 inline-flex min-h-[40px] items-center justify-center rounded-md bg-red-950 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-900 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2"
                          >
                            Seguir comprando
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </Transition.Child>
              </div>
            </div>
          </div>
        </div>
      </Transition.Root>
      <Suspense fallback={null}>
        <CartRouteWatcher onNavigate={closeCart} />
      </Suspense>
      <Alert
        alertText={alerta.message}
        action={alerta.show}
        handleCloseAlert={handleCloseAlert}
        type={alerta.type}
      />
    </>
  );
}
