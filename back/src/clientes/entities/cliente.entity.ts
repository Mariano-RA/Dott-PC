import { Column, Entity, PrimaryColumn } from "typeorm";

export const CANALES_NOTIFICACION = ["EMAIL", "WHATSAPP", "AMBOS"] as const;
export type CanalNotificacion = (typeof CANALES_NOTIFICACION)[number];
export const CANAL_NOTIFICACION_POR_DEFECTO: CanalNotificacion = "EMAIL";

/**
 * Perfil del cliente (C13, tabla `Clientes`). La clave es el `sub` de Auth0 (D1).
 * Las fechas las escribe el servicio: la tabla no tiene DEFAULT en `creadoEn`/`actualizadoEn`.
 */
@Entity({ name: "Clientes" })
export class Cliente {
  @PrimaryColumn("varchar", { length: 128 })
  sub: string;

  @Column("varchar", { length: 100, nullable: true })
  nombre: string | null;

  @Column("varchar", { length: 100, nullable: true })
  apellido: string | null;

  @Column("varchar", { length: 30, nullable: true })
  telefono: string | null;

  @Column({
    type: "enum",
    enum: CANALES_NOTIFICACION,
    default: CANAL_NOTIFICACION_POR_DEFECTO,
  })
  canalNotificacion: CanalNotificacion;

  @Column("datetime")
  creadoEn: Date;

  @Column("datetime")
  actualizadoEn: Date;
}
