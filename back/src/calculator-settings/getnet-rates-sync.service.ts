import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { EventLogService } from "src/shared/event-log.service";
import { CalculatorSettingsService } from "./calculator-settings.service";
import {
  GetnetPublishedFees,
  parseGetnetFees,
  parseGetnetInstallmentRates,
} from "./getnet-rates.parser";

const GETNET_RATES_URL = "https://www.getnet.net/ar/aranceles";
const GETNET_GATEWAY_KEY = "getnet";

export type FeeCheckItem = {
  field: "arancel" | "dailyRate" | "settlementBusinessDays";
  label: string;
  configured: number | null;
  published: number | null;
  differs: boolean;
  note?: string;
};

export type FeeCheck = { items: FeeCheckItem[]; differs: boolean } | { error: string };

/**
 * Mantiene al día las tasas de cuotas de Getnet leyendo su página pública de aranceles, y compara
 * (sin modificar) arancel, tasa diaria de anticipación y plazo de acreditación con lo cargado:
 * la página publica máximos ("Hasta X%") y lo negociado puede ser menor.
 */
@Injectable()
export class GetnetRatesSyncService {
  private readonly logger = new Logger(GetnetRatesSyncService.name);

  constructor(
    private readonly calculatorSettingsService: CalculatorSettingsService,
    private readonly eventLogService: EventLogService
  ) {}

  /**
   * Cada 2 días a las 04:00 (días impares del mes; entre el 31 y el 1 corre dos días seguidos).
   * Nunca lanza: un fallo queda en el log de eventos y se conservan las tasas actuales.
   */
  @Cron("0 4 */2 * *")
  async scheduledSync() {
    try {
      await this.sync();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Sincronización de tasas Getnet fallida: ${message}`);
      await this.eventLogService.warn(
        "calculadora",
        "sync_plan_rates_failed",
        `No se pudieron actualizar las tasas de Getnet: ${message}`
      );
    }
  }

  async sync(options: { dryRun?: boolean } = {}) {
    const response = await fetch(GETNET_RATES_URL, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; rate-sync)" },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      throw new Error(`Getnet respondió ${response.status} al pedir los aranceles.`);
    }
    const html = await response.text();
    const published = parseGetnetInstallmentRates(html);
    const result = await this.calculatorSettingsService.syncPlanRates(
      GETNET_GATEWAY_KEY,
      published,
      options
    );
    const feeCheck = await this.checkFees(html);
    return { ...result, feeCheck };
  }

  /** Compara arancel, tasa diaria y plazo publicados con la config. No escribe nada; si difieren, avisa. */
  private async checkFees(html: string): Promise<FeeCheck> {
    let fees: GetnetPublishedFees;
    try {
      fees = parseGetnetFees(html);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.eventLogService.warn(
        "calculadora",
        "sync_fees_failed",
        `No se pudieron leer los aranceles de Getnet: ${message}`
      );
      return { error: message };
    }

    const settings = await this.calculatorSettingsService.getSettings();
    const gateway = (settings.gateways?.[GETNET_GATEWAY_KEY] ?? {}) as {
      costs?: { id?: string; value?: number }[];
      anticipation?: { dailyRate?: number; settlementBusinessDays?: number };
    };
    const costs = Array.isArray(gateway.costs) ? gateway.costs : [];
    const arancel = costs.find((c) => c?.id === "arancel") ?? costs[0];
    const num = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

    const compare = (
      field: FeeCheckItem["field"],
      label: string,
      configured: number | null,
      published: number | null,
      tolerance: number,
      note?: string
    ): FeeCheckItem => ({
      field,
      label,
      configured,
      published,
      differs: published !== null && (configured === null || Math.abs(configured - published) > tolerance),
      ...(note ? { note } : {}),
    });

    const items = [
      compare(
        "arancel",
        "Arancel crédito en cuotas, plazo estándar (%)",
        num(arancel?.value),
        fees.installments.standard,
        0.001,
        "La página publica el máximo (\"Hasta\"); si negociaste menos, no lo cambies."
      ),
      compare(
        "dailyRate",
        "Tasa diaria de anticipación (%)",
        num(gateway.anticipation?.dailyRate),
        fees.dailyRate,
        0.005,
        fees.dailyRateSource ?? undefined
      ),
      compare(
        "settlementBusinessDays",
        "Plazo de acreditación en cuotas (días hábiles)",
        num(gateway.anticipation?.settlementBusinessDays),
        fees.installments.settlementBusinessDays,
        0
      ),
    ];
    const differs = items.some((i) => i.differs);
    if (differs) {
      const detail = items
        .filter((i) => i.differs)
        .map((i) => `${i.label}: cargado ${i.configured ?? "—"}, publicado ${i.published}`)
        .join("; ");
      await this.eventLogService.warn(
        "calculadora",
        "sync_fees_differ",
        `Getnet publica valores distintos a los cargados. ${detail}`,
        { items }
      );
    }
    return { items, differs };
  }
}
