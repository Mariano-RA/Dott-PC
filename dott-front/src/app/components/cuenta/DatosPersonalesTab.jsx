"use client";

import { useEffect, useState } from "react";

import Alert from "@/app/components/Alert";
import { Button, Card, CardContent, Input } from "@/components/ui";

import CanalNotificacionSelect from "./CanalNotificacionSelect";
import { fetchPerfil, guardarPerfil, validarPerfil } from "./cuentaApi";
import { useAlerta } from "./useAlerta";

/** CA-7 / C1-C2: datos personales del cliente y canal de aviso. */
export default function DatosPersonalesTab() {
  const { alerta, showError, showSuccess, handleCloseAlert } = useAlerta();
  const [perfil, setPerfil] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await fetchPerfil();
        if (!cancelled) setPerfil(data);
      } catch (error) {
        if (!cancelled) setErrorCarga(error?.message || "No se pudieron cargar tus datos.");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (campo) => (event) => {
    const { value } = event.target;
    setPerfil((prev) => ({ ...prev, [campo]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const errorValidacion = validarPerfil(perfil);
    if (errorValidacion) {
      showError(errorValidacion);
      return;
    }

    setGuardando(true);
    try {
      const guardado = await guardarPerfil(perfil);
      setPerfil(guardado);
      showSuccess("Datos personales guardados.");
    } catch (error) {
      showError(error?.message || "No se pudieron guardar tus datos.");
    } finally {
      setGuardando(false);
    }
  };

  if (errorCarga) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-danger">{errorCarga}</p>
        </CardContent>
      </Card>
    );
  }

  if (!perfil) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-muted-foreground">Cargando tus datos…</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="py-5">
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-3 md:grid-cols-2">
              <Input
                label="Nombre"
                value={perfil.nombre}
                maxLength={100}
                onChange={handleChange("nombre")}
              />
              <Input
                label="Apellido"
                value={perfil.apellido}
                maxLength={100}
                onChange={handleChange("apellido")}
              />
              <Input
                label="Teléfono"
                value={perfil.telefono}
                maxLength={30}
                placeholder="+54 9 11 1234 5678"
                onChange={handleChange("telefono")}
              />
              <CanalNotificacionSelect
                value={perfil.canalNotificacion}
                onChange={handleChange("canalNotificacion")}
                disabled={guardando}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="red" loading={guardando}>
                Guardar datos
              </Button>
            </div>
          </form>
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
