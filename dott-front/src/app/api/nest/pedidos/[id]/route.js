export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyGet,
} from "@/app/api/nest/_shared/upstream";

/** C9: detalle de un pedido del cliente; un pedido ajeno responde 404 (D10). */
function unauthorized(cookieJar) {
  return finalizeResponse(
    cookieJar,
    NextResponse.json({ error: "Acceso no autorizado" }, { status: 401 })
  );
}

export async function GET(request, { params }) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const { id } = await params;
    const pedido = await proxyGet(`${apiUrl}/pedidos/${encodeURIComponent(id)}`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    return finalizeResponse(cookieJar, NextResponse.json(pedido, { status: 200 }));
  } catch (error) {
    console.error("Error en GET pedidos/[id]:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo obtener el pedido");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
