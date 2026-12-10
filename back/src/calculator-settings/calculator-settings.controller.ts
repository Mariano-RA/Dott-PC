import { Body, Controller, Delete, Get, Param, Post, Put, Query, SetMetadata, UseGuards } from "@nestjs/common";
import { CalculatorSettingsService } from "./calculator-settings.service";
import { GetnetRatesSyncService } from "./getnet-rates-sync.service";
import { HolidaysService } from "./holidays.service";
import { CalculatorSettingDto } from "./dto/calculator-setting.dto";
import { DisplayGatewayDto, UpsertGatewayDto } from "./dto/gateway.dto";
import { AuthorizationGuard } from "src/authTest/authorization.guard";
import { PermissionGuard } from "src/authTest/permission.guard";

@Controller("calculator-settings")
export class CalculatorSettingsController {
  constructor(
    private readonly calculatorSettingsService: CalculatorSettingsService,
    private readonly getnetRatesSyncService: GetnetRatesSyncService,
    private readonly holidaysService: HolidaysService
  ) {}

  @Get()
  async getSettings() {
    const settings = await this.calculatorSettingsService.getSettings();
    // Feriados para que la calculadora cuente los días de adelanto según la fecha de venta.
    return { ...settings, holidays: this.holidaysService.getHolidays() };
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Post()
  async updateSettings(@Body() dto: CalculatorSettingDto) {
    return this.calculatorSettingsService.updateSettings(dto);
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Post("gateways")
  async createGateway(@Body() dto: UpsertGatewayDto) {
    return this.calculatorSettingsService.createGateway(dto);
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Put("gateways/:key")
  async updateGateway(@Param("key") key: string, @Body() dto: UpsertGatewayDto) {
    return this.calculatorSettingsService.updateGateway(key, dto);
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Delete("gateways/:key")
  async deleteGateway(@Param("key") key: string) {
    return this.calculatorSettingsService.deleteGateway(key);
  }

  /** Actualiza ahora las tasas de cuotas de Getnet. `?dryRun=true` solo informa qué cambiaría. */
  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Post("sync-getnet")
  async syncGetnet(@Query("dryRun") dryRun?: string) {
    return this.getnetRatesSyncService.sync({ dryRun: dryRun === "true" });
  }

  @UseGuards(AuthorizationGuard, PermissionGuard)
  @SetMetadata("permissions", ["create:tablas"])
  @Post("display-gateway")
  async setDisplayGateway(@Body() dto: DisplayGatewayDto) {
    return this.calculatorSettingsService.setDisplayGateway(dto.key);
  }
}
