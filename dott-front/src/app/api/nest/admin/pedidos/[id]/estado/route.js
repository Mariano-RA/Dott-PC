export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyPatch,
} from "@/app/api/nest/_shared/upstream";

/** C12: cambio de estado de un pedido (el back valida las transiciones de D3). */
function unauthorized(cookieJar) {
  return finalizeResponse(
    cookieJar,
    NextResponse.json({ error: "Acceso no autorizado" }, { status: 401 })
  );
}

export async function PATCH(request, { params }) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const { id } = await params;
    const body = await request.json();

    const data = await proxyPatch(
      `${apiUrl}/admin/pedidos/${encodeURIComponent(id)}/estado`,
      body,
      { accessToken }
    );

    return finalizeResponse(cookieJar, NextResponse.json(data, { status: 200 }));
  } catch (error) {
    console.error(
      "Error en PATCH admin/pedidos/[id]/estado:",
      error?.response?.data || error.message
    );
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo cambiar el estado del pedido");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
