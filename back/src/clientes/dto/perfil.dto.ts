import { IsIn, IsString, Length } from "class-validator";
import {
  CANALES_NOTIFICACION,
  CanalNotificacion,
} from "../entities/cliente.entity";
import { Trim } from "./trim.transform";

/** Cuerpo de `PUT /cliente/perfil` (C2). Todos los campos son obligatorios. */
export class GuardarPerfilDto {
  @Trim()
  @IsString()
  @Length(1, 100)
  nombre: string;

  @Trim()
  @IsString()
  @Length(1, 100)
  apellido: string;

  @Trim()
  @IsString()
  @Length(6, 30)
  telefono: string;

  @IsIn(CANALES_NOTIFICACION)
  canalNotificacion: CanalNotificacion;
}

/** Respuesta de C1 y C2. */
export interface PerfilResponse {
  nombre: string;
  apellido: string;
  telefono: string;
  canalNotificacion: CanalNotificacion;
}
