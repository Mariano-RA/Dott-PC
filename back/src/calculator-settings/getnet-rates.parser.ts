/**
 * Lee la tabla "Tasas por financiamiento" de https://www.getnet.net/ar/aranceles.
 * Cada fila es: Cuotas | Tasa directa | TNA | Coef. emisor bancario | Coef. emisor no bancario.
 * Devuelve { [cuotas]: tasaDirectaPorcentaje }. Lanza error si la tabla no parece la esperada,
 * para que un cambio de diseño de la web no termine pisando las tasas con datos basura.
 */

const MIN_INSTALLMENT = 2;
const MAX_INSTALLMENT = 24;
const MIN_ROWS = 15;

function cellText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePercent(text: string): number | null {
  const m = /^(\d{1,3}(?:[.,]\d+)?)\s*%$/.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function parseGetnetInstallmentRates(html: string): Record<number, number> {
  const rates: Record<number, number> = {};
  const rowRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRe.exec(html)) !== null) {
    const cells: string[] = [];
    const cellRe = /<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRe.exec(rowMatch[1])) !== null) {
      cells.push(cellText(cellMatch[1]));
    }
    if (cells.length < 5 || !/^\d{1,2}$/.test(cells[0])) continue;

    const installments = Number(cells[0]);
    const rate = parsePercent(cells[1]);
    const tna = parsePercent(cells[2]);
    if (
      installments < MIN_INSTALLMENT ||
      installments > MAX_INSTALLMENT ||
      rate === null ||
      tna === null
    ) {
      continue;
    }
    rates[installments] = rate;
  }

  const counts = Object.keys(rates).map(Number).sort((a, b) => a - b);
  if (counts.length < MIN_ROWS) {
    throw new Error(
      `La tabla de tasas de Getnet no tiene el formato esperado (${counts.length} filas válidas, mínimo ${MIN_ROWS}).`
    );
  }
  for (let i = 1; i < counts.length; i++) {
    if (rates[counts[i]] <= rates[counts[i - 1]]) {
      throw new Error(
        `La tabla de tasas de Getnet no es creciente en ${counts[i]} cuotas; se descarta por seguridad.`
      );
    }
  }
  return rates;
}
