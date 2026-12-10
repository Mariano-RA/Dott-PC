"use client";

import { useId } from "react";

import { CANALES_NOTIFICACION } from "./cuentaApi";

/** Mismos estilos que `@/components/ui/input` (Tailwind + tokens del proyecto). */
const SELECT_CLASSES =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm transition-all duration-150 ease-standard focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

/** Selector del canal de aviso (D8a): lo usan "Datos personales" y "Configuración". */
export default function CanalNotificacionSelect({
  value,
  onChange,
  label = "Canal de aviso",
  disabled = false,
}) {
  const selectId = useId();

  return (
    <div className="w-full space-y-1.5">
      <label className="text-sm font-medium text-foreground" htmlFor={selectId}>
        {label}
      </label>
      <select
        id={selectId}
        className={SELECT_CLASSES}
        value={value}
        onChange={onChange}
        disabled={disabled}
      >
        {CANALES_NOTIFICACION.map((canal) => (
          <option key={canal.value} value={canal.value}>
            {canal.label}
          </option>
        ))}
      </select>
    </div>
  );
}
