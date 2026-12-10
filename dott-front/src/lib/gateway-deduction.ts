import type { GatewayAnticipation, GatewayPlan } from "@/lib/api/calculator-types";

/**
 * Días corridos en el peor caso (venta de jueves/viernes, sin feriados) hasta acreditar a
 * `businessDays` días hábiles: cada 5 hábiles se suma un fin de semana. 2 → 4, 8 → 12.
 * Igual que el back (precio-cuota.helper.ts).
 */
export function worstCaseCalendarDays(businessDays: number): number {
  return businessDays + 2 * Math.ceil(businessDays / 5);
}

/**
 * Anticipación para un plan: si el plan tiene plazo propio (p. ej. Getnet crédito en 1 pago, 8 días
 * hábiles), reemplaza el de la pasarela y los días fijos pasan a ser el peor caso de ese plazo.
 */
export function anticipationForPlan(
  anticipation: GatewayAnticipation | null | undefined,
  plan: Pick<GatewayPlan, "settlementBusinessDays"> | null | undefined
): GatewayAnticipation | undefined {
  if (!anticipation) return undefined;
  const businessDays = Number(plan?.settlementBusinessDays);
  if (!Number.isInteger(businessDays) || businessDays <= 0) return anticipation;
  return { ...anticipation, settlementBusinessDays: businessDays, days: worstCaseCalendarDays(businessDays) };
}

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

/** Fecha local como "YYYY-MM-DD" (sin pasar por UTC, para no correrse de día). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** "YYYY-MM-DD" → Date local a las 12:00 (evita saltos por cambio de horario). */
export function fromIsoDate(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Number.isNaN(date.getTime()) ? null : date;
}

export type SettlementInfo = {
  /** Días corridos entre la venta y la acreditación estándar (los que se adelantan). */
  days: number;
  settlementDate: Date;
  /** Feriados que cayeron en el medio. */
  holidaysInBetween: string[];
};

/**
 * Días de adelanto de la acreditación inmediata: la estándar llega `businessDays` días hábiles
 * después de la venta (sin contar el día de la venta; no son hábiles sábados, domingos ni
 * feriados), y se cobran los días corridos hasta esa fecha.
 * Ej. de Getnet: venta lunes 03/08 + 8 días hábiles → jueves 13/08 = 10 días corridos.
 */
export function settlementInfo(
  saleDate: Date,
  businessDays: number,
  holidays: Iterable<string>
): SettlementInfo {
  const holidaySet = new Set(holidays);
  const current = new Date(saleDate.getFullYear(), saleDate.getMonth(), saleDate.getDate(), 12);
  const holidaysInBetween: string[] = [];
  let counted = 0;
  let days = 0;
  while (counted < businessDays && days < 60) {
    current.setDate(current.getDate() + 1);
    days++;
    const iso = toIsoDate(current);
    const weekend = current.getDay() === 0 || current.getDay() === 6;
    if (holidaySet.has(iso)) {
      if (!weekend) holidaysInBetween.push(iso);
      continue;
    }
    if (!weekend) counted++;
  }
  return { days, settlementDate: current, holidaysInBetween };
}

/**
 * Anticipación a usar para una venta en `saleDate`: si la pasarela define el plazo en días
 * hábiles, reemplaza los días fijos por los reales de esa fecha. Si no, la deja como está.
 */
export function anticipationForSaleDate(
  anticipation: GatewayAnticipation | null | undefined,
  saleDate: Date,
  holidays: Iterable<string>
): { anticipation: GatewayAnticipation | undefined; settlement: SettlementInfo | null } {
  if (!anticipation) return { anticipation: undefined, settlement: null };
  const businessDays = Number(anticipation.settlementBusinessDays);
  if (!Number.isFinite(businessDays) || businessDays <= 0) {
    return { anticipation, settlement: null };
  }
  const settlement = settlementInfo(saleDate, businessDays, holidays);
  return { anticipation: { ...anticipation, days: settlement.days }, settlement };
}
