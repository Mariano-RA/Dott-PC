import {
  IsBoolean,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from "class-validator";
import { Trim } from "./trim.transform";

/** Cuerpo de `POST /cliente/direcciones` (C4) y `PUT /cliente/direcciones/{id}` (C5). */
export class GuardarDireccionDto {
  @Trim()
  @IsString()
  @Length(1, 50)
  alias: string;

  @Trim()
  @IsString()
  @Length(1, 150)
  calle: string;

  @Trim()
  @IsString()
  @Length(1, 20)
  numero: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(30)
  pisoDepto?: string | null;

  @Trim()
  @IsString()
  @Length(1, 100)
  ciudad: string;

  @Trim()
  @IsString()
  @Length(1, 100)
  provincia: string;

  @Trim()
  @IsString()
  @Length(1, 10)
  codigoPostal: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  observaciones?: string | null;

  @IsOptional()
  @IsBoolean()
  esPrincipal?: boolean;
}

/** `Direccion` de C3: lo que ve el cliente (sin `clienteSub` ni fechas internas). */
export interface DireccionResponse {
  id: number;
  alias: string;
  calle: string;
  numero: string;
  pisoDepto: string | null;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  observaciones: string | null;
  esPrincipal: boolean;
}
