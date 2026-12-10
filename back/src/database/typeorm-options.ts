import type { TypeOrmModuleOptions } from "@nestjs/typeorm";
import { CamelCaseNamingStrategy } from "../common/camel-case-naming.strategy";
import { Dolar } from "../dolar/entities/dolar.entity";
import { DolarHistory } from "../dolar/entities/dolar-history.entity";
import { Proveedor } from "../proveedor/entities/proveedor.entity";
import { CuotaPlan } from "../cuota/entities/cuota-plan.entity";
import { Producto } from "../productos/entities/producto.entity";
import { ProductImage } from "../imagenes/entities/product-image.entity";
import { ProductImageSource } from "../imagenes/entities/product-image-source.entity";
import { CalculatorSetting } from "../calculator-settings/entities/calculator-setting.entity";
import { MasterCategory } from "../categories/entities/master-category.entity";
import { CategoryProvider } from "../categories/entities/category-provider.entity";
import { ProviderCategoryMapping } from "../categories/entities/provider-category-mapping.entity";
import { EventLog } from "../shared/entities/event-log.entity";
import { Cliente } from "../clientes/entities/cliente.entity";
import { Direccion } from "../clientes/entities/direccion.entity";
import { Pedido } from "../pedidos/entities/pedido.entity";
import { PedidoItem } from "../pedidos/entities/pedido-item.entity";
import { PedidoHistorial } from "../pedidos/entities/pedido-historial.entity";

export const ENTITIES = [
  Dolar,
  DolarHistory,
  Proveedor,
  CuotaPlan,
  Producto,
  ProductImage,
  ProductImageSource,
  CalculatorSetting,
  MasterCategory,
  CategoryProvider,
  ProviderCategoryMapping,
  EventLog,
  Cliente,
  Direccion,
  Pedido,
  PedidoItem,
  PedidoHistorial,
];

/**
 * Opciones de conexión MySQL. Recibe un lector de variables para poder usarse tanto desde Nest
 * (ConfigService, que ya cargó el .env) como desde scripts sueltos (process.env).
 */
export function buildTypeOrmOptions(
  get: (key: string) => string | undefined
): TypeOrmModuleOptions & { type: "mysql" } {
  const port = Number(get("DB_PORT") || 3306);
  return {
    type: "mysql",
    host: get("DB_HOST") || "mysql",
    port: Number.isNaN(port) ? 3306 : port,
    username: get("DB_USER") || "do0tt",
    password: get("DB_PASSWORD") || "do0tt_dev_password",
    database: get("DB_NAME") || "dottdb",
    entities: ENTITIES,
    namingStrategy: new CamelCaseNamingStrategy(),
    // Keep schema sync opt-in for local development only.
    synchronize: (get("DB_SYNC") || "false").toLowerCase() === "true",
  };
}
