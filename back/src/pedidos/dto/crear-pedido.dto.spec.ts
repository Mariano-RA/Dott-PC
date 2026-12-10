import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { CrearPedidoDto } from "./crear-pedido.dto";

async function errores(cuerpo: Record<string, unknown>): Promise<string[]> {
  const instancia = plainToInstance(CrearPedidoDto, cuerpo);
  // Mismas opciones que el ValidationPipe global de main.ts.
  const resultado = await validate(instancia, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return resultado.map((e) => e.property);
}

const retiro = {
  items: [{ productoId: 10, cantidad: 1 }],
  modalidadEntrega: "RETIRO",
};

const envio = {
  items: [{ productoId: 10, cantidad: 1 }],
  modalidadEntrega: "ENVIO",
  direccionId: 3,
};

const itemsDe = (cantidad: number) =>
  Array.from({ length: cantidad }, (_, i) => ({ productoId: i + 1, cantidad: 1 }));

describe("CrearPedidoDto (C7)", () => {
  // CA-3
  it("CA-3: acepta un retiro y un envío válidos", async () => {
    await expect(errores(retiro)).resolves.toEqual([]);
    await expect(errores(envio)).resolves.toEqual([]);
    await expect(
      errores({ ...retiro, observaciones: "Paso a la tarde" })
    ).resolves.toEqual([]);
  });

  // CA-3
  it("CA-3: acepta 50 ítems y cantidades de 1 a 99", async () => {
    await expect(errores({ ...retiro, items: itemsDe(50) })).resolves.toEqual([]);
    await expect(
      errores({ ...retiro, items: [{ productoId: 1, cantidad: 99 }] })
    ).resolves.toEqual([]);
  });

  // CA-3
  it.each([
    ["ítems vacíos", { items: [] }, "items"],
    ["ítems ausentes", { items: undefined }, "items"],
    ["más de 50 ítems", { items: itemsDe(51) }, "items"],
    [
      "productoId repetido",
      {
        items: [
          { productoId: 1, cantidad: 1 },
          { productoId: 1, cantidad: 2 },
        ],
      },
      "items",
    ],
    ["cantidad 0", { items: [{ productoId: 1, cantidad: 0 }] }, "items"],
    ["cantidad 100", { items: [{ productoId: 1, cantidad: 100 }] }, "items"],
    ["cantidad no entera", { items: [{ productoId: 1, cantidad: 1.5 }] }, "items"],
    ["cantidad ausente", { items: [{ productoId: 1 }] }, "items"],
    ["productoId no entero", { items: [{ productoId: "1", cantidad: 1 }] }, "items"],
    ["ítem que no es objeto", { items: [7] }, "items"],
    ["modalidad inválida", { modalidadEntrega: "DRON" }, "modalidadEntrega"],
    ["observaciones de 501", { observaciones: "x".repeat(501) }, "observaciones"],
  ])("CA-3: rechaza %s", async (_caso, cambios, campo) => {
    await expect(errores({ ...retiro, ...cambios })).resolves.toContain(campo);
  });

  // CA-3
  it("CA-3: rechaza ENVIO sin direccionId o con uno inválido", async () => {
    await expect(
      errores({ ...envio, direccionId: undefined })
    ).resolves.toContain("direccionId");
    await expect(errores({ ...envio, direccionId: 0 })).resolves.toContain(
      "direccionId"
    );
  });

  // CA-3
  it("CA-3: con RETIRO no exige ni valida direccionId", async () => {
    await expect(errores({ ...retiro, direccionId: "x" })).resolves.toEqual([]);
  });

  // CA-3
  it("CA-3: rechaza precios en el ítem: el cliente solo manda productoId y cantidad", async () => {
    await expect(
      errores({
        ...retiro,
        items: [{ productoId: 10, cantidad: 1, precioUnitario: 1 }],
      })
    ).resolves.toContain("items");
  });

  // CA-3
  it("CA-3: rechaza total, estado o dueño en el cuerpo", async () => {
    const campos = await errores({
      ...retiro,
      total: 1,
      estado: "ENTREGADO",
      clienteSub: "auth0|otro",
    });
    expect(campos).toEqual(
      expect.arrayContaining(["total", "estado", "clienteSub"])
    );
  });
});
