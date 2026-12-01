import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { EventLogService } from "src/shared/event-log.service";
import { CalculatorSettingsService } from "./calculator-settings.service";
import { parseGetnetInstallmentRates } from "./getnet-rates.parser";

const GETNET_RATES_URL = "https://www.getnet.net/ar/aranceles";
const GETNET_GATEWAY_KEY = "getnet";

/** Mantiene al día las tasas de cuotas de Getnet leyendo su página pública de aranceles. */
@Injectable()
export class GetnetRatesSyncService {
  private readonly logger = new Logger(GetnetRatesSyncService.name);

  constructor(
    private readonly calculatorSettingsService: CalculatorSettingsService,
    private readonly eventLogService: EventLogService
  ) {}

  /** Lunes 04:00. Nunca lanza: un fallo queda en el log de eventos y se conservan las tasas actuales. */
  @Cron("0 4 * * 1")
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
    const published = parseGetnetInstallmentRates(await response.text());
    return this.calculatorSettingsService.syncPlanRates(GETNET_GATEWAY_KEY, published, options);
  }
}
