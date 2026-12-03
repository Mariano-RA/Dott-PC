"use client";

import { useEffect, useMemo, useState } from "react";
import { fetchCalculatorConfig, gatewayDisplayLabel } from "@/lib/api";
import type {
  CalculatorConfig,
  GatewayConfigCalc,
  GatewayCost,
  CalculatorRates,
} from "@/lib/api/calculator-types";
import {
  anticipationForPlan,
  anticipationForSaleDate,
  anticipationRateWithVat,
  fromIsoDate,
  toIsoDate,
  totalDeductionWithAnticipation,
} from "@/lib/gateway-deduction";

export type GatewayKey = string;

function parseNumber(value: string): number {
  if (!value) return 0;
  const normalized = value.replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatCurrency(value: number): string {
  return value.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

type CostItem = { label: string; ratePct: number; amount: number; vatPct?: number };
export type CalculationBreakdown = {
  costsLabel: string;
  costsDetail: string;
  costsRatePct: number;
  costsAmount: number;
  costsItems?: CostItem[];
  planBlockLabel?: string;
  planLabel?: string;
  planRatePct?: number;
  planAmount?: number;
  planVatPct?: number;
  /** Anticipación (pago inmediato): % sobre el neto restante, no sobre el bruto. */
  anticipationLabel?: string;
  anticipationRatePct?: number;
  anticipationVatPct?: number;
  anticipationAmount?: number;
  /** Acreditación estándar que se adelanta (solo si la pasarela define el plazo en días hábiles). */
  settlementDate?: Date;
  settlementHolidays?: string[];
};

export type CalculationResult = {
  commissionRate: number;
  totalDeductionRate: number;
  grossToCharge: number;
  commissionAmount: number;
  vatOnCommissionAmount: number;
  totalDeductionAmount: number;
  netReceivedAmount: number;
  effectiveMarkupOverNet: number;
  breakdown?: CalculationBreakdown;
};

export function useCalculatorLogic() {
  const [netAmountInput, setNetAmountInput] = useState("100");
  const [selectedPaymentOption, setSelectedPaymentOption] = useState<string>("3");
  const [selectedGateway, setSelectedGateway] = useState<string>("tacataca");
  const [config, setConfig] = useState<CalculatorConfig | null>(null);
  const [loadingRates, setLoadingRates] = useState(true);
  // Fecha de la venta: define cuántos días se adelanta la acreditación (fines de semana y feriados).
  const [saleDateInput, setSaleDateInput] = useState<string>(() => toIsoDate(new Date()));

  useEffect(() => {
    let cancelled = false;
    setLoadingRates(true);
    fetchCalculatorConfig().then((data) => {
      if (!cancelled) {
        setConfig(data);
        const keys = Object.keys(data.gateways);
        const preferred =
          (data.displayGatewayKey && data.gateways[data.displayGatewayKey]
            ? data.displayGatewayKey
            : keys[0]) || "tacataca";
        setSelectedGateway((prev) => (data.gateways[prev] ? prev : preferred));
        setLoadingRates(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveConfig: CalculatorConfig = useMemo(() => {
    if (config) return config;
    return {
      flat: { cardFee: 1.8, advanceFee: 6, vat: 21 },
      gateways: {},
    };
  }, [config]);

  const gatewayOptions = useMemo(
    () =>
      Object.entries(effectiveConfig.gateways).map(([key, g]) => ({
        key,
        label: gatewayDisplayLabel(key, g?.label),
      })),
    [effectiveConfig.gateways]
  );

  const paymentOptions = useMemo(() => {
    const g = effectiveConfig.gateways[selectedGateway];
    const plans = g?.plans?.length ? g.plans : [];
    return plans.map((p) => ({ key: p.planKey, label: p.label }));
  }, [effectiveConfig.gateways, selectedGateway]);

  useEffect(() => {
    const validKeys = paymentOptions.map((o) => o.key);
    if (validKeys.length > 0 && !validKeys.includes(selectedPaymentOption)) {
      setSelectedPaymentOption(validKeys[0]);
    }
  }, [selectedGateway, paymentOptions, selectedPaymentOption]);

  const rates: CalculatorRates = useMemo(() => {
    const g = effectiveConfig.gateways[selectedGateway];
    const vat = g?.vat ?? effectiveConfig.flat.vat;
    if (g?.costs?.length) {
      const sum = g.costs.reduce((s, c) => s + c.value, 0);
      return { cardFee: sum, advanceFee: 0, cost24h: 0, vat };
    }
    return {
      cardFee: g?.cardFee ?? effectiveConfig.flat.cardFee,
      advanceFee: g?.advanceFee ?? effectiveConfig.flat.advanceFee,
      cost24h: g?.cost24h ?? 0,
      vat,
    };
  }, [effectiveConfig, selectedGateway]);

  const desiredNetAmount = useMemo(
    () => parseNumber(netAmountInput),
    [netAmountInput]
  );

  const calculation: CalculationResult = useMemo(() => {
    const g = effectiveConfig.gateways[selectedGateway] as
      | GatewayConfigCalc
      | undefined;
    const costsArr = g?.costs;
    const hasCostsArray = Array.isArray(costsArr) && costsArr.length > 0;

    const gatewayVat = g?.vat ?? rates.vat;
    const gatewayVatRate = gatewayVat / 100;

    const plans = g?.plans?.length ? g.plans : [];
    const plan = plans.find((p) => p.planKey === selectedPaymentOption);
    const planRate = (plan?.rate ?? 0) / 100;

    // Calculate costs rate and deduction rate with per-item VAT support
    const hasPerItemVat = hasCostsArray && costsArr!.some((c: GatewayCost) => c.vat != null);

    let costsRate: number;
    // Deducción de los costos que se calculan sobre el bruto (sin la anticipación).
    let grossBasedDeductionRate: number;

    if (hasPerItemVat) {
      // Per-item VAT: each cost has its own VAT, plan uses gateway VAT
      costsRate = costsArr!.reduce((s: number, c: GatewayCost) => s + c.value, 0) / 100;
      const totalCostsDeduction = costsArr!.reduce(
        (s: number, c: GatewayCost) => s + (c.value / 100) * (1 + ((c.vat ?? gatewayVat) / 100)),
        0
      );
      grossBasedDeductionRate = totalCostsDeduction + planRate * (1 + gatewayVatRate);
    } else {
      // Legacy: unified VAT for everything
      costsRate = hasCostsArray
        ? costsArr!.reduce((s, c) => s + c.value, 0) / 100
        : selectedGateway === "mercadopago"
          ? (g?.instantRate ?? 6.6) / 100
          : rates.cardFee / 100 + rates.advanceFee / 100 + rates.cost24h / 100;
      grossBasedDeductionRate = (costsRate + planRate) * (1 + gatewayVatRate);
    }

    // Anticipación: tasa diaria × días, sobre el neto que queda tras los costos anteriores.
    // Con plazo en días hábiles, los días salen de la fecha de venta; si no, se usan los fijos.
    const { anticipation, settlement } = anticipationForSaleDate(
      anticipationForPlan(g?.anticipation, plan),
      fromIsoDate(saleDateInput) ?? new Date(),
      effectiveConfig.holidays ?? []
    );
    const anticipationWithVat = anticipationRateWithVat(anticipation, gatewayVat);
    const totalDeductionRate = totalDeductionWithAnticipation(
      grossBasedDeductionRate,
      anticipationWithVat
    );

    if (totalDeductionRate >= 1) {
      return {
        commissionRate: costsRate + planRate,
        totalDeductionRate,
        grossToCharge: 0,
        commissionAmount: 0,
        vatOnCommissionAmount: 0,
        totalDeductionAmount: 0,
        netReceivedAmount: 0,
        effectiveMarkupOverNet: 0,
      };
    }

    const grossToCharge =
      desiredNetAmount > 0 ? desiredNetAmount / (1 - totalDeductionRate) : 0;
    const commissionRate = costsRate + planRate;
    const commissionAmount = grossToCharge * commissionRate;
    const vatOnCommissionAmount = commissionAmount * gatewayVatRate;
    const anticipationAmount = grossToCharge * (1 - grossBasedDeductionRate) * anticipationWithVat;
    const totalDeductionAmount = commissionAmount + vatOnCommissionAmount + anticipationAmount;
    const netReceivedAmount = grossToCharge - totalDeductionAmount;
    const effectiveMarkupOverNet =
      desiredNetAmount > 0
        ? (grossToCharge / desiredNetAmount - 1) * 100
        : 0;

    const base: CalculationResult = {
      commissionRate,
      totalDeductionRate,
      grossToCharge,
      commissionAmount,
      vatOnCommissionAmount,
      totalDeductionAmount,
      netReceivedAmount,
      effectiveMarkupOverNet,
    };

    if (grossToCharge <= 0) return base;

    const planLabel = plan?.label ?? `${selectedPaymentOption} cuotas`;
    const planAmount = grossToCharge * planRate * (1 + gatewayVatRate);

    let costsAmount: number;
    let costsItems: CostItem[];

    if (hasPerItemVat) {
      costsAmount = costsArr!.reduce(
        (s: number, c: GatewayCost) =>
          s + grossToCharge * (c.value / 100) * (1 + ((c.vat ?? gatewayVat) / 100)),
        0
      );
      costsItems = costsArr!.map((c: GatewayCost) => ({
        label: c.label || c.id,
        ratePct: c.value,
        vatPct: c.vat ?? gatewayVat,
        amount:
          grossToCharge * (c.value / 100) * (1 + ((c.vat ?? gatewayVat) / 100)),
      }));
    } else if (hasCostsArray && costsArr!.length > 0) {
      costsAmount = grossToCharge * costsRate * (1 + gatewayVatRate);
      costsItems = costsArr!.map((c: GatewayCost) => ({
        label: c.label || c.id,
        ratePct: c.value,
        amount:
          grossToCharge * (c.value / 100) * (1 + gatewayVatRate),
      }));
    } else if (selectedGateway === "mercadopago") {
      costsAmount = grossToCharge * costsRate * (1 + gatewayVatRate);
      costsItems = [
        {
          label: "Costo por cobro",
          ratePct: costsRate * 100,
          amount: costsAmount,
        },
      ];
    } else {
      costsAmount = grossToCharge * costsRate * (1 + gatewayVatRate);
      costsItems = [
        ...(rates.cardFee
          ? [
              {
                label: "Uso de tarjeta",
                ratePct: rates.cardFee,
                amount:
                  grossToCharge *
                  (rates.cardFee / 100) *
                  (1 + gatewayVatRate),
              },
            ]
          : []),
        ...(rates.advanceFee
          ? [
              {
                label: "Anticipo",
                ratePct: rates.advanceFee,
                amount:
                  grossToCharge *
                  (rates.advanceFee / 100) *
                  (1 + gatewayVatRate),
              },
            ]
          : []),
        ...(rates.cost24h
          ? [
              {
                label: "Costo por cobro a 24hs",
                ratePct: rates.cost24h,
                amount:
                  grossToCharge *
                  (rates.cost24h / 100) *
                  (1 + gatewayVatRate),
              },
            ]
          : []),
      ].filter((x) => x.ratePct > 0);
    }

    return {
      ...base,
      breakdown: {
        costsLabel: "Costos y comisiones",
        costsDetail: formatPercent(costsRate * 100) + " + IVA",
        costsRatePct: costsRate * 100,
        costsAmount,
        costsItems: costsItems.length > 0 ? costsItems : undefined,
        planBlockLabel: "Costo por cuotas",
        planLabel,
        planRatePct: planRate * 100,
        planAmount,
        planVatPct: hasPerItemVat ? gatewayVat : undefined,
        ...(anticipationWithVat > 0 && anticipation
          ? {
              anticipationLabel: `Anticipación (${anticipation.days} días × ${formatPercent(
                anticipation.dailyRate
              )}/día, sobre el neto)`,
              anticipationRatePct: anticipation.dailyRate * anticipation.days,
              anticipationVatPct: anticipation.vat ?? gatewayVat,
              anticipationAmount,
              ...(settlement
                ? {
                    settlementDate: settlement.settlementDate,
                    settlementHolidays: settlement.holidaysInBetween,
                  }
                : {}),
            }
          : {}),
      },
    };
  }, [
    desiredNetAmount,
    selectedPaymentOption,
    selectedGateway,
    effectiveConfig.gateways,
    effectiveConfig.holidays,
    saleDateInput,
    rates,
  ]);

  return {
    netAmountInput,
    setNetAmountInput,
    selectedPaymentOption,
    setSelectedPaymentOption,
    selectedGateway,
    setSelectedGateway,
    saleDateInput,
    setSaleDateInput,
    gatewayOptions,
    paymentOptions,
    calculation,
    loadingRates,
    formatCurrency,
    formatPercent,
  };
}
