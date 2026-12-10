import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { ProductosModule } from "./productos/producto.module";
import { CuotasModule } from "./cuota/cuota.module";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { buildTypeOrmOptions } from "./database/typeorm-options";
import { LoggerModule } from "nestjs-pino";
import { CalculatorSettingsModule } from "./calculator-settings/calculator-settings.module";
import { ProveedorModule } from "./proveedor/proveedor.module";
import { CategoriesModule } from "./categories/categories.module";
import { ImagenesModule } from "./imagenes/imagenes.module";
import { ScheduleModule } from "@nestjs/schedule";
import { SharedModule } from "./shared/shared.module";
import { AdminModule } from "./admin/admin.module";
import { AgentModule } from "./agent/agent.module";
import { ClientesModule } from "./clientes/clientes.module";
import { PedidosModule } from "./pedidos/pedidos.module";

const isProd = (process.env.NODE_ENV || "").toLowerCase() === "production";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    SharedModule,
    LoggerModule.forRoot({
      pinoHttp: {
        ...(isProd
          ? {}
          : {
              transport: {
                target: "pino-pretty",
                options: {
                  messageKey: "message",
                },
              },
            }),
        messageKey: "message",
        autoLogging: false,
      },
    }),
    // Async para leer DB_* después de que ConfigModule cargó el .env (fuera de Docker no se aplicaban).
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        buildTypeOrmOptions((key) => config.get<string>(key)),
    }),
    ScheduleModule.forRoot(),
    CuotasModule,
    CalculatorSettingsModule,
    ProductosModule,
    ProveedorModule,
    CategoriesModule,
    ImagenesModule,
    AdminModule,
    AgentModule,
    ClientesModule,
    PedidosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
