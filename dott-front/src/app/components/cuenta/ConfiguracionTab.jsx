"use client";

import { useEffect, useState } from "react";

import Alert from "@/app/components/Alert";
import { Button, Card, CardContent } from "@/components/ui";
import { api } from "@/constants/routes";

import CanalNotificacionSelect from "./CanalNotificacionSelect";
import { fetchPerfil, guardarPerfil, pedirCambioPassword, validarPerfil } from "./cuentaApi";
import { useAlerta } from "./useAlerta";

/** CA-11 / D8: canal de aviso, cambio de contraseña de Auth0 y cerrar sesión. */
export default function ConfiguracionTab() {
  const { alerta, showError, showSuccess, handleCloseAlert } = useAlerta();
  const [perfil, setPerfil] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [guardandoAviso, setGuardandoAviso] = useState(false);
  const [enviandoPassword, setEnviandoPassword] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await fetchPerfil();
        if (!cancelled) setPerfil(data);
      } catch (error) {
        if (!cancelled) setErrorCarga(error?.message || "No se pudo cargar tu configuración.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleCanalChange = (event) => {
    const { value } = event.target;
    setPerfil((prev) => ({ ...prev, canalNotificacion: value }));
  };

  const guardarAviso = async () => {
    // C2 exige nombre, apellido y teléfono: sin ellos el canal no se puede guardar.
    const errorValidacion = validarPerfil(perfil);
    if (errorValidacion) {
      showError(
        "Completá primero tus datos personales en la sección \"Datos personales\": " +
          errorValidacion
      );
      return;
    }

    setGuardandoAviso(true);
    try {
      const guardado = await guardarPerfil(perfil);
      setPerfil(guardado);
      showSuccess("Canal de aviso guardado.");
    } catch (error) {
      showError(error?.message || "No se pudo guardar el canal de aviso.");
    } finally {
      setGuardandoAviso(false);
    }
  };

  const cambiarPassword = async () => {
    setEnviandoPassword(true);
    try {
      await pedirCambioPassword();
      showSuccess("Te enviamos un mail para cambiar tu contraseña.");
    } catch (error) {
      showError(error?.message || "No se pudo pedir el cambio de contraseña.");
    } finally {
      setEnviandoPassword(false);
    }
  };

  const cerrarSesion = () => {
    window.location.href = api.auth.logout;
  };

  return (
    <>
      <Card>
        <CardContent className="space-y-4 py-5">
          <div>
            <h3>Cómo te avisamos</h3>
            <p className="text-sm text-muted-foreground">
              Guardamos tu preferencia para avisarte de tus pedidos. Todavía no enviamos avisos
              automáticos.
            </p>
          </div>
          {errorCarga ? (
            <p className="text-sm text-danger">{errorCarga}</p>
          ) : !perfil ? (
            <p className="text-sm text-muted-foreground">Cargando…</p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-full min-w-0 flex-1 sm:w-auto sm:min-w-[220px]">
                <CanalNotificacionSelect
                  value={perfil.canalNotificacion}
                  onChange={handleCanalChange}
                  disabled={guardandoAviso}
                />
              </div>
              <Button
                type="button"
                variant="red"
                loading={guardandoAviso}
                onClick={guardarAviso}
              >
                Guardar canal
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 py-5">
          <div>
            <h3>Contraseña</h3>
            <p className="text-sm text-muted-foreground">
              Te mandamos un mail para elegir una contraseña nueva. Si tu cuenta ingresa con Google
              u otro proveedor, te lo vamos a avisar.
            </p>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              variant="secondary"
              loading={enviandoPassword}
              onClick={cambiarPassword}
            >
              Cambiar contraseña
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 py-5">
          <div>
            <h3>Sesión</h3>
            <p className="text-sm text-muted-foreground">
              Cerrá la sesión en este dispositivo cuando termines.
            </p>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="ghost" onClick={cerrarSesion}>
              Cerrar sesión
            </Button>
          </div>
        </CardContent>
      </Card>

      <Alert
        alertText={alerta.message}
        action={alerta.show}
        handleCloseAlert={handleCloseAlert}
        type={alerta.type}
      />
    </>
  );
}
