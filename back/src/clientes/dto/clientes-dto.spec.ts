import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { GuardarPerfilDto } from "./perfil.dto";
import { GuardarDireccionDto } from "./direccion.dto";

async function errores<T extends object>(
  tipo: new () => T,
  cuerpo: Record<string, unknown>
): Promise<string[]> {
  const instancia = plainToInstance(tipo, cuerpo);
  // Mismas opciones que el ValidationPipe global de main.ts.
  const resultado = await validate(instancia, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return resultado.map((e) => e.property);
}

const perfil = {
  nombre: "Ana",
  apellido: "García",
  telefono: "1155554444",
  canalNotificacion: "EMAIL",
};

const direccion = {
  alias: "Casa",
  calle: "Av. Siempre Viva",
  numero: "742",
  ciudad: "Rosario",
  provincia: "Santa Fe",
  codigoPostal: "2000",
};

describe("GuardarPerfilDto (C2)", () => {
  // CA-1
  it("CA-1: acepta un perfil completo", async () => {
    await expect(errores(GuardarPerfilDto, perfil)).resolves.toEqual([]);
  });

  // CA-1
  it.each([
    ["nombre vacío", { nombre: "" }, "nombre"],
    ["nombre solo espacios", { nombre: "   " }, "nombre"],
    ["apellido de 101", { apellido: "x".repeat(101) }, "apellido"],
    ["teléfono de 5", { telefono: "12345" }, "telefono"],
    ["teléfono de 31", { telefono: "1".repeat(31) }, "telefono"],
    ["canal inválido", { canalNotificacion: "SMS" }, "canalNotificacion"],
    ["canal ausente", { canalNotificacion: undefined }, "canalNotificacion"],
  ])("CA-1: rechaza %s", async (_caso, cambios, campo) => {
    await expect(
      errores(GuardarPerfilDto, { ...perfil, ...cambios })
    ).resolves.toContain(campo);
  });

  // CA-1
  it("CA-1: rechaza campos ajenos al contrato, como sub", async () => {
    await expect(
      errores(GuardarPerfilDto, { ...perfil, sub: "auth0|otro" })
    ).resolves.toContain("sub");
  });
});

describe("GuardarDireccionDto (C4, C5)", () => {
  // CA-2
  it("CA-2: acepta una dirección sin opcionales y con opcionales nulos", async () => {
    await expect(errores(GuardarDireccionDto, direccion)).resolves.toEqual([]);
    await expect(
      errores(GuardarDireccionDto, {
        ...direccion,
        pisoDepto: null,
        observaciones: null,
        esPrincipal: true,
      })
    ).resolves.toEqual([]);
  });

  // CA-2
  it.each([
    ["alias vacío", { alias: "" }, "alias"],
    ["alias de 51", { alias: "x".repeat(51) }, "alias"],
    ["calle de 151", { calle: "x".repeat(151) }, "calle"],
    ["número ausente", { numero: undefined }, "numero"],
    ["piso de 31", { pisoDepto: "x".repeat(31) }, "pisoDepto"],
    ["ciudad solo espacios", { ciudad: "  " }, "ciudad"],
    ["provincia de 101", { provincia: "x".repeat(101) }, "provincia"],
    ["código postal de 11", { codigoPostal: "x".repeat(11) }, "codigoPostal"],
    [
      "observaciones de 301",
      { observaciones: "x".repeat(301) },
      "observaciones",
    ],
    ["esPrincipal no booleano", { esPrincipal: "si" }, "esPrincipal"],
  ])("CA-2: rechaza %s", async (_caso, cambios, campo) => {
    await expect(
      errores(GuardarDireccionDto, { ...direccion, ...cambios })
    ).resolves.toContain(campo);
  });

  // CA-2
  it("CA-2: rechaza clienteSub e id en el cuerpo", async () => {
    const campos = await errores(GuardarDireccionDto, {
      ...direccion,
      clienteSub: "auth0|otro",
      id: 3,
    });
    expect(campos).toEqual(expect.arrayContaining(["clienteSub", "id"]));
  });
});
