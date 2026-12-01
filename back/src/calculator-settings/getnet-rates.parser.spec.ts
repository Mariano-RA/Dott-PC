import { parseGetnetInstallmentRates } from "./getnet-rates.parser";

const row = (n: number, rate: string, tna = "55%") =>
  `<tr><td style="text-align: center;">${n}</td><td>${rate}</td><td>${tna}</td><td>1,1000</td><td>1,2000</td></tr>`;

function table(count: number): string {
  let html = "<table><tr><th>Cuotas</th><th>Tasa directa</th><th>TNA</th><th>Bancario</th><th>No bancario</th></tr>";
  for (let n = 2; n < 2 + count; n++) {
    html += row(n, `${(n * 1.7).toFixed(2).replace(".", ",")}%`);
  }
  return html + "</table>";
}

describe("parseGetnetInstallmentRates", () => {
  it("lee tasa directa por cantidad de cuotas", () => {
    const rates = parseGetnetInstallmentRates(table(20));
    expect(Object.keys(rates)).toHaveLength(20);
    expect(rates[7]).toBeCloseTo(11.9, 5);
  });

  it("ignora otras tablas (aranceles por medio de pago)", () => {
    const other = "<table><tr><td>Tarjetas de débito</td><td>1,53%</td><td>1%</td><td>1%</td></tr></table>";
    expect(Object.keys(parseGetnetInstallmentRates(other + table(20)))).toHaveLength(20);
  });

  it("falla si hay muy pocas filas", () => {
    expect(() => parseGetnetInstallmentRates(table(5))).toThrow(/formato esperado/);
  });

  it("falla si las tasas no son crecientes", () => {
    const bad = table(20).replace("<td>8,50%</td>", "<td>1,00%</td>");
    expect(() => parseGetnetInstallmentRates(bad)).toThrow(/creciente/);
  });
});
