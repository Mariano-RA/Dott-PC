/**
 * Tipos para la configuración de la calculadora (API calculator-config).
 * Usados por el servicio calculator y por useCalculatorLogic.
 */

export type GatewayPlan = {
  planKey: string;
  label: string;
  rate: number;
  /** Plazo estándar propio del plan (días hábiles); reemplaza el de la pasarela. */
  settlementBusinessDays?: number;
};

export type GatewayCost = { id: string; label: string; value: number; vat?: number };

export type CalculatorRates = {
  cardFee: number;
  advanceFee: number;
  cost24h: number;
  vat: number;
};

/**
 * Costo de anticipación (pago inmediato): tasa diaria (%) × días de adelanto, calculada sobre el
 * NETO que queda después de los demás costos, más IVA (por defecto el de la pasarela).
 */
export type GatewayAnticipation = {
  dailyRate: number;
  /** Días fijos de adelanto: los usan catálogo y carrito (no se sabe cuándo se vende). */
  days: number;
  vat?: number;
  /** Plazo estándar en días hábiles: la calculadora cuenta los días reales según la fecha de venta. */
  settlementBusinessDays?: number;
};

/** Config unificada: costos editables (array) + IVA + planes. También soporta forma legacy. */
export type GatewayConfigCalc = {
  label?: string;
  costs?: GatewayCost[];
  vat: number;
  plans?: GatewayPlan[];
  anticipation?: GatewayAnticipation;
  cardFee?: number;
  advanceFee?: number;
  cost24h?: number;
  instantRate?: number;
};

export type CalculatorConfigFlat = {
  cardFee: number;
  advanceFee: number;
  vat: number;
};

export type CalculatorConfig = {
  flat: CalculatorConfigFlat;
  gateways: Record<string, GatewayConfigCalc>;
  displayGatewayKey?: string | null;
  /** Feriados nacionales ("YYYY-MM-DD") para contar días hábiles. */
  holidays?: string[];
};
