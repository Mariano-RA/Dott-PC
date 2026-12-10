"use client";

/**
 * Acceso y reglas del listado de pedidos de administración (CONTRATO C10-C12, D3).
 * Las llamadas van a los proxies de Next, que agregan el token con `manage:pedidos`.
 */

import { api } from "@/constants/routes";
import { fetchJson } from "@/lib/http/fetchJson";

export type Estado =
  | "PENDIENTE"
  | "CONFIRMADO"
  | "EN_PREPARACION"
  | "ENVIADO"
  | "LISTO_PARA_RETIRAR"
  | "ENTREGADO"
  | "CANCELADO";

export type ModalidadEntrega = "ENVIO" | "RETIRO";

export const ESTADOS: Estado[] = [
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PREPARACION",
  "ENVIADO",
  "LISTO_PARA_RETIRAR",
  "ENTREGADO",
  "CANCELADO",
];

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  PENDIENTE: "Pendiente",
  CONFIRMADO: "Confirmado",
  EN_PREPARACION: "En preparación",
  ENVIADO: "Enviado",
  LISTO_PARA_RETIRAR: "Listo para retirar",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
};

export const ETIQUETA_MODALIDAD: Record<ModalidadEntrega, string> = {
  ENVIO: "Envío",
  RETIRO: "Retiro",
};

/** D3: transiciones permitidas entre estados. */
const TRANSICIONES: Record<Estado, Estado[]> = {
  PENDIENTE: ["CONFIRMADO", "CANCELADO"],
  CONFIRMADO: ["EN_PREPARACION", "CANCELADO"],
  EN_PREPARACION: ["ENVIADO", "LISTO_PARA_RETIRAR", "CANCELADO"],
  ENVIADO: ["ENTREGADO"],
  LISTO_PARA_RETIRAR: ["ENTREGADO"],
  ENTREGADO: [],
  CANCELADO: [],
};

/**
 * Estados a los que se puede pasar un pedido según D3 y su modalidad (D4):
 * `ENVIADO` solo para envío y `LISTO_PARA_RETIRAR` solo para retiro.
 */
export function transicionesValidas(
  estado: Estado,
  modalidad: ModalidadEntrega
): Estado[] {
  return TRANSICIONES[estado].filter((siguiente) => {
    if (siguiente === "ENVIADO") return modalidad === "ENVIO";
    if (siguiente === "LISTO_PARA_RETIRAR") return modalidad === "RETIRO";
    return true;
  });
}

export type PedidoAdminResumen = {
  id: number;
  creadoEn: string;
  estado: Estado;
  modalidadEntrega: ModalidadEntrega;
  total: number;
  cantidadItems: number;
  clienteNombre: string;
  clienteApellido: string;
};

export type PedidoAdminListado = {
  items: PedidoAdminResumen[];
  total: number;
  page: number;
  limit: number;
};

export type PedidoAdminItem = {
  productoId: number;
  producto: string;
  proveedor: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
};

export type PedidoAdminHistorial = {
  estado: Estado;
  fecha: string;
  nota: string | null;
  estadoAnterior: Estado | null;
  usuarioSub: string;
};

export type PedidoAdminDetalle = {
  id: number;
  creadoEn: string;
  actualizadoEn: string;
  estado: Estado;
  modalidadEntrega: ModalidadEntrega;
  direccionEnvio: {
    alias: string;
    calle: string;
    numero: string;
    pisoDepto: string | null;
    ciudad: string;
    provincia: string;
    codigoPostal: string;
    observaciones: string | null;
  } | null;
  observaciones: string | null;
  total: number;
  items: PedidoAdminItem[];
  historial: PedidoAdminHistorial[];
  cliente: { nombre: string; apellido: string; telefono: string; sub: string };
};

const TIMEOUT_MS = 10_000;

export async function fetchPedidosAdmin({
  estado,
  page = 1,
  limit = 20,
}: {
  estado?: Estado | "";
  page?: number;
  limit?: number;
} = {}): Promise<PedidoAdminListado> {
  const params = new URLSearchParams();
  if (estado) params.set("estado", estado);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return fetchJson(`${api.nest.adminPedidos}?${params.toString()}`, {
    timeoutMs: TIMEOUT_MS,
  });
}

export async function fetchPedidoAdmin(id: number | string): Promise<PedidoAdminDetalle> {
  return fetchJson(`${api.nest.adminPedidos}/${encodeURIComponent(String(id))}`, {
    timeoutMs: TIMEOUT_MS,
  });
}

export async function cambiarEstadoPedido(
  id: number | string,
  estado: Estado,
  nota?: string
): Promise<PedidoAdminDetalle> {
  const notaNormalizada = String(nota ?? "").trim();
  return fetchJson(`${api.nest.adminPedidos}/${encodeURIComponent(String(id))}/estado`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      estado,
      ...(notaNormalizada ? { nota: notaNormalizada } : {}),
    }),
    timeoutMs: TIMEOUT_MS,
  });
}
