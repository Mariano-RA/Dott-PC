import type { GatewayAnticipation } from "@/lib/api/calculator-types";

/** Tasa de anticipación con IVA (fracción), o 0 si no está definida o es inválida. */
export function anticipationRateWithVat(
  anticipation: GatewayAnticipation | null | undefined,
  gatewayVat: number
): number {
  const dailyRate = Number(anticipation?.dailyRate);
  const days = Number(anticipation?.days);
  if (!Number.isFinite(dailyRate) || !Number.isFinite(days) || dailyRate <= 0 || days <= 0) {
    return 0;
  }
  const vat = anticipation?.vat != null && Number.isFinite(Number(anticipation.vat))
    ? Number(anticipation.vat)
    : gatewayVat;
  return ((dailyRate * days) / 100) * (1 + vat / 100);
}

/**
 * Deducción total como fracción del bruto: costos sobre el bruto (G) más la anticipación sobre el
 * neto restante => G + A × (1 − G). Misma fórmula que el back (precio-cuota.helper.ts).
 */
export function totalDeductionWithAnticipation(
  grossBasedDeduction: number,
  anticipationWithVat: number
): number {
  return grossBasedDeduction + anticipationWithVat * (1 - grossBasedDeduction);
}
