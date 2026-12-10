import { NextResponse } from "next/server";
import axios from "axios";

import { auth0 } from "@/lib/auth0";
import { isLocalAuthBypassEnabled } from "@/app/api/nest/_shared/upstream";

/** D8: el dominio sale de AUTH0_DOMAIN (sin esquema), con AUTH0_ISSUER_BASE_URL de respaldo. */
function stripScheme(host) {
  return host.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

function resolveDomain() {
  const v4 = process.env.AUTH0_DOMAIN?.trim();
  if (v4) return stripScheme(v4);
  const legacy = process.env.AUTH0_ISSUER_BASE_URL?.trim();
  return legacy ? stripScheme(legacy) : "";
}

/** Nombre de la conexión de usuario y contraseña; se puede sobrescribir con AUTH0_CONNECTION. */
const CONNECTION_DEFAULT = "Username-Password-Authentication";

function errorResponse(message, status) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * C15/D8: pide a Auth0 el mail de cambio de contraseña de la cuenta de la sesión.
 * No usa la Management API ni credenciales extra: solo client_id, email y connection.
 * El `sub` y el email salen de la sesión; el cuerpo de la request se ignora.
 */
export async function POST(request) {
  if (isLocalAuthBypassEnabled()) {
    return errorResponse("El cambio de contraseña no está disponible con el bypass local.", 400);
  }

  let session = null;
  try {
    session = await auth0.getSession(request);
  } catch {
    session = null;
  }

  const email = session?.user?.email;
  const sub = session?.user?.sub || "";

  if (!email) {
    return errorResponse("No hay sesión activa.", 401);
  }

  // Las cuentas de base de datos en Auth0 tienen `sub` "auth0|<id>"; el resto son proveedores externos.
  if (!sub.startsWith("auth0|")) {
    return errorResponse(
      "Tu cuenta ingresa con un proveedor externo; no se puede cambiar la contraseña desde acá.",
      400
    );
  }

  const domain = resolveDomain();
  const clientId = process.env.AUTH0_CLIENT_ID?.trim();
  if (!domain || !clientId) {
    return errorResponse("Falta configurar AUTH0_DOMAIN o AUTH0_CLIENT_ID.", 500);
  }

  const connection = process.env.AUTH0_CONNECTION?.trim() || CONNECTION_DEFAULT;

  try {
    await axios.post(
      `https://${domain}/dbconnections/change_password`,
      { client_id: clientId, email, connection },
      { headers: { "Content-Type": "application/json" } }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    const data = error?.response?.data;
    const message =
      (typeof data?.error === "string" && data.error) ||
      (typeof data?.error_description === "string" && data.error_description) ||
      (typeof data?.message === "string" && data.message) ||
      "No se pudo enviar el mail de cambio de contraseña.";
    console.error("Error en POST cuenta/cambiar-password:", data || error.message);
    return errorResponse(message, 400);
  }
}
