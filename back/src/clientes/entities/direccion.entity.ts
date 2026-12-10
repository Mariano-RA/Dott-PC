import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Dirección de un cliente (C13, tabla `Direcciones`). `clienteSub` es FK a `Clientes.sub`
 * en la base (ON DELETE CASCADE); la regla de una sola principal la garantiza el servicio.
 */
@Entity({ name: "Direcciones" })
export class Direccion {
  @PrimaryGeneratedColumn()
  id: number;

  @Index("idx_direcciones_clienteSub")
  @Column("varchar", { length: 128 })
  clienteSub: string;

  @Column("varchar", { length: 50 })
  alias: string;

  @Column("varchar", { length: 150 })
  calle: string;

  @Column("varchar", { length: 20 })
  numero: string;

  @Column("varchar", { length: 30, nullable: true })
  pisoDepto: string | null;

  @Column("varchar", { length: 100 })
  ciudad: string;

  @Column("varchar", { length: 100 })
  provincia: string;

  @Column("varchar", { length: 10 })
  codigoPostal: string;

  @Column("varchar", { length: 300, nullable: true })
  observaciones: string | null;

  @Column("boolean", { default: false })
  esPrincipal: boolean;

  @Column("datetime")
  creadoEn: Date;
}
