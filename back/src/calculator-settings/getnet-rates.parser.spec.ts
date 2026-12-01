import { parseGetnetFees, parseGetnetInstallmentRates } from "./getnet-rates.parser";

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

// Fragmento con la estructura real de getnet.net/ar/aranceles (diciembre 2026).
const feesTable = (cuotasInmediata = "3,06%") => `
<table><tbody><tr><th scope="row">MEDIOS DE PAGO</th><th><p>ACREDITACIÓN</p><p>INMEDIATA ⁴</p></th>
<th><p>ACREDITACIÓN ANTICIPADA</p><p>(24 HORAS HÁBILES)</p></th><th><p>PLAZO</p><p>ESTÁNDAR ⁵</p></th></tr>
<tr><th scope="col">QR dinero en cuenta <b>¹</b></th><td><span><b>0,80% </b>&#43; IVA</span></td><td>-</td><td>-</td></tr>
<tr><th scope="col">Tarjetas de débito</th><td><b>Hasta 1,53% </b>&#43; IVA</td><td><b>Hasta 1% </b>&#43; IVA</td>
<td><p><b>Hasta 1% </b>&#43; IVA<br /><span>(1 día hábil)</span></p></td></tr>
<tr><th scope="col">Tarjetas de crédito ²<br />en 1 pago</th><td><b>Hasta 7,28% </b>&#43; IVA</td><td><b>Hasta 6,75%</b> &#43; IVA</td>
<td><span><b>Hasta 2%</b> &#43; IVA <br /> </span><span>(8 días hábiles)</span></td></tr>
<tr><th scope="col">Tarjetas de crédito<br />en cuotas ³</th><td><b>Hasta ${cuotasInmediata}</b> &#43; IVA</td><td><b>Hasta 2,53%</b> &#43; IVA</td>
<td><span><b>Hasta 2%</b> &#43; IVA<br /> </span><span>(2 días hábiles)</span></td></tr></tbody></table>
<div class="table__legend"><i>Para la anticipación, se tiene en cuenta el monto base de $48.790 resultado del descuento
del arancel, y se calcula 0,53% de anticipación, multiplicado por 10 días corridos por sábado y domingo.</i></div>`;

describe("parseGetnetFees", () => {
  it("lee arancel y plazo de cuotas, y deduce la tasa diaria de la fila de 1 pago", () => {
    const fees = parseGetnetFees(feesTable() + table(20));
    expect(fees.installments).toEqual({
      immediate: 3.06,
      advance24h: 2.53,
      standard: 2,
      settlementBusinessDays: 2,
    });
    expect(fees.onePayment?.settlementBusinessDays).toBe(8);
    expect(fees.dailyRate).toBeCloseTo(0.528, 4);
  });

  it("descarta la tasa diaria si no coincide con la fila de cuotas", () => {
    const fees = parseGetnetFees(feesTable("4,50%"));
    expect(fees.dailyRate).toBeNull();
    expect(fees.dailyRateSource).toMatch(/no coincide/);
  });

  it("falla si no está la tabla de medios de pago", () => {
    expect(() => parseGetnetFees(table(20))).toThrow(/Medios de pago/);
  });
});
