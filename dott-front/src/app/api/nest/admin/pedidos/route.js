import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyGet,
} from "@/app/api/nest/_shared/upstream";

/** C10/C14: listado de pedidos de administración; exige el permiso `manage:pedidos` en el back. */
function unauthorized(cookieJar) {
  return finalizeResponse(
    cookieJar,
    NextResponse.json({ error: "Acceso no autorizado" }, { status: 401 })
  );
}

export async function GET(request) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const { searchParams } = new URL(request.url);
    const params = {};
    for (const key of ["estado", "page", "limit"]) {
      const value = searchParams.get(key);
      if (value) params[key] = value;
    }

    const data = await proxyGet(`${apiUrl}/admin/pedidos`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      params,
    });

    return finalizeResponse(cookieJar, NextResponse.json(data, { status: 200 }));
  } catch (error) {
    console.error("Error en GET admin/pedidos:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudieron obtener los pedidos");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
