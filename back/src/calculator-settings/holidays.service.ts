import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";

const HOLIDAYS_URL = (year: number) => `https://api.argentinadatos.com/v1/feriados/${year}`;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Feriados nacionales de Argentina (incluye puentes turísticos, en los que los bancos no operan),
 * para calcular los días de adelanto de la acreditación inmediata.
 *
 * Se guardan en memoria: se cargan al iniciar y se refrescan todos los días. Si la API no responde
 * se conserva la última lista; sin ninguna lista, solo se descuentan los fines de semana.
 */
@Injectable()
export class HolidaysService implements OnModuleInit {
  private readonly logger = new Logger(HolidaysService.name);
  private readonly byYear = new Map<number, string[]>();

  onModuleInit() {
    // Sin await: no demorar el arranque del back por una API externa.
    void this.refresh();
  }

  @Cron("0 3 * * *")
  async refresh(): Promise<void> {
    const year = new Date().getFullYear();
    await Promise.all([year, year + 1].map((y) => this.loadYear(y)));
  }

  /** Feriados conocidos del año actual y el siguiente, como "YYYY-MM-DD" ordenados. */
  getHolidays(): string[] {
    return [...this.byYear.values()].flat().sort();
  }

  private async loadYear(year: number): Promise<void> {
    try {
      const response = await fetch(HOLIDAYS_URL(year), { signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error("respuesta sin formato de lista");
      const dates = data
        .map((item) => String((item as { fecha?: unknown })?.fecha ?? ""))
        .filter((fecha) => DATE_RE.test(fecha) && fecha.startsWith(`${year}-`));
      // Un año publicado tiene más de 10 feriados; menos es una respuesta rara o incompleta.
      if (dates.length < 10) throw new Error(`solo ${dates.length} feriados`);
      this.byYear.set(year, dates);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `No se pudieron cargar los feriados ${year}: ${message}. ` +
          (this.byYear.has(year) ? "Se conserva la lista anterior." : "Se cuentan solo fines de semana.")
      );
    }
  }
}
