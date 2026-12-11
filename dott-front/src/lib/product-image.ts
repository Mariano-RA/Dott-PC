/**
 * URL de la imagen de un producto según su proveedor y código (D9).
 * Los proveedores con imágenes salen de `/api/nest/imagenes/<proveedor>/<codigo>`;
 * el resto (o sin datos suficientes) usa el placeholder local.
 */
export const PRODUCT_IMAGE_PLACEHOLDER = "/img/product-placeholder.svg";

const PROVEEDORES_CON_IMAGEN = ["elit", "nb", "eikon", "mega", "air", "invid"];

export function getProductImageSrc(product?: {
  proveedor?: string | null;
  codigo?: string | null;
} | null): string {
  const prov =
    typeof product?.proveedor === "string" ? product.proveedor.trim().toLowerCase() : "";
  const codigo = typeof product?.codigo === "string" ? product.codigo.trim() : "";
  if (prov && codigo && PROVEEDORES_CON_IMAGEN.includes(prov)) {
    return `/api/nest/imagenes/${encodeURIComponent(prov)}/${encodeURIComponent(codigo)}`;
  }
  return PRODUCT_IMAGE_PLACEHOLDER;
}
