import React, { memo, useContext, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import ProductOverview from "@/app/components/ProductOverview";
import { ContextGlobal } from "@/contexts/global.context";
import { PhotoIcon } from "@heroicons/react/24/outline";
import { cn } from "@/lib/utils";
import { useCanAccessAdmin } from "@/hooks/useCanAccessAdmin";
import { formatARS, getCuotaDesdeText } from "@/lib/formatters";
import { getProductImageSrc, PRODUCT_IMAGE_FALLBACK } from "@/app/products/shared/productImage";

// CA-3: miniatura de imagen compartida por la fila de tabla y la lista apilada.
const ProductThumbnail = memo(function ProductThumbnail({ product, className }) {
  const initialSrc = useMemo(
    () => getProductImageSrc(product),
    [product]
  );
  const [src, setSrc] = useState(initialSrc);

  useEffect(() => {
    setSrc(initialSrc);
  }, [initialSrc]);

  const hasImage = src !== PRODUCT_IMAGE_FALLBACK;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-white p-1",
        className
      )}
    >
      {hasImage ? (
        <Image
          src={src}
          alt={product?.producto ? `Imagen de ${product.producto}` : "Imagen del producto"}
          width={64}
          height={64}
          className="h-full w-full object-contain"
          sizes="56px"
          onError={() => setSrc(PRODUCT_IMAGE_FALLBACK)}
        />
      ) : (
        <PhotoIcon className="h-6 w-6 text-neutral-300" aria-hidden="true" />
      )}
    </div>
  );
});

// CA-14: botones con alto cómodo para el dedo (~40 px) y texto visible.
const detailButtonClass =
  "inline-flex min-h-[40px] items-center justify-center rounded-md border border-red-200 bg-white px-3 text-center text-[13px] font-semibold leading-tight text-red-900 transition hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600";
const cartButtonBase =
  "inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-md border px-3 text-center text-[13px] font-semibold leading-tight transition focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600";

function cartButtonStateClass(isSelected) {
  return isSelected
    ? "border-red-200 bg-white text-red-900 hover:bg-red-50"
    : "border-red-950 bg-red-950 text-white hover:bg-red-900";
}

const ProductTableRow = memo(function ProductTableRow({
  product,
  isAdmin,
  isSelected,
  onProductOverview,
  onCart,
}) {
  return (
    <tr className="border-b border-border hover:bg-neutral-50">
      <td className="px-3 py-3">
        <ProductThumbnail product={product} className="h-[52px] w-[52px]" />
      </td>
      <td className="px-3 py-3 text-left text-sm font-semibold text-foreground">{product?.producto}</td>
      <td className="px-3 py-3 text-sm font-bold text-red-950">{formatARS(product?.precioEfectivo)}</td>
      <td className="px-3 py-3 text-sm text-muted-foreground">{getCuotaDesdeText(product?.precioCuotas)}</td>
      {isAdmin ? <td className="px-3 py-3 text-sm uppercase text-muted-foreground">{product?.proveedor}</td> : null}
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <button type="button" className={detailButtonClass} onClick={() => onProductOverview(product)}>
            Ver detalle
          </button>
          <button
            type="button"
            className={cn(cartButtonBase, cartButtonStateClass(isSelected))}
            onClick={() => onCart(product)}
            aria-pressed={isSelected}
            aria-label={isSelected ? "Quitar del carrito" : "Agregar al carrito"}
          >
            {isSelected ? "En el carrito" : "Agregar al carrito"}
          </button>
        </div>
      </td>
    </tr>
  );
});

const TableProducts = ({ products }) => {
  const [show, setShow] = useState(false);
  const [productDetail, setProductDetail] = useState({});
  const { state, addCart, removeCart } = useContext(ContextGlobal);
  const { canAccess: isAdmin } = useCanAccessAdmin();
  const selectedProductIds = useMemo(() => new Set(state.productCart.map((product) => product.id)), [state.productCart]);

  const handleProductOverview = (product) => {
    setProductDetail(product);
    setShow(true);
  };
  function close(action) {
    setShow(action);
  }

  function isSelected(product) {
    return selectedProductIds.has(product.id);
  }

  function handleCart(product) {
    if (isSelected(product)) {
      removeCart(product.id);
    } else {
      addCart({ ...product, quantity: 1 });
    }
  }

  return (
    <div className="w-full">
      {/* CA-3: a 360 px la tabla se apila en una lista con miniatura, sin scroll horizontal. */}
      <div className="sm:hidden">
        <ul className="divide-y divide-border">
          {products.map((product) => (
            <li key={`mobile-${product.id}`} className="py-3">
              <div className="flex gap-3">
                <ProductThumbnail product={product} className="h-14 w-14" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-semibold text-foreground">{product?.producto}</p>
                  <p className="text-base font-bold text-red-950">{formatARS(product?.precioEfectivo)}</p>
                  <p className="text-xs text-muted-foreground">Cuotas desde: {getCuotaDesdeText(product?.precioCuotas)}</p>
                  {isAdmin ? <p className="text-xs uppercase text-muted-foreground">{product?.proveedor}</p> : null}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className={detailButtonClass} onClick={() => handleProductOverview(product)}>
                      Ver detalle
                    </button>
                    <button
                      type="button"
                      className={cn(cartButtonBase, cartButtonStateClass(isSelected(product)))}
                      onClick={() => handleCart(product)}
                      aria-pressed={isSelected(product)}
                      aria-label={isSelected(product) ? "Quitar del carrito" : "Agregar al carrito"}
                    >
                      {isSelected(product) ? "En el carrito" : "Agregar al carrito"}
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="hidden w-full overflow-x-auto sm:block">
        <table className="w-full min-w-[860px] table-auto" role="table" aria-label="Tabla de productos">
          <thead>
            <tr className="border-b border-border bg-neutral-100 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-3 py-3">Imagen</th>
              <th className="px-3 py-3">Nombre</th>
              <th className="px-3 py-3">Precio</th>
              <th className="px-3 py-3">Cuotas desde</th>
              {isAdmin ? <th className="px-3 py-3">Proveedor</th> : null}
              <th className="px-3 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <ProductTableRow
                key={product.id}
                product={product}
                isAdmin={isAdmin}
                isSelected={isSelected(product)}
                onProductOverview={handleProductOverview}
                onCart={handleCart}
              />
            ))}
          </tbody>
        </table>
      </div>
      {productDetail ? <ProductOverview action={show} close={close} product={productDetail} /> : null}
    </div>
  );
};

export default memo(TableProducts);
