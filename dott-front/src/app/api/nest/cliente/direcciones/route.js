import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyGet,
  proxyPost,
} from "@/app/api/nest/_shared/upstream";

/** C3/C4: direcciones del cliente autenticado (el dueño sale del token, nunca del cuerpo). */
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

    const direcciones = await proxyGet(`${apiUrl}/cliente/direcciones`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    return finalizeResponse(cookieJar, NextResponse.json(direcciones, { status: 200 }));
  } catch (error) {
    console.error("Error en GET cliente/direcciones:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudieron obtener las direcciones");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}

export async function POST(request) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const body = await request.json();
    const direccion = await proxyPost(`${apiUrl}/cliente/direcciones`, body, { accessToken });

    return finalizeResponse(cookieJar, NextResponse.json(direccion, { status: 201 }));
  } catch (error) {
    console.error("Error en POST cliente/direcciones:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo crear la dirección");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
