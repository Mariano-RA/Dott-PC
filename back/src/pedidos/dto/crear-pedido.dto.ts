import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { Trim } from "../../clientes/dto/trim.transform";
import {
  MODALIDADES_ENTREGA,
  ModalidadEntrega,
} from "../entities/pedido.constants";

export const MIN_CANTIDAD_POR_ITEM = 1;
export const MAX_CANTIDAD_POR_ITEM = 99;
export const MAX_ITEMS_POR_PEDIDO = 50;

/**
 * Un ítem del carrito: solo producto y cantidad (D2). Cualquier otro campo (por ejemplo un
 * precio) lo rechaza el ValidationPipe global (`forbidNonWhitelisted`).
 */
export class ItemPedidoDto {
  @IsInt()
  @Min(1)
  productoId: number;

  @IsInt()
  @Min(MIN_CANTIDAD_POR_ITEM)
  @Max(MAX_CANTIDAD_POR_ITEM)
  cantidad: number;
}

/** Cuerpo de `POST /pedidos` (C7). */
export class CrearPedidoDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_ITEMS_POR_PEDIDO)
  @ArrayUnique((item: ItemPedidoDto) => item?.productoId, {
    message: "items no puede repetir productoId",
  })
  @ValidateNested({ each: true })
  @Type(() => ItemPedidoDto)
  items: ItemPedidoDto[];

  @IsIn(MODALIDADES_ENTREGA)
  modalidadEntrega: ModalidadEntrega;

  /** Obligatorio si es ENVIO; con RETIRO no se valida ni se usa. */
  @ValidateIf((dto: CrearPedidoDto) => dto.modalidadEntrega === "ENVIO")
  @IsInt()
  @Min(1)
  direccionId?: number;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  observaciones?: string | null;
}
