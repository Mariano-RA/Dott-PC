"use client";

import { useCallback, useState } from "react";

const ALERTA_CERRADA = { show: false, message: "", type: "error" };

/** Estado del `Alert` que usan las secciones de "Mi cuenta". */
export function useAlerta() {
  const [alerta, setAlerta] = useState(ALERTA_CERRADA);

  const showError = useCallback((message) => {
    setAlerta({ show: true, message, type: "error" });
  }, []);

  const showSuccess = useCallback((message) => {
    setAlerta({ show: true, message, type: "success" });
  }, []);

  const handleCloseAlert = useCallback(() => {
    setAlerta((prev) => ({ ...prev, show: false }));
  }, []);

  return { alerta, showError, showSuccess, handleCloseAlert };
}
