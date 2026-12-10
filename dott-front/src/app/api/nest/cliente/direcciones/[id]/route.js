export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";

import { apiUrl } from "@/app/api/nest/utils/utils";
import {
  finalizeResponse,
  getAccessTokenForWrite,
  getUpstreamErrorMessage,
  isLocalAuthBypassEnabled,
  proxyDelete,
  proxyPut,
} from "@/app/api/nest/_shared/upstream";

/** C5/C6: una dirección del cliente autenticado; una ajena responde 404 (D10). */
function unauthorized(cookieJar) {
  return finalizeResponse(
    cookieJar,
    NextResponse.json({ error: "Acceso no autorizado" }, { status: 401 })
  );
}

export async function PUT(request, { params }) {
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
    const direccion = await proxyPut(
      `${apiUrl}/cliente/direcciones/${encodeURIComponent(id)}`,
      body,
      { accessToken }
    );

    return finalizeResponse(cookieJar, NextResponse.json(direccion, { status: 200 }));
  } catch (error) {
    console.error("Error en PUT cliente/direcciones/[id]:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo actualizar la dirección");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}

export async function DELETE(request, { params }) {
  let cookieJar = null;
  try {
    const auth = await getAccessTokenForWrite(request);
    cookieJar = auth.cookieJar;
    const { accessToken } = auth;

    if (!isLocalAuthBypassEnabled() && !accessToken) {
      return unauthorized(cookieJar);
    }

    const { id } = await params;
    await proxyDelete(`${apiUrl}/cliente/direcciones/${encodeURIComponent(id)}`, { accessToken });

    return finalizeResponse(cookieJar, new NextResponse(null, { status: 204 }));
  } catch (error) {
    console.error("Error en DELETE cliente/direcciones/[id]:", error?.response?.data || error.message);
    const status = error?.response?.status || 500;
    const message = getUpstreamErrorMessage(error, "No se pudo borrar la dirección");
    return finalizeResponse(cookieJar, NextResponse.json({ error: message }, { status }));
  }
}
