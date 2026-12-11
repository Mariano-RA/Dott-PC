"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import { useUser } from "@auth0/nextjs-auth0";

import { ContextGlobal } from "@/contexts/global.context";
import { fetchCalculatorConfig } from "@/lib/api";
import { fetchQuotePlans } from "@/lib/api/quote";
import {
  buildPlansFromConfig,
  buildPlansFromQuote,
  type DisplayPlan,
} from "@/lib/cart-plans";
import { fetchDolarValue } from "@/lib/api/dolar";
import type { CartItem } from "@/lib/cart-types";
import { api } from "@/constants/routes";
import { fetchJson } from "@/lib/http/fetchJson";
import { fetchDirecciones, fetchPerfil } from "@/app/components/cuenta/cuentaApi";

export type AlertState = {
  show: boolean;
  message: string;
  type: "error" | "success";
};

export type ModalidadEntrega = "ENVIO" | "RETIRO";

type Direccion = {
  id: number;
  alias: string;
  calle: string;
  numero: string;
  pisoDepto?: string | null;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  observaciones?: string | null;
  esPrincipal?: boolean;
};

/** C1: datos del perfil del cliente (en el carrito se muestran en solo lectura, D14). */
export type Perfil = {
  nombre: string;
  apellido: string;
  telefono: string;
  canalNotificacion?: string;
};

const FORMSPREE_ENDPOINT = "https://formspree.io/f/xqagravw";

const IS_LOCAL_AUTH_BYPASS = process.env.NEXT_PUBLIC_LOCAL_DEV_AUTH_BYPASS === "true";

type CartContextValue = {
  state: { productCart: CartItem[]; categorys: unknown[] };
  clearCart?: () => void;
};

/** D14: el perfil está completo con nombre, apellido y teléfono cargados. */
function perfilEstaCompleto(perfil: Perfil | null): boolean {
  if (!perfil) return false;
  return Boolean(
    String(perfil.nombre ?? "").trim() &&
      String(perfil.apellido ?? "").trim() &&
      String(perfil.telefono ?? "").trim()
  );
}

