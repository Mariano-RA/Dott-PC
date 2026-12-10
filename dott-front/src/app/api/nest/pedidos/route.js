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

/** C7/C8: pedidos del cliente autenticado (el dueño sale del token; el front nunca manda el `sub`). */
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

    const pedidos = await proxyGet(`${apiUrl}/pedidos`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    return finalizeResponse(cookieJar, NextResponse.json(pedidos, { status: 200 }));
  } catch (error) {
    console.error("Error en GET pedidos:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudieron obtener los pedidos");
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
    const pedido = await proxyPost(`${apiUrl}/pedidos`, body, { accessToken });

    return finalizeResponse(cookieJar, NextResponse.json(pedido, { status: 201 }));
  } catch (error) {
    console.error("Error en POST pedidos:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo crear el pedido");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
