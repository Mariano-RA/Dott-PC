import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyGet,
  proxyPut,
} from "@/app/api/nest/_shared/upstream";

/** C1/C2: el back identifica al cliente por el `sub` del token; el front nunca lo manda. */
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

    const perfil = await proxyGet(`${apiUrl}/cliente/perfil`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
    });

    return finalizeResponse(cookieJar, NextResponse.json(perfil, { status: 200 }));
  } catch (error) {
    console.error("Error en GET cliente/perfil:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo obtener el perfil");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}

export async function PUT(request) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const body = await request.json();
    const perfil = await proxyPut(`${apiUrl}/cliente/perfil`, body, { accessToken });

    return finalizeResponse(cookieJar, NextResponse.json(perfil, { status: 200 }));
  } catch (error) {
    console.error("Error en PUT cliente/perfil:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudieron guardar los datos");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