export function useCartData(open: boolean) {
  const ctx = useContext(ContextGlobal) as CartContextValue | undefined;
  const state = ctx?.state ?? { productCart: [], categorys: [] };
  const clearCart = ctx?.clearCart;

  const { user, isLoading: isLoadingUser } = useUser();

  const isAuthenticated = IS_LOCAL_AUTH_BYPASS || Boolean(user);

  const [displayPlans, setDisplayPlans] = useState<DisplayPlan[]>([]);
  const [valorDolar, setValorDolar] = useState(0);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [perfilCargando, setPerfilCargando] = useState(false);
  const [modalidad, setModalidad] = useState<ModalidadEntrega>("ENVIO");
  const [direcciones, setDirecciones] = useState<Direccion[]>([]);
  const [direccionId, setDireccionId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [alerta, setAlerta] = useState<AlertState>({
    show: false,
    message: "",
    type: "error",
  });

  const perfilCompleto = perfilEstaCompleto(perfil);

  const totalCart = useMemo(() => {
    return (state.productCart as CartItem[]).reduce(
      (acc, item) => acc + item.precioEfectivo * item.quantity,
      0
    );
  }, [state.productCart]);

  useEffect(() => {
    fetchDolarValue().then(setValorDolar);
  }, []);

  useEffect(() => {
    if (!open || totalCart <= 0) {
      setDisplayPlans([]);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const config = await fetchCalculatorConfig();
        if (cancelled) return;
        const plans = buildPlansFromConfig(totalCart, config);
        if (plans.length > 0) {
          setDisplayPlans(plans);
          return;
        }
        const quotePlans = await fetchQuotePlans();
        if (!cancelled && Array.isArray(quotePlans) && quotePlans.length > 0) {
          setDisplayPlans(buildPlansFromQuote(totalCart, quotePlans));
        }
      } catch {
        if (!cancelled) setDisplayPlans([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, totalCart]);

  // D14: con sesión se leen los datos del perfil (C1); sin sesión no hay formulario.
  useEffect(() => {
    if (!isAuthenticated) {
      setPerfil(null);
      setPerfilCargando(false);
      return;
    }
    let cancelled = false;
    setPerfilCargando(true);
    (async () => {
      try {
        const data = await fetchPerfil();
        if (!cancelled) setPerfil(data);
      } catch {
        if (!cancelled) setPerfil(null);
      } finally {
        if (!cancelled) setPerfilCargando(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  // CA-9: con sesión, el envío necesita una de las direcciones del cliente.
  useEffect(() => {
    if (!isAuthenticated) {
      setDirecciones([]);
      setDireccionId(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchDirecciones();
        if (cancelled) return;
        setDirecciones(data);
        const principal =
          data.find((direccion) => direccion.esPrincipal) ?? data[0];
        setDireccionId(principal ? principal.id : null);
        // Sin direcciones cargadas, el retiro es la única opción razonable.
        if (data.length === 0) setModalidad("RETIRO");
      } catch {
        if (!cancelled) setDirecciones([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const handleCloseAlert = () => {
    setAlerta((prev) => ({ ...prev, show: false }));
  };

  /** Aviso por Formspree (D2): se mantiene; es informativo y no bloquea el pedido. */
  const enviarAvisoFormspree = async (
    nombre: string,
    telefono: string,
    cartItems: CartItem[]
  ) => {
    const budgetData = {
      subject: `Pedido para ${nombre}`,
      cliente_nombre: nombre,
      cliente_whatsapp: telefono,
      productos: cartItems
        .map(
          (item) =>
            `Producto: ${item.producto}\n` +
            `Cantidad: ${item.quantity}\n` +
            `Proveedor: ${item.proveedor}\n` +
            `Precio en efectivo: $${item.quantity * item.precioEfectivo}`
        )
        .join("\n====================\n"),
      total_efectivo: `$${totalCart}`,
    };

    try {
      await fetch(FORMSPREE_ENDPOINT, {
        method: "POST",
        body: JSON.stringify(budgetData),
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
      });
    } catch (error) {
      console.error("Error al enviar el aviso de Formspree:", error);
    }
  };

  const handlePresupuesto = async () => {
    if (sending) return;

    const cartItems = state.productCart as CartItem[];
    if (cartItems.length === 0) {
      setAlerta({ show: true, message: "Tu carrito está vacío.", type: "error" });
      return;
    }

    // CA-9: sin sesión se manda a iniciar sesión; el carrito se conserva en localStorage.
    if (!isAuthenticated) {
      const returnTo = `${window.location.pathname}${window.location.search}`;
      window.location.href = `${api.auth.login}?returnTo=${encodeURIComponent(returnTo)}`;
      return;
    }

    // D14: no se puede enviar hasta que el perfil esté completo.
    if (perfilCargando) {
      setAlerta({
        show: true,
        message: "Estamos cargando tus datos. Probá de nuevo en un momento.",
        type: "error",
      });
      return;
    }

    if (!perfilCompleto) {
      setAlerta({
        show: true,
        message: "Completá tu perfil en Mi cuenta para enviar el pedido.",
        type: "error",
      });
      return;
    }

    if (modalidad === "ENVIO" && !direccionId) {
      setAlerta({
        show: true,
        message:
          "Elegí una dirección de envío (o cambiá la entrega a Retiro) para continuar.",
        type: "error",
      });
      return;
    }

    const nombre = String(perfil?.nombre ?? "").trim();
    const telefono = String(perfil?.telefono ?? "").trim();

    setSending(true);
    try {
      // CA-3 / D2: el cliente manda solo productoId y cantidad; nunca precios.
      const payload = {
        items: cartItems.map((item) => ({
          productoId: Number(item.id),
          cantidad: item.quantity,
        })),
        modalidadEntrega: modalidad,
        ...(modalidad === "ENVIO" ? { direccionId: direccionId as number } : {}),
      };

      const pedido = await fetchJson(api.nest.pedidos, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        timeoutMs: 15000,
      });

      // El pedido se creó: recién ahora se vacía el carrito (si falla, queda intacto).
      clearCart?.();
      await enviarAvisoFormspree(nombre, telefono, cartItems);

      setAlerta({
        show: true,
        message: `¡Gracias ${nombre}! Tu pedido fue creado.`,
        type: "success",
      });

      // CA-9: se abre el detalle del pedido recién creado.
      const destino = pedido?.id ? `/cuenta/pedidos/${pedido.id}` : "/cuenta?tab=pedidos";
      window.location.href = destino;
    } catch (error) {
      setAlerta({
        show: true,
        message:
          error instanceof Error && error.message
            ? error.message
            : "No se pudo crear el pedido. Por favor, intenta de nuevo más tarde.",
        type: "error",
      });
    } finally {
      setSending(false);
    }
  };

  return {
    productCart: state.productCart as CartItem[],
    totalCart,
    displayPlans,
    valorDolar,
    perfil,
    perfilCompleto,
    perfilCargando,
    modalidad,
    setModalidad,
    direcciones,
    direccionId,
    setDireccionId,
    sending,
    isAuthenticated,
    isLoadingUser,
    alerta,
    handleCloseAlert,
    handlePresupuesto,
  };
}
