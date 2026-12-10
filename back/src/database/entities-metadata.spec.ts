import { DataSource } from "typeorm";
import { CamelCaseNamingStrategy } from "../common/camel-case-naming.strategy";
import { ENTITIES } from "./typeorm-options";

/**
 * Expone el método protegido de TypeORM para poder construir la metadata sin abrir conexión.
 * Ver la implementación de `DataSource.buildMetadatas`: arma las entidades, las valida con el
 * driver y no toca la base.
 */
class DataSourceSinConexion extends DataSource {
  construirMetadatos(): Promise<void> {
    return this.buildMetadatas();
  }
}

const crearDataSource = () =>
  new DataSourceSinConexion({
    type: "mysql",
    database: "dottdb",
    entities: ENTITIES,
    namingStrategy: new CamelCaseNamingStrategy(),
  });

/**
 * CA-2: las entidades reales de `ENTITIES` deben construir sus metadatos sin error y en ese
 * orden. Si una entidad importa constantes de otra (import circular), TypeORM recibe el enum
 * como `undefined` y la validación falla: `defined as enum, but missing "enum"`. No conecta.
 */
describe("Entidades TypeORM (CA-2)", () => {
  it("construye la metadata de ENTITIES sin import circular", async () => {
    const ds = crearDataSource();

    await expect(ds.construirMetadatos()).resolves.toBeUndefined();
    expect(ds.entityMetadatas).toHaveLength(ENTITIES.length);
  });

  it("resuelve el enum canalNotificacion de Cliente", async () => {
    const ds = crearDataSource();
    await ds.construirMetadatos();

    const cliente = ds.entityMetadatas.find((meta) => meta.name === "Cliente");
    const canalNotificacion = cliente?.columns.find(
      (column) => column.propertyName === "canalNotificacion"
    );

    expect(canalNotificacion?.enum).toEqual(["EMAIL", "WHATSAPP", "AMBOS"]);
  });
});
