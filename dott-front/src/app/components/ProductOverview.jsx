"use client";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Dialog, Transition } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { ContextGlobal } from "@/contexts/global.context";
import { useCanAccessAdmin } from "@/hooks/useCanAccessAdmin";
import { formatARS, getCuotaDesdeText } from "@/lib/formatters";

export default function ProductOverview({ action, close, product }) {
  const [open, setOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const { state, addCart, removeCart } = useContext(ContextGlobal);
  const { canAccess: showAdminProductMeta } = useCanAccessAdmin();
  const isSelected = useMemo(
    () => state.productCart.some((prodCart) => prodCart.id === product?.id),
    [state.productCart, product?.id]
  );

  const cuotas = useMemo(() => {
    return Array.isArray(product?.precioCuotas) ? product.precioCuotas : [];
  }, [product?.precioCuotas]);

  const cuotaDesde = useMemo(() => {
    return getCuotaDesdeText(cuotas, { emptyText: "Sin cuotas disponibles" });
  }, [cuotas]);

  const descripcion = useMemo(() => {
    const raw = product?.descripcion;
    if (raw == null) return "";
    const s = String(raw).trim();
    return s;
  }, [product?.descripcion]);

  const atributos = useMemo(() => {
    const raw = product?.atributos;
    if (!Array.isArray(raw) || raw.length === 0) return [];
    return raw
      .map((item) => ({
        nombre: String(item?.nombre ?? "").trim(),
        valor: String(item?.valor ?? "").trim(),
      }))
      .filter((item) => item.nombre || item.valor);
  }, [product?.atributos]);

  const hasSpecs = Boolean(descripcion) || atributos.length > 0;

  const fallback = "/img/product-placeholder.svg";
  const galleryProviders = ["elit", "air"];

  const imageBase = useMemo(() => {
    const prov =
      typeof product?.proveedor === "string"
        ? product.proveedor.trim().toLowerCase()
        : "";
    const codigo =
      typeof product?.codigo === "string" ? product.codigo.trim() : "";
    if (prov && codigo && ["elit", "nb", "eikon", "mega", "air", "invid"].includes(prov)) {
      return {
        prov,
        codigo,
        primary: `/api/nest/imagenes/${encodeURIComponent(prov)}/${encodeURIComponent(codigo)}`,
        supportsGallery: galleryProviders.includes(prov),
      };
    }
    return { prov: "", codigo: "", primary: fallback, supportsGallery: false };
  }, [product?.proveedor, product?.codigo]);

  const computedImageSrc = imageBase.primary;
  const [imageSrc, setImageSrc] = useState(computedImageSrc);
  const [galleryUrls, setGalleryUrls] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setImageSrc(computedImageSrc);
    setImageLoading(true);
    setGalleryUrls([]);
    setSelectedIndex(0);
  }, [computedImageSrc]);

  useEffect(() => {
    if (!open || !imageBase.supportsGallery || !imageBase.prov || !imageBase.codigo) return;
    const controller = new AbortController();
    const metaUrl = `/api/nest/imagenes/${encodeURIComponent(imageBase.prov)}/${encodeURIComponent(imageBase.codigo)}/meta`;
    fetch(metaUrl, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const images = Array.isArray(data?.images) ? data.images : [];
        const urls = images
          .map((img) => {
            const idx = Number(img?.index ?? 0);
            return `/api/nest/imagenes/${encodeURIComponent(imageBase.prov)}/${encodeURIComponent(imageBase.codigo)}/${idx}`;
          })
          .filter(Boolean);
        if (urls.length > 1) setGalleryUrls(urls);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [open, imageBase.supportsGallery, imageBase.prov, imageBase.codigo]);

  const handleImageError = () => {
    // Si falla el endpoint del proveedor, mostramos el placeholder local.
    setImageSrc((prev) => (prev === fallback ? prev : fallback));
    setImageLoading(false);
  };
  const canPreviewImage = imageSrc !== fallback;

  useEffect(() => {
    const handleShow = () => {
      if (action) {
        setOpen(true);
      } else {
        setOpen(false);
      }
    };
    handleShow();
  }, [action]);

  useEffect(() => {
    if (!open) {
      setImagePreviewOpen(false);
    }
  }, [open]);

  /** Solo avisar al padre al cerrar (true → false), no en el montaje con open inicial false. */
  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !open) {
      close(false);
    }
    wasOpenRef.current = open;
  }, [open, close]);

  function handleCart() {
    if (isSelected) {
      removeCart(product.id);
    } else {
      addCart({ ...product, quantity: 1 });
    }
  }

  // CA-14: foco visible con teclado y alto cómodo para el dedo (≈40 px).
  const focusRing =
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2";
  const cartButtonLabel = isSelected ? "Quitar del carrito" : "Agregar al carrito";

  return (
    <Transition.Root show={open} as="div" className="contents">
      <Dialog as="div" className="relative z-50" onClose={setOpen}>
        <Transition.Child
          as="div"
          className="contents"
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-neutral-900/60 transition-opacity" aria-hidden="true" />
        </Transition.Child>

        <div className="fixed inset-0 z-50 w-screen overflow-y-auto">
          <div className="flex min-h-full items-stretch justify-center text-center md:items-center md:px-2 lg:px-4">
            <Transition.Child
              as="div"
              className="contents"
              enter="ease-out duration-300"
              enterFrom="opacity-0 translate-y-4 md:translate-y-0 md:scale-95"
              enterTo="opacity-100 translate-y-0 md:scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 translate-y-0 md:scale-100"
              leaveTo="opacity-0 translate-y-4 md:translate-y-0 md:scale-95"
            >
              {/* CA-6: `transform` solo en escritorio. En móvil, un ancestro con transform pasa a ser el bloque contenedor de los descendientes `fixed`, y la barra inferior dejaría de anclarse al pie del viewport. */}
              <Dialog.Panel className="flex w-full text-left text-base transition md:transform md:my-8 md:max-w-3xl md:px-4 lg:max-w-5xl">
                <div className="relative flex w-full flex-col overflow-hidden rounded-xl border border-red-100 bg-white shadow-2xl">
                  <button
                    type="button"
                    className={`absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-md text-neutral-500 transition hover:bg-red-50 hover:text-red-900 ${focusRing}`}
                    onClick={() => setOpen(false)}
                  >
                    <span className="sr-only">Cerrar</span>
                    <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                  </button>

                  {/* pb-24 deja libre la barra inferior fija del teléfono (CA-6); en escritorio vuelve a pb-6 */}
                  <div className="w-full px-5 pb-24 pt-7 sm:px-7 md:pb-6">
                    <div className="border-b border-red-100 pb-4 pr-10">
                      <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Detalle del producto</p>
                      <h3 className="mt-1 text-xl font-semibold text-neutral-900">{product?.producto || "Producto"}</h3>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-full bg-red-100 px-2.5 py-1 font-medium text-red-900">
                          {product?.categoria || "Sin categoria"}
                        </span>
                        {showAdminProductMeta ? (
                          <span className="rounded-full border border-red-200 bg-white px-2.5 py-1 font-medium text-red-900">
                            Proveedor: {product?.proveedor?.toUpperCase() || "-"}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* CA-6: en escritorio dos columnas (media a la izquierda, info a la derecha) */}
                    <div className="mt-5 flex flex-col gap-5 md:flex-row md:items-start md:gap-7">
                      {/* reemplaza el bloque de imagen 144 px + galería */}
                      <div className="flex flex-col gap-3 md:sticky md:top-4 md:w-[42%] md:shrink-0">
                        <button
                          type="button"
                          className={`relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-red-100 bg-gradient-to-b from-neutral-50 to-white p-4 ${
                            canPreviewImage
                              ? `cursor-zoom-in ${focusRing}`
                              : "cursor-default"
                          }`}
                          onClick={() => {
                            if (canPreviewImage) {
                              setImagePreviewOpen(true);
                            }
                          }}
                          aria-label={canPreviewImage ? "Ampliar imagen del producto" : "Imagen no disponible"}
                          disabled={!canPreviewImage}
                        >
                          <Image
                            src={imageSrc}
                            alt={product?.producto ? `Imagen de ${product.producto}` : "Imagen del producto"}
                            fill
                            className="object-contain p-4"
                            sizes="(max-width: 768px) 90vw, 430px"
                            onLoad={() => setImageLoading(false)}
                            onError={handleImageError}
                          />
                          {imageLoading ? (
                            <span className="absolute inset-0 z-10 flex items-center justify-center bg-white/80">
                              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-red-400 border-r-transparent" />
                            </span>
                          ) : null}
                        </button>

                        {galleryUrls.length > 1 ? (
                          <div className="flex max-w-full flex-wrap gap-2.5">
                            {galleryUrls.map((url, idx) => (
                              <button
                                key={url}
                                type="button"
                                className={`relative h-16 w-16 overflow-hidden rounded-md border-2 bg-white p-1.5 ${
                                  selectedIndex === idx
                                    ? "border-red-700 ring-1 ring-red-700"
                                    : "border-red-100"
                                } ${focusRing}`}
                                onClick={() => {
                                  setSelectedIndex(idx);
                                  setImageSrc(url);
                                  setImageLoading(true);
                                }}
                                aria-label={`Ver imagen ${idx + 1}`}
                              >
                                <Image
                                  src={url}
                                  alt=""
                                  fill
                                  className="object-contain"
                                  sizes="64px"
                                />
                              </button>
                            ))}
                          </div>
                        ) : null}

                        {canPreviewImage ? (
                          <p className="text-xs text-neutral-500">Tocá la imagen para ampliar (zoom).</p>
                        ) : (
                          <p className="text-xs text-neutral-600">Sin imagen disponible.</p>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="rounded-lg border border-red-100 bg-red-50 p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Precio contado</p>
                            <p className="mt-1 text-2xl font-bold text-red-950">{formatARS(product?.precioEfectivo)}</p>
                          </div>
                          <div className="rounded-lg border border-red-100 bg-white p-4">
                            <p className="text-xs font-semibold uppercase tracking-wide text-red-700">Cuotas desde</p>
                            <p className="mt-1 text-lg font-semibold text-neutral-900">{cuotaDesde}</p>
                          </div>
                        </div>

                        {/* CA-7: planes de cuotas en grilla compacta; D13: "Agregar al carrito" al pie de las cuotas en escritorio */}
                        <div className="mt-4 rounded-lg border border-red-100 bg-white p-4">
                          <p className="text-sm font-semibold text-neutral-900">Planes de cuotas</p>
                          {cuotas.length === 0 ? (
                            <p className="mt-2 text-sm text-neutral-600">Este producto no tiene planes de cuotas disponibles.</p>
                          ) : (
                            <ul role="list" className="mt-3 grid gap-2 sm:grid-cols-2">
                              {cuotas.map((datoCuota, idx) => {
                                const cantidadCuotas = Number(datoCuota.CantidadCuotas) || 0;
                                const total = Number(datoCuota.Total) || 0;
                                const porCuota = cantidadCuotas > 0 ? Math.round(total / cantidadCuotas) : total;
                                const planLabel =
                                  datoCuota.planLabel ||
                                  (cantidadCuotas > 0 ? `${cantidadCuotas} cuotas` : "Plan");

                                return (
                                  <li
                                    key={datoCuota.planKey || `${cantidadCuotas}-${idx}`}
                                    className="flex items-center justify-between gap-2 rounded-md border border-red-100 bg-red-50 px-3 py-2"
                                  >
                                    <span className="text-sm font-semibold text-red-900">{planLabel}</span>
                                    <span className="text-sm font-semibold text-red-950">{formatARS(porCuota)}</span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          <div className="mt-4 hidden gap-2 md:flex">
                            <button
                              type="button"
                              className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md border border-red-200 bg-white px-4 text-sm font-medium text-red-900 transition hover:bg-red-50 ${focusRing}`}
                              onClick={() => setOpen(false)}
                            >
                              Cerrar
                            </button>
                            <button
                              type="button"
                              className={`inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md bg-red-950 px-4 text-sm font-medium text-white transition hover:bg-red-900 ${focusRing}`}
                              onClick={handleCart}
                            >
                              {cartButtonLabel}
                            </button>
                          </div>
                        </div>

                        {hasSpecs ? (
                          <div className="mt-4 rounded-lg border border-red-100 bg-white p-4">
                            <p className="text-sm font-semibold text-neutral-900">Descripción y atributos</p>
                            {descripcion ? (
                              <p className="mt-2 whitespace-pre-line text-sm text-neutral-700">{descripcion}</p>
                            ) : null}
                            {atributos.length > 0 ? (
                              /* CA-7: atributos en tabla */
                              <table className={`w-full border-collapse text-sm ${descripcion ? "mt-3" : "mt-2"}`}>
                                <tbody>
                                  {atributos.map((attr, idx) => (
                                    <tr
                                      key={`${attr.nombre}-${idx}`}
                                      className="border-b border-neutral-200 last:border-0"
                                    >
                                      <th
                                        scope="row"
                                        className="w-[38%] bg-neutral-100 px-3 py-2 text-left align-top text-xs font-semibold uppercase tracking-wide text-red-800"
                                      >
                                        {attr.nombre || "Atributo"}
                                      </th>
                                      <td className="px-3 py-2 align-top text-neutral-800">{attr.valor || "—"}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* CA-6: barra inferior fija al pie del viewport en teléfono (position:fixed, anclada a la ventana porque el panel no lleva `transform` en móvil). `pb-24` del contenido le deja lugar. */}
                  <div className="fixed inset-x-0 bottom-0 z-[60] flex items-center gap-3 border-t border-red-200 bg-white px-5 py-3 shadow-[0_-6px_14px_-8px_rgba(15,23,42,0.25)] md:hidden">
                    <div className="flex flex-col">
                      <b className="text-lg font-bold text-red-950">{formatARS(product?.precioEfectivo)}</b>
                      <span className="text-xs text-neutral-500">{cuotaDesde}</span>
                    </div>
                    <button
                      type="button"
                      className={`ml-auto inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md bg-red-950 px-4 text-sm font-semibold text-white transition hover:bg-red-900 ${focusRing}`}
                      onClick={handleCart}
                    >
                      {cartButtonLabel}
                    </button>
                  </div>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>

      <Transition.Root show={imagePreviewOpen} as="div" className="contents">
        {/* z-[70]: por encima del detalle (z-50) y de la navbar (z-30) */}
        <Dialog as="div" className="relative z-[70]" onClose={setImagePreviewOpen}>
          <Transition.Child
            as="div"
            className="contents"
            enter="ease-out duration-200"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-150"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 z-[70] bg-neutral-900/80" aria-hidden="true" />
          </Transition.Child>
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <Transition.Child
              as="div"
              className="contents"
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="relative w-full max-w-2xl overflow-hidden rounded-xl border border-red-100 bg-white p-3 shadow-2xl">
                <button
                  type="button"
                  className={`absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-md bg-white/90 text-neutral-700 transition hover:bg-red-50 hover:text-red-900 ${focusRing}`}
                  onClick={() => setImagePreviewOpen(false)}
                >
                  <span className="sr-only">Cerrar vista ampliada</span>
                  <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                </button>
                <div className="relative h-[60vh] w-full">
                  <Image
                    src={imageSrc}
                    alt={product?.producto ? `Imagen ampliada de ${product.producto}` : "Imagen ampliada del producto"}
                    fill
                    className="object-contain"
                    sizes="(max-width: 768px) 95vw, 70vw"
                    onLoad={() => setImageLoading(false)}
                    onError={handleImageError}
                  />
                  {imageLoading ? (
                    <span className="absolute inset-0 z-10 flex items-center justify-center bg-white/70">
                      <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-red-500 border-r-transparent" />
                    </span>
                  ) : null}
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>
    </Transition.Root>
  );
}
