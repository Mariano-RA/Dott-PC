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

/** Aranceles publicados de un medio de pago (porcentajes "Hasta X% + IVA"). */
export type GetnetPublishedFee = {
  immediate: number | null;
  advance24h: number | null;
  standard: number | null;
  /** Plazo estándar de acreditación, en días hábiles. */
  settlementBusinessDays: number | null;
};

export type GetnetPublishedFees = {
  installments: GetnetPublishedFee;
  onePayment: GetnetPublishedFee | null;
  /** Tasa diaria de anticipación (%) deducida de la tabla, o la del ejemplo de la página. */
  dailyRate: number | null;
  dailyRateSource: string | null;
};

function parseFeeCell(text: string): number | null {
  const m = /(\d{1,2}(?:,\d+)?)\s*%/.exec(text);
  return m ? Number(m[1].replace(",", ".")) : null;
}

function parseBusinessDays(text: string): number | null {
  const m = /\((\d{1,2})\s*d[ií]as?\s*h[aá]bil(?:es)?\)/i.exec(text);
  return m ? Number(m[1]) : null;
}

/**
 * Lee la tabla "MEDIOS DE PAGO" (acreditación inmediata / anticipada / plazo estándar) y el ejemplo
 * de anticipación de https://www.getnet.net/ar/aranceles.
 *
 * La tasa diaria no figura como dato, pero sale de la fila "crédito en 1 pago":
 * (inmediata − estándar) / días corridos del ejemplo (p. ej. (7,28 − 2) / 10 = 0,528). Se valida
 * contra la fila de cuotas: (inmediata − estándar) / días hábiles tiene que dar lo mismo (±0,01).
 */
export function parseGetnetFees(html: string): GetnetPublishedFees {
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) ?? [];
  const table = tables.find((t) => /MEDIOS DE PAGO/i.test(cellText(t)));
  if (!table) {
    throw new Error('No se encontró la tabla "Medios de pago" en la página de aranceles de Getnet.');
  }

  const rows = new Map<string, GetnetPublishedFee>();
  for (const rowMatch of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...rowMatch[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) =>
      cellText(c[1])
    );
    if (cells.length < 4) continue;
    const label = cells[0].toLowerCase();
    const fee: GetnetPublishedFee = {
      immediate: parseFeeCell(cells[1]),
      advance24h: parseFeeCell(cells[2]),
      standard: parseFeeCell(cells[3]),
      settlementBusinessDays: parseBusinessDays(cells[3]),
    };
    if (/cr[eé]dito/.test(label) && /cuotas/.test(label)) rows.set("installments", fee);
    else if (/cr[eé]dito/.test(label) && /1 pago/.test(label)) rows.set("onePayment", fee);
  }

  const installments = rows.get("installments");
  if (!installments || installments.standard === null) {
    throw new Error('No se encontró la fila "Tarjetas de crédito en cuotas" con arancel estándar.');
  }
  const onePayment = rows.get("onePayment") ?? null;

  const legend = cellText(html);
  const example = /([\d,]+)\s*%\s*de anticipaci[oó]n,?\s*multiplicado por\s*(\d+)\s*d[ií]as corridos/i.exec(
    legend
  );
  const exampleRate = example ? Number(example[1].replace(",", ".")) : null;
  const exampleDays = example ? Number(example[2]) : null;

  let dailyRate: number | null = null;
  let dailyRateSource: string | null = null;
  if (onePayment?.immediate != null && onePayment.standard != null && exampleDays) {
    dailyRate = Math.round(((onePayment.immediate - onePayment.standard) / exampleDays) * 10000) / 10000;
    dailyRateSource = `(${onePayment.immediate} − ${onePayment.standard}) / ${exampleDays} días (crédito 1 pago)`;
  } else if (exampleRate !== null) {
    dailyRate = exampleRate;
    dailyRateSource = "ejemplo de la página";
  }

  if (dailyRate !== null && (dailyRate <= 0 || dailyRate > 2)) {
    dailyRate = null;
    dailyRateSource = "descartada: fuera de rango";
  }
  if (
    dailyRate !== null &&
    installments.immediate != null &&
    installments.settlementBusinessDays
  ) {
    const fromInstallments =
      (installments.immediate - installments.standard) / installments.settlementBusinessDays;
    if (Math.abs(fromInstallments - dailyRate) > 0.01) {
      dailyRate = null;
      dailyRateSource = `descartada: no coincide con la fila de cuotas (${fromInstallments.toFixed(4)})`;
    }
  }

  return { installments, onePayment, dailyRate, dailyRateSource };
}
