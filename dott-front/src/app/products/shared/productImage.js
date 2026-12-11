// Fuente de imagen del producto (D9): sale de /api/nest/imagenes/<proveedor>/<codigo>
// con el placeholder local como respaldo. Lógica extraída de ProductCard para
// reutilizarla en la tarjeta y en la miniatura de la tabla sin duplicarla.
export const PRODUCT_IMAGE_FALLBACK = "/img/product-placeholder.svg";

const PROVIDERS_WITH_IMAGE = ["elit", "nb", "eikon", "mega", "air", "invid"];

export function getProductImageSrc(product) {
  const prov =
    typeof product?.proveedor === "string" ? product.proveedor.trim().toLowerCase() : "";
  const codigo = typeof product?.codigo === "string" ? product.codigo.trim() : "";
  if (prov && codigo && PROVIDERS_WITH_IMAGE.includes(prov)) {
    return `/api/nest/imagenes/${encodeURIComponent(prov)}/${encodeURIComponent(codigo)}`;
  }
  return PRODUCT_IMAGE_FALLBACK;
}
