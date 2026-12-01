import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { CalculatorSetting } from "./entities/calculator-setting.entity";
import { CalculatorSettingsController } from "./calculator-settings.controller";
import { CalculatorSettingsService } from "./calculator-settings.service";
import { GetnetRatesSyncService } from "./getnet-rates-sync.service";
import { HolidaysService } from "./holidays.service";

@Module({
  imports: [TypeOrmModule.forFeature([CalculatorSetting])],
  controllers: [CalculatorSettingsController],
  providers: [CalculatorSettingsService, GetnetRatesSyncService, HolidaysService],
  exports: [CalculatorSettingsService],
})
export class CalculatorSettingsModule {}
