"use client";

/**
 * Acceso a los endpoints de "Mi cuenta" (CONTRATO C1-C6 y D8).
 * Las llamadas van a los proxies de Next, que son los que agregan el token de la sesión.
 */

import { api } from "@/constants/routes";
import { fetchJson } from "@/lib/http/fetchJson";

export const MAX_DIRECCIONES = 10;

export const CANALES_NOTIFICACION = [
  { value: "EMAIL", label: "Email" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "AMBOS", label: "Email y WhatsApp" },
];

export const CANAL_NOTIFICACION_DEFAULT = "EMAIL";

export const PERFIL_VACIO = {
  nombre: "",
  apellido: "",
  telefono: "",
  canalNotificacion: CANAL_NOTIFICACION_DEFAULT,
};

export const DIRECCION_VACIA = {
  alias: "",
  calle: "",
  numero: "",
  pisoDepto: "",
  ciudad: "",
  provincia: "",
  codigoPostal: "",
  observaciones: "",
  esPrincipal: false,
};

const TIMEOUT_MS = 10_000;

function jsonRequest(method, body) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    timeoutMs: TIMEOUT_MS,
  };
}

function normalizarPerfil(perfil) {
  const normalizado = { ...PERFIL_VACIO, ...(perfil || {}) };
  if (!CANALES_NOTIFICACION.some((canal) => canal.value === normalizado.canalNotificacion)) {
    normalizado.canalNotificacion = CANAL_NOTIFICACION_DEFAULT;
  }
  return normalizado;
}

/** Valida los campos de C2 antes de llamar al back. Devuelve el mensaje de error o null. */
export function validarPerfil(perfil) {
  const nombre = String(perfil?.nombre ?? "").trim();
  if (nombre.length < 1 || nombre.length > 100) {
    return "El nombre debe tener entre 1 y 100 caracteres.";
  }

  const apellido = String(perfil?.apellido ?? "").trim();
  if (apellido.length < 1 || apellido.length > 100) {
    return "El apellido debe tener entre 1 y 100 caracteres.";
  }

  const telefono = String(perfil?.telefono ?? "").trim();
  if (telefono.length < 6 || telefono.length > 30) {
    return "El teléfono debe tener entre 6 y 30 caracteres.";
  }

  if (!CANALES_NOTIFICACION.some((canal) => canal.value === perfil?.canalNotificacion)) {
    return "Elegí un canal de aviso válido.";
  }

  return null;
}

/** Valida los campos de C4/C5 antes de llamar al back. Devuelve el mensaje de error o null. */
export function validarDireccion(direccion) {
  const obligatorios = [
    { campo: "alias", max: 50, etiqueta: "El alias" },
    { campo: "calle", max: 150, etiqueta: "La calle" },
    { campo: "numero", max: 20, etiqueta: "El número" },
    { campo: "ciudad", max: 100, etiqueta: "La ciudad" },
    { campo: "provincia", max: 100, etiqueta: "La provincia" },
    { campo: "codigoPostal", max: 10, etiqueta: "El código postal" },
  ];

  for (const { campo, max, etiqueta } of obligatorios) {
    const valor = String(direccion?.[campo] ?? "").trim();
    if (valor.length < 1 || valor.length > max) {
      return `${etiqueta} debe tener entre 1 y ${max} caracteres.`;
    }
  }

  if (String(direccion?.pisoDepto ?? "").trim().length > 30) {
    return "El piso/depto no puede superar los 30 caracteres.";
  }

  if (String(direccion?.observaciones ?? "").trim().length > 300) {
    return "Las observaciones no pueden superar los 300 caracteres.";
  }

  return null;
}

/** Payload de C2/C4: recorta los textos y omite los opcionales vacíos. */
export function normalizarPayloadPerfil(perfil) {
  return {
    nombre: String(perfil.nombre).trim(),
    apellido: String(perfil.apellido).trim(),
    telefono: String(perfil.telefono).trim(),
    canalNotificacion: perfil.canalNotificacion,
  };
}

export function normalizarPayloadDireccion(direccion) {
  return {
    alias: String(direccion.alias).trim(),
    calle: String(direccion.calle).trim(),
    numero: String(direccion.numero).trim(),
    pisoDepto: String(direccion.pisoDepto ?? "").trim() || undefined,
    ciudad: String(direccion.ciudad).trim(),
    provincia: String(direccion.provincia).trim(),
    codigoPostal: String(direccion.codigoPostal).trim(),
    observaciones: String(direccion.observaciones ?? "").trim() || undefined,
    esPrincipal: Boolean(direccion.esPrincipal),
  };
}

export async function fetchPerfil() {
  return normalizarPerfil(await fetchJson(api.nest.cliente.perfil, { timeoutMs: TIMEOUT_MS }));
}

export async function guardarPerfil(perfil) {
  const guardado = await fetchJson(
    api.nest.cliente.perfil,
    jsonRequest("PUT", normalizarPayloadPerfil(perfil))
  );
  return normalizarPerfil(guardado);
}

export async function fetchDirecciones() {
  const direcciones = await fetchJson(api.nest.cliente.direcciones, { timeoutMs: TIMEOUT_MS });
  return Array.isArray(direcciones) ? direcciones : [];
}

export async function crearDireccion(direccion) {
  return fetchJson(
    api.nest.cliente.direcciones,
    jsonRequest("POST", normalizarPayloadDireccion(direccion))
  );
}

export async function actualizarDireccion(id, direccion) {
  return fetchJson(
    `${api.nest.cliente.direcciones}/${encodeURIComponent(id)}`,
    jsonRequest("PUT", normalizarPayloadDireccion(direccion))
  );
}

export async function borrarDireccion(id) {
  return fetchJson(`${api.nest.cliente.direcciones}/${encodeURIComponent(id)}`, {
    method: "DELETE",
    timeoutMs: TIMEOUT_MS,
  });
}

/** D8: Auth0 manda el mail de cambio de contraseña a la cuenta de la sesión. */
export async function pedirCambioPassword() {
  return fetchJson(api.cuenta.cambiarPassword, {
    method: "POST",
    timeoutMs: TIMEOUT_MS,
  });
}
