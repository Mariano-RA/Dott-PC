import { Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { Trim } from "../../clientes/dto/trim.transform";
import { ESTADOS_PEDIDO, EstadoPedido } from "../entities/pedido.constants";

export const PAGINA_POR_DEFECTO = 1;
export const LIMITE_POR_DEFECTO = 20;
export const LIMITE_MAXIMO = 100;

/** Query de `GET /admin/pedidos` (C10). Todo opcional; los números llegan como texto. */
export class ListarPedidosAdminQuery {
  @IsOptional()
  @IsIn(ESTADOS_PEDIDO)
  estado?: EstadoPedido;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(LIMITE_MAXIMO)
  limit?: number;
}

/** Cuerpo de `PATCH /admin/pedidos/{id}/estado` (C12). */
export class CambiarEstadoDto {
  @IsIn(ESTADOS_PEDIDO)
  estado: EstadoPedido;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  nota?: string | null;
}
