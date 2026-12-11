import React, { memo, useContext, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import ProductOverview from "@/app/components/ProductOverview";
import { ContextGlobal } from "@/contexts/global.context";
import { Dialog, Transition } from "@headlessui/react";
import {
  CheckIcon,
  PhotoIcon,
  ShoppingBagIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { cn } from "@/lib/utils";
import { formatARS, getCuotaDesdeText } from "@/lib/formatters";
import { getProductImageSrc, PRODUCT_IMAGE_FALLBACK } from "@/app/products/shared/productImage";

const ProductCard = ({ product }) => {
  const [show, setShow] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
  const [imageLoading, setImageLoading] = useState(true);
  const [productDetail, setProductDetail] = useState(null);
  // CA-2: confirmación breve visible al agregar al carrito.
  const [justAdded, setJustAdded] = useState(false);
  const { state, addCart, removeCart } = useContext(ContextGlobal);

  const computedImageSrc = useMemo(
    () => getProductImageSrc(product),
    [product]
  );

  const [imageSrc, setImageSrc] = useState(computedImageSrc);

  useEffect(() => {
    setImageSrc(computedImageSrc);
    setImageLoading(true);
  }, [computedImageSrc]);

  useEffect(() => {
    if (!justAdded) return undefined;
    const timeout = setTimeout(() => setJustAdded(false), 2500);
    return () => clearTimeout(timeout);
  }, [justAdded]);

  const handleImageError = () => {
    // Si falla el endpoint del proveedor, mostramos el placeholder local.
    setImageSrc((prev) => (prev === PRODUCT_IMAGE_FALLBACK ? prev : PRODUCT_IMAGE_FALLBACK));
    setImageLoading(false);
  };
  const canPreviewImage = imageSrc !== PRODUCT_IMAGE_FALLBACK;

  const isSelected = useMemo(() => {
    return state.productCart.some((prodCart) => prodCart.id === product.id);
  }, [product.id, state.productCart]);

  const cuotaDesde = useMemo(() => {
    return getCuotaDesdeText(product?.precioCuotas);
  }, [product?.precioCuotas]);

  const handleProductOverview = (p) => {
    setProductDetail(p);
    setShow(true);
  };
  function close(action) {
    setShow(action);
    if (!action) {
      setProductDetail(null);
    }
  }

  function openImagePreview() {
    if (!canPreviewImage) return;
    setImageLoading(true);
    setImagePreviewOpen(true);
  }

  function handleCart() {
    if (isSelected) {
      removeCart(product.id);
      setJustAdded(false);
    } else {
      addCart({ ...product, quantity: 1 });
      setJustAdded(true);
    }
  }

  return (
    <article
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-lg border bg-white shadow-sm transition",
        isSelected ? "border-red-200 ring-1 ring-red-200" : "border-border"
      )}
    >
      {/* CA-1: imagen más grande que los 64 px anteriores (ocupa el ancho de la tarjeta). */}
      <div
        className={cn(
          "relative flex aspect-[16/10] items-center justify-center border-b border-border p-3",
          isSelected ? "bg-red-50" : "bg-gradient-to-b from-neutral-50 to-white"
        )}
      >
        {canPreviewImage ? (
          <button
            type="button"
            className="group relative flex h-full w-full cursor-zoom-in items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            onClick={(e) => {
              e.stopPropagation();
              openImagePreview();
            }}
            aria-label={`Ampliar imagen de ${product?.producto || "producto"}`}
          >
            <Image
              src={imageSrc}
              alt={product?.producto ? `Imagen de ${product.producto}` : "Imagen del producto"}
              fill
              className="object-contain p-2"
              sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 300px"
              onLoad={() => setImageLoading(false)}
              onError={handleImageError}
            />
          </button>
        ) : (
          <div className="flex flex-col items-center gap-2 text-neutral-400">
            <PhotoIcon className="h-9 w-9" aria-hidden="true" />
            <span className="text-xs">Sin imagen disponible</span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        {/* CA-1: nombre legible, sin forzar todo en mayúsculas. */}
        <h3 className="line-clamp-3 text-sm font-semibold leading-snug text-foreground">
          {product?.producto}
        </h3>

        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Precio de contado
          </span>
          <span className="text-lg font-bold text-red-950">{formatARS(product?.precioEfectivo)}</span>
          <span className="text-sm font-semibold text-red-900">
            Cuotas desde <span className="font-normal text-muted-foreground">{cuotaDesde}</span>
          </span>
        </div>

        {justAdded ? (
          <p
            role="status"
            className="flex items-center gap-1.5 rounded-md bg-success/10 px-2.5 py-1.5 text-xs font-semibold text-success"
          >
            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Agregado al carrito
          </p>
        ) : null}

        <div className="mt-auto flex gap-2">
          <button
            type="button"
            className="inline-flex min-h-[40px] flex-1 items-center justify-center rounded-md border border-red-200 bg-white px-3 text-center text-[13px] font-semibold leading-tight text-red-900 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            onClick={() => handleProductOverview(product)}
          >
            Ver detalle
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-md border px-3 text-center text-[13px] font-semibold leading-tight transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600",
              isSelected
                ? "border-red-200 bg-white text-red-900 hover:bg-red-50"
                : "border-red-950 bg-red-950 text-white hover:bg-red-900"
            )}
            onClick={() => handleCart(product)}
            aria-pressed={isSelected}
            aria-label={isSelected ? "Quitar del carrito" : "Agregar al carrito"}
          >
            {isSelected ? (
              <>
                <CheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                En el carrito
              </>
            ) : (
              <>
                <ShoppingBagIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                Agregar al carrito
              </>
            )}
          </button>
        </div>
      </div>

      {productDetail != null ? (
        <ProductOverview action={show} close={close} product={productDetail} />
      ) : null}

      <Transition.Root show={imagePreviewOpen} as="div" className="contents">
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
              <Dialog.Panel className="relative w-full max-w-xl overflow-hidden rounded-xl border border-red-100 bg-white p-3 shadow-2xl">
                <button
                  type="button"
                  className="absolute right-3 top-3 rounded-md bg-white/90 p-1 text-neutral-700 transition hover:bg-red-50 hover:text-red-900"
                  onClick={() => setImagePreviewOpen(false)}
                >
                  <span className="sr-only">Cerrar vista ampliada</span>
                  <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                </button>
                <div className="relative h-[55vh] w-full">
                  <Image
                    src={imageSrc}
                    alt={product?.producto ? `Imagen ampliada de ${product.producto}` : "Imagen ampliada del producto"}
                    fill
                    className="object-contain"
                    sizes="(max-width: 768px) 95vw, 60vw"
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
    </article>
  );
};

export default memo(ProductCard);
