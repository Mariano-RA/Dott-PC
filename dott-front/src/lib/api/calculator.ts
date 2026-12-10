/**
 * Servicio cliente para la configuración de la calculadora.
 * Devuelve datos tipados y normalizados.
 */

import { api } from "@/constants/routes";
import type {
  CalculatorConfig,
  GatewayConfigCalc,
  GatewayAnticipation,
  GatewayCost,
  GatewayPlan,
} from "./calculator-types";

function toNum(x: unknown): number {
  if (typeof x === "number" && Number.isFinite(x)) return x;
  if (typeof x === "string") {
    const n = Number(String(x).replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function parsePlans(arr: unknown): GatewayPlan[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((p) => p && typeof (p as { planKey?: unknown }).planKey === "string")
    .map((p) => {
      const item = p as { planKey?: string; label?: string; rate?: unknown; settlementBusinessDays?: unknown };
      const settlementBusinessDays = toNum(item.settlementBusinessDays);
      return {
        planKey: String(item.planKey),
        label: typeof item.label === "string" ? item.label : String(item.planKey ?? ""),
        rate: toNum(item.rate),
        ...(Number.isInteger(settlementBusinessDays) && settlementBusinessDays > 0
          ? { settlementBusinessDays }
          : {}),
      };
    })
    .filter((p) => p.planKey.trim());
}

function parseCosts(arr: unknown): GatewayCost[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((c) => c && typeof (c as { id?: unknown }).id === "string")
    .map((c) => {
      const item = c as { id?: string; label?: string; value?: unknown; vat?: unknown };
      return {
        id: String(item.id),
        label: typeof item.label === "string" ? item.label : String(item.id ?? ""),
        value: toNum(item.value),
        vat: item.vat != null ? toNum(item.vat) : undefined,
      };
    });
}

const DEFAULT_RATES = { cardFee: 1.8, advanceFee: 6, vat: 21 };

const KNOWN_LABELS: Record<string, string> = {
  tacataca: "Taca-taca",
  payway: "Payway",
  mercadopago: "Mercadopago",
  getnet: "Getnet",
};

export function gatewayDisplayLabel(key: string, label?: string): string {
  const trimmed = String(label || "").trim();
  if (trimmed) return trimmed;
  return KNOWN_LABELS[key] || key;
}

function parseAnticipation(raw: unknown): GatewayAnticipation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as { dailyRate?: unknown; days?: unknown; vat?: unknown; settlementBusinessDays?: unknown };
  const dailyRate = toNum(obj.dailyRate);
  const days = toNum(obj.days);
  if (dailyRate <= 0 || days <= 0) return undefined;
  const settlementBusinessDays = toNum(obj.settlementBusinessDays);
  return {
    dailyRate,
    days,
    vat: obj.vat != null ? toNum(obj.vat) : undefined,
    ...(settlementBusinessDays > 0 ? { settlementBusinessDays } : {}),
  };
}

function buildGateway(g: unknown, key: string, flatVat: number): GatewayConfigCalc {
  if (!g || typeof g !== "object") return { label: gatewayDisplayLabel(key), vat: flatVat, plans: [] };
  const obj = g as Record<string, unknown>;
  const costs = parseCosts(obj.costs);
  const plans = parsePlans(obj.plans);
  const vat = obj.vat != null ? toNum(obj.vat) : flatVat;
  const label = gatewayDisplayLabel(key, typeof obj.label === "string" ? obj.label : undefined);
  const anticipation = parseAnticipation(obj.anticipation);
  if (costs.length > 0) return { label, costs, vat, plans, anticipation };
  if (obj.instantRate != null) return { label, instantRate: toNum(obj.instantRate), vat, plans, anticipation };
  if (obj.cost24h != null)
    return {
      label,
      cardFee: toNum(obj.cardFee ?? DEFAULT_RATES.cardFee),
      cost24h: toNum(obj.cost24h),
      vat,
      plans,
      anticipation,
    };
  if (obj.advanceFee != null || obj.cardFee != null) {
    return {
      label,
      cardFee: toNum(obj.cardFee ?? DEFAULT_RATES.cardFee),
      advanceFee: toNum(obj.advanceFee ?? DEFAULT_RATES.advanceFee),
      vat,
      plans,
      anticipation,
    };
  }
  return { label, vat, plans, anticipation };
}

/**
 * Obtiene la configuración de la calculadora desde el backend.
 * Devuelve datos normalizados y tipados; en caso de error devuelve configuración por defecto.
 */
export async function fetchCalculatorConfig(): Promise<CalculatorConfig> {
  try {
    const configRes = await fetch(api.nest.calculatorConfig);
    const configJson = configRes.ok ? await configRes.json() : null;

    const flat = {
      cardFee:
        configJson?.settings?.cardFee != null
          ? toNum(configJson.settings.cardFee)
          : DEFAULT_RATES.cardFee,
      advanceFee:
        configJson?.settings?.advanceFee != null
          ? toNum(configJson.settings.advanceFee)
          : DEFAULT_RATES.advanceFee,
      vat:
        configJson?.settings?.vat != null
          ? toNum(configJson.settings.vat)
          : DEFAULT_RATES.vat,
    };

    const raw =
      configJson?.settings?.gateways && typeof configJson.settings.gateways === "object"
        ? (configJson.settings.gateways as Record<string, unknown>)
        : {};

    const gateways: Record<string, GatewayConfigCalc> = {};
    for (const key of Object.keys(raw)) {
      gateways[key] = buildGateway(raw[key], key, flat.vat);
    }

    const displayGatewayKey =
      typeof configJson?.settings?.displayGatewayKey === "string"
        ? configJson.settings.displayGatewayKey
        : Object.keys(gateways)[0] ?? null;

    const holidays = Array.isArray(configJson?.settings?.holidays)
      ? (configJson.settings.holidays as unknown[]).filter(
          (d): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d)
        )
      : [];

    return { flat, gateways, displayGatewayKey, holidays };
  } catch {
    return {
      flat: {
        cardFee: DEFAULT_RATES.cardFee,
        advanceFee: DEFAULT_RATES.advanceFee,
        vat: DEFAULT_RATES.vat,
      },
      gateways: {},
      displayGatewayKey: null,
    };
  }
}
