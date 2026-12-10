"use client";

import { useCallback, useEffect, useState } from "react";

import Alert from "@/app/components/Alert";
import { Badge, Button, Card, CardContent, Input } from "@/components/ui";

import {
  DIRECCION_VACIA,
  MAX_DIRECCIONES,
  actualizarDireccion,
  borrarDireccion,
  crearDireccion,
  fetchDirecciones,
  validarDireccion,
} from "./cuentaApi";
import { useAlerta } from "./useAlerta";

const CAMPOS_TEXTO = [
  { campo: "alias", label: "Alias", maxLength: 50, placeholder: "Casa" },
  { campo: "calle", label: "Calle", maxLength: 150 },
  { campo: "numero", label: "Número", maxLength: 20 },
  { campo: "pisoDepto", label: "Piso / Depto (opcional)", maxLength: 30 },
  { campo: "ciudad", label: "Ciudad", maxLength: 100 },
  { campo: "provincia", label: "Provincia", maxLength: 100 },
  { campo: "codigoPostal", label: "Código postal", maxLength: 10 },
];

function FormularioDireccion({ inicial, esNueva, guardando, onCancelar, onGuardar }) {
  const [direccion, setDireccion] = useState(inicial);

  const handleChange = (campo) => (event) => {
    const { value, type, checked } = event.target;
    setDireccion((prev) => ({ ...prev, [campo]: type === "checkbox" ? checked : value }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    onGuardar(direccion);
  };

  return (
    <Card>
      <CardContent className="py-5">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <h3>{esNueva ? "Nueva dirección" : "Editar dirección"}</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {CAMPOS_TEXTO.map(({ campo, label, maxLength, placeholder }) => (
              <Input
                key={campo}
                label={label}
                value={direccion[campo] ?? ""}
                maxLength={maxLength}
                placeholder={placeholder}
                disabled={guardando}
                onChange={handleChange(campo)}
              />
            ))}
            <Input
              label="Observaciones (opcional)"
              value={direccion.observaciones ?? ""}
              maxLength={300}
              disabled={guardando}
              onChange={handleChange("observaciones")}
            />
          </div>
          <label className="flex min-h-10 items-center gap-2 text-sm text-foreground md:min-h-0">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              checked={Boolean(direccion.esPrincipal)}
              disabled={guardando}
              onChange={handleChange("esPrincipal")}
            />
            Marcar como dirección principal
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onCancelar} disabled={guardando}>
              Cancelar
            </Button>
            <Button type="submit" variant="red" loading={guardando}>
              {esNueva ? "Agregar dirección" : "Guardar cambios"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function DetalleDireccion({ direccion }) {
  const linea = [direccion.calle, direccion.numero, direccion.pisoDepto].filter(Boolean).join(" ");

  return (
    <div className="space-y-1">
      <p className="text-sm text-foreground">
        {linea} — {direccion.ciudad}, {direccion.provincia} ({direccion.codigoPostal})
      </p>
      {direccion.observaciones ? (
        <p className="text-sm text-muted-foreground">{direccion.observaciones}</p>
      ) : null}
    </div>
  );
}

/** CA-7 / C3-C6: alta, edición, listado y borrado de direcciones (tope 10). */
export default function DireccionesTab() {
  const { alerta, showError, showSuccess, handleCloseAlert } = useAlerta();
  const [direcciones, setDirecciones] = useState(null);
  const [errorCarga, setErrorCarga] = useState(null);
  const [formulario, setFormulario] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [borrandoId, setBorrandoId] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const data = await fetchDirecciones();
      setDirecciones(data);
      setErrorCarga(null);
    } catch (error) {
      setErrorCarga(error?.message || "No se pudieron cargar tus direcciones.");
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const abrirNueva = () => setFormulario({ direccion: DIRECCION_VACIA, esNueva: true });

  const abrirEdicion = (direccion) =>
    setFormulario({ direccion: { ...DIRECCION_VACIA, ...direccion }, esNueva: false });

  const cerrarFormulario = () => setFormulario(null);

  const guardar = async (direccion) => {
    const errorValidacion = validarDireccion(direccion);
    if (errorValidacion) {
      showError(errorValidacion);
      return;
    }

    setGuardando(true);
    try {
      if (formulario.esNueva) {
        await crearDireccion(direccion);
      } else {
        await actualizarDireccion(formulario.direccion.id, direccion);
      }
      setFormulario(null);
      await cargar();
      showSuccess(formulario.esNueva ? "Dirección agregada." : "Dirección actualizada.");
    } catch (error) {
      showError(error?.message || "No se pudo guardar la dirección.");
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async (direccion) => {
    if (!window.confirm(`¿Borrar la dirección "${direccion.alias}"?`)) return;

    setBorrandoId(direccion.id);
    try {
      await borrarDireccion(direccion.id);
      await cargar();
      showSuccess("Dirección borrada.");
    } catch (error) {
      showError(error?.message || "No se pudo borrar la dirección.");
    } finally {
      setBorrandoId(null);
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

  if (!direcciones) {
    return (
      <Card>
        <CardContent className="py-6">
          <p className="text-sm text-muted-foreground">Cargando tus direcciones…</p>
        </CardContent>
      </Card>
    );
  }

  const alcanzoElTope = direcciones.length >= MAX_DIRECCIONES;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {direcciones.length} de {MAX_DIRECCIONES} direcciones.
        </p>
        <Button
          type="button"
          variant="red"
          disabled={alcanzoElTope || Boolean(formulario)}
          onClick={abrirNueva}
        >
          Agregar dirección
        </Button>
      </div>

      {alcanzoElTope ? (
        <p className="text-sm text-muted-foreground">
          Alcanzaste el máximo de {MAX_DIRECCIONES} direcciones.
        </p>
      ) : null}

      {formulario ? (
        <FormularioDireccion
          key={formulario.esNueva ? "nueva" : formulario.direccion.id}
          inicial={formulario.direccion}
          esNueva={formulario.esNueva}
          guardando={guardando}
          onCancelar={cerrarFormulario}
          onGuardar={guardar}
        />
      ) : null}

      {direcciones.length === 0 && !formulario ? (
        <Card>
          <CardContent className="py-6">
            <p className="text-sm text-muted-foreground">Todavía no cargaste direcciones.</p>
          </CardContent>
        </Card>
      ) : null}

      {direcciones.map((direccion) => (
        <Card key={direccion.id}>
          <CardContent className="space-y-3 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3>{direccion.alias}</h3>
                {direccion.esPrincipal ? <Badge variant="success">Principal</Badge> : null}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-10 md:h-8"
                  disabled={Boolean(formulario)}
                  onClick={() => abrirEdicion(direccion)}
                >
                  Editar
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-10 md:h-8"
                  loading={borrandoId === direccion.id}
                  disabled={borrandoId !== null}
                  onClick={() => eliminar(direccion)}
                >
                  Borrar
                </Button>
              </div>
            </div>
            <DetalleDireccion direccion={direccion} />
          </CardContent>
        </Card>
      ))}

      <Alert
        alertText={alerta.message}
        action={alerta.show}
        handleCloseAlert={handleCloseAlert}
        type={alerta.type}
      />
    </>
  );
}
