"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useUser } from "@auth0/nextjs-auth0";

import { Badge, Card, CardContent } from "@/components/ui";
import { api } from "@/constants/routes";

import DatosPersonalesTab from "@/app/components/cuenta/DatosPersonalesTab";
import DireccionesTab from "@/app/components/cuenta/DireccionesTab";
import ConfiguracionTab from "@/app/components/cuenta/ConfiguracionTab";

const IS_LOCAL_AUTH_BYPASS = process.env.NEXT_PUBLIC_LOCAL_DEV_AUTH_BYPASS === "true";

/** D12: secciones de /cuenta?tab=... */
const SECCIONES = [
  { id: "datos", label: "Datos personales" },
  { id: "direcciones", label: "Direcciones" },
  { id: "pedidos", label: "Pedidos" },
  { id: "configuracion", label: "Configuración" },
];

const SECCION_DEFAULT = "datos";

function esSeccionValida(tab) {
  return SECCIONES.some((seccion) => seccion.id === tab);
}

function CuentaContenido() {
  const { user, isLoading } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get("tab");
  const seccionActiva = esSeccionValida(tabParam) ? tabParam : SECCION_DEFAULT;

  // CA-12: sin sesión no se accede; se manda al login de Auth0 volviendo a /cuenta.
  useEffect(() => {
    if (IS_LOCAL_AUTH_BYPASS || isLoading || user) return;
    window.location.href = `${api.auth.login}?returnTo=${encodeURIComponent("/cuenta")}`;
  }, [isLoading, user]);

  if (!IS_LOCAL_AUTH_BYPASS && (isLoading || !user)) {
    return (
      <div className="container-page py-8 md:py-10">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
          <Card>
            <CardContent className="py-6">
              <p className="text-sm text-muted-foreground">
                {isLoading ? "Cargando tu cuenta…" : "Redirigiendo al inicio de sesión…"}
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const cambiarSeccion = (id) => {
    if (id === seccionActiva) return;
    router.replace(`/cuenta?tab=${id}`, { scroll: false });
  };

  return (
    <div className="container-page py-8 md:py-10">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <Badge variant="danger">Cliente</Badge>
            <h1>Mi cuenta</h1>
          </div>
          {user?.email ? <p className="text-sm text-muted-foreground">{user.email}</p> : null}
        </div>

        <div className="border-b border-border">
          <nav className="-mb-px flex flex-wrap gap-1" aria-label="Secciones de Mi cuenta">
            {SECCIONES.map((seccion) => (
              <button
                key={seccion.id}
                type="button"
                onClick={() => cambiarSeccion(seccion.id)}
                className={
                  seccionActiva === seccion.id
                    ? "border-b-2 border-red-950 px-4 py-3 text-sm font-medium text-red-950"
                    : "border-b-2 border-transparent px-4 py-3 text-sm font-medium text-muted-foreground hover:border-red-200 hover:text-red-900"
                }
              >
                {seccion.label}
              </button>
            ))}
          </nav>
        </div>

        {seccionActiva === "datos" ? <DatosPersonalesTab /> : null}
        {seccionActiva === "direcciones" ? <DireccionesTab /> : null}
        {seccionActiva === "pedidos" ? (
          // T4b: reemplazar por <PedidosTab /> (lista, detalle y línea de tiempo).
          <Card>
            <CardContent className="py-6">
              <p className="text-sm text-muted-foreground">Acá vas a ver tus pedidos.</p>
            </CardContent>
          </Card>
        ) : null}
        {seccionActiva === "configuracion" ? <ConfiguracionTab /> : null}
      </div>
    </div>
  );
}

export default function CuentaPage() {
  return (
    <Suspense
      fallback={
        <div className="container-page py-8 md:py-10">
          <p className="text-sm text-muted-foreground">Cargando tu cuenta…</p>
        </div>
      }
    >
      <CuentaContenido />
    </Suspense>
  );
}
