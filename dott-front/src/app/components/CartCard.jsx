import React, { useContext, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { ContextGlobal } from "@/contexts/global.context";
import { getProductImageSrc, PRODUCT_IMAGE_PLACEHOLDER } from "@/lib/product-image";
import Quantity from "./Quantity";

/**
 * Ítem del carrito: miniatura, nombre, cantidad, total y "Quitar" (CA-8).
 * La cantidad se sigue actualizando desde `useEffect` (comportamiento actual, EPICA).
 */
const CartCard = ({ product }) => {
  const { state, removeCart, updateCart } = useContext(ContextGlobal);
  const [cantidad, setCantidad] = useState(product?.quantity ?? 1);

  const computedImageSrc = useMemo(() => getProductImageSrc(product), [product]);
  const [imageSrc, setImageSrc] = useState(computedImageSrc);

  useEffect(() => {
    setImageSrc(computedImageSrc);
  }, [computedImageSrc]);

  function handleRemove() {
    if (state.productCart.some((prodCart) => prodCart.id === product.id)) {
      removeCart(product.id);
    }
  }

  function handleCantidad(value) {
    setCantidad(value);
  }

  // Se mantiene el comportamiento actual: el ítem se actualiza desde un efecto.
  useEffect(() => {
    updateCart(product.id, cantidad);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cantidad]);

  const totalProducto = (product?.precioEfectivo ?? 0) * (product?.quantity ?? 0);

  return (
    <div className="flex gap-3 py-4">
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md border border-border bg-white p-1">
        <Image
          src={imageSrc}
          alt={product?.producto ? `Imagen de ${product.producto}` : "Imagen del producto"}
          fill
          className="object-contain"
          sizes="56px"
          onError={() =>
            setImageSrc((prev) =>
              prev === computedImageSrc ? PRODUCT_IMAGE_PLACEHOLDER : prev
            )
          }
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="break-words text-sm font-semibold leading-5 text-neutral-900">
          {product?.producto}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Quantity handleQuantity={handleCantidad} quantity={product?.quantity} />

          <div className="ml-auto flex items-center gap-3">
            <div className="min-w-0 text-right">
              <p className="text-[11px] uppercase tracking-wide text-neutral-500">Total</p>
              <p className="text-sm font-semibold text-neutral-900">
                ${new Intl.NumberFormat("es-AR").format(totalProducto)}
              </p>
            </div>
            <button
              type="button"
              className="shrink-0 rounded px-1 text-xs font-medium text-red-600 hover:text-red-500 hover:underline focus:outline-none focus:ring-2 focus:ring-red-400"
              onClick={handleRemove}
            >
              Quitar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartCard;
