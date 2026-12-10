import { Type } from "class-transformer";
import {
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class GatewayCostItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  id: string;

  @IsString()
  @MaxLength(120)
  label: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  value: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  vat?: number;
}

export class GatewayPlanItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  planKey: string;

  @IsString()
  @MaxLength(120)
  label: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  rate: number;

  /**
   * Plazo estándar propio del plan (días hábiles). Reemplaza el de la pasarela para la anticipación;
   * p. ej. Getnet acredita crédito en 1 pago a 8 días hábiles y en cuotas a 2.
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(30)
  settlementBusinessDays?: number;
}

/** Costo de anticipación: tasa diaria (%) × días de adelanto, sobre el neto restante. */
export class GatewayAnticipationDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(0)
  @Max(100)
  dailyRate: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(60)
  days: number;

  /** Plazo estándar de acreditación (días hábiles). Si está, la calculadora cuenta los días según la fecha de venta. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(30)
  settlementBusinessDays?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  vat?: number;
}

export class UpsertGatewayDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  key?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1000)
  vat?: number;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GatewayCostItemDto)
  costs?: GatewayCostItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => GatewayPlanItemDto)
  plans?: GatewayPlanItemDto[];

  @IsOptional()
  @ValidateNested()
  @Type(() => GatewayAnticipationDto)
  anticipation?: GatewayAnticipationDto;
}

export class DisplayGatewayDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  key: string;
}
