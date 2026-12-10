import { calcularValorCuotasDesdeGateway, diasCorridosPeorCaso } from "./precio-cuota.helper";

describe("calcularValorCuotasDesdeGateway", () => {
  it("uses calculator formula with costs, vat and plan rate", () => {
    const result = calcularValorCuotasDesdeGateway(10000, {
      vat: 21,
      costs: [{ id: "cardFee", label: "Tarjeta", value: 1.8 }],
      plans: [{ planKey: "3", label: "3 cuotas", rate: 7.78 }],
    });
    expect(result).toHaveLength(1);
    const planRate = 7.78 / 100;
    const costsRate = 1.8 / 100;
    const totalDeduction = (costsRate + planRate) * 1.21;
    const expectedTotal = Math.round(10000 / (1 - totalDeduction));
    expect(result[0].Total).toBe(expectedTotal);
    expect(result[0].CantidadCuotas).toBe(3);
    expect(result[0].Cuota).toBe(Math.round(expectedTotal / 3));
  });

  it("applies anticipation on the net left after gross-based costs (Getnet 7 cuotas, liquidación 12/11/2026)", () => {
    // Venta real: bruto $199.000, neto acreditado $152.751,93 (descuento total 23,24%).
    const gateway = {
      vat: 21,
      costs: [{ id: "arancel", label: "Arancel", value: 2, vat: 21 }],
      anticipation: { dailyRate: 0.5278, days: 4 },
      plans: [{ planKey: "7", label: "7 cuotas", rate: 15.54 }],
    };
    const [plan] = calcularValorCuotasDesdeGateway(152751.93, gateway);
    expect(Math.abs(plan.Total - 199000)).toBeLessThan(30);
  });

  it("without anticipation keeps the previous result", () => {
    const base = {
      vat: 21,
      costs: [{ id: "arancel", label: "Arancel", value: 2, vat: 21 }],
      plans: [{ planKey: "7", label: "7 cuotas", rate: 15.54 }],
    };
    const [sin] = calcularValorCuotasDesdeGateway(100000, base);
    const [con] = calcularValorCuotasDesdeGateway(100000, {
      ...base,
      anticipation: { dailyRate: 0.5278, days: 0 },
    });
    expect(con.Total).toBe(sin.Total);
  });

  it("uses the plan's own settlement days for anticipation (Getnet crédito 1 pago: 8 días hábiles)", () => {
    expect(diasCorridosPeorCaso(2)).toBe(4);
    expect(diasCorridosPeorCaso(8)).toBe(12);
    const base = {
      vat: 21,
      costs: [{ id: "arancel", label: "Arancel", value: 2, vat: 21 }],
      anticipation: { dailyRate: 0.5278, days: 4, settlementBusinessDays: 2 },
    };
    const [onePayment, sevenWithOverride] = calcularValorCuotasDesdeGateway(100000, {
      ...base,
      plans: [
        { planKey: "1", label: "Crédito 1 pago", rate: 0, settlementBusinessDays: 8 },
        { planKey: "7", label: "7 cuotas", rate: 15.54 },
      ],
    });
    const [onePaymentWith12Days] = calcularValorCuotasDesdeGateway(100000, {
      ...base,
      anticipation: { dailyRate: 0.5278, days: 12 },
      plans: [{ planKey: "1", label: "1 pago", rate: 0 }],
    });
    const [sevenGatewayDays] = calcularValorCuotasDesdeGateway(100000, {
      ...base,
      plans: [{ planKey: "7", label: "7 cuotas", rate: 15.54 }],
    });
    expect(onePayment.Total).toBe(onePaymentWith12Days.Total);
    expect(sevenWithOverride.Total).toBe(sevenGatewayDays.Total);
  });

  it("returns empty when there are no plans", () => {
    expect(calcularValorCuotasDesdeGateway(10000, { vat: 21, plans: [] })).toEqual([]);
  });
});
