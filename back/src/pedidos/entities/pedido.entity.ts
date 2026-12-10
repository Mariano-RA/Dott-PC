import {
  Column,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from "typeorm";
import { PedidoItem } from "./pedido-item.entity";
import { PedidoHistorial } from "./pedido-historial.entity";

/** Estados del pedido (D3). El orden no implica transiciones: esas las valida el servicio. */
export const ESTADOS_PEDIDO = [
  "PENDIENTE",
  "CONFIRMADO",
  "EN_PREPARACION",
  "ENVIADO",
  "LISTO_PARA_RETIRAR",
  "ENTREGADO",
  "CANCELADO",
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];
export const ESTADO_INICIAL: EstadoPedido = "PENDIENTE";

/** Modalidad de entrega (D4). */
export const MODALIDADES_ENTREGA = ["ENVIO", "RETIRO"] as const;
export type ModalidadEntrega = (typeof MODALIDADES_ENTREGA)[number];

/** Copia de la dirección al momento del pedido (D5, C9 `DireccionEnvio`). */
export interface DireccionEnvio {
  alias: string;
  calle: string;
  numero: string;
  pisoDepto: string | null;
  ciudad: string;
  provincia: string;
  codigoPostal: string;
  observaciones: string | null;
}

/**
 * Pedido de un cliente (C13, tabla `Pedidos`). `clienteSub` no tiene FK a `Clientes`: el
 * historial de compras no depende del perfil. Las fechas las escribe el servicio.
 */
@Entity({ name: "Pedidos" })
@Index("idx_pedidos_clienteSub_creadoEn", ["clienteSub", "creadoEn"])
@Index("idx_pedidos_estado_creadoEn", ["estado", "creadoEn"])
@Index("idx_pedidos_creadoEn", ["creadoEn"])
export class Pedido {
  @PrimaryGeneratedColumn()
  id: number;

  @Column("varchar", { length: 128 })
  clienteSub: string;

  @Column({ type: "enum", enum: ESTADOS_PEDIDO, default: ESTADO_INICIAL })
  estado: EstadoPedido;

  @Column({ type: "enum", enum: MODALIDADES_ENTREGA })
  modalidadEntrega: ModalidadEntrega;

  @Column("json", { nullable: true })
  direccionEnvio: DireccionEnvio | null;

  @Column("varchar", { length: 500, nullable: true })
  observaciones: string | null;

  /** Suma de los subtotales, en pesos enteros (D6). */
  @Column("int")
  total: number;

  @Column("datetime")
  creadoEn: Date;

  @Column("datetime")
  actualizadoEn: Date;

  @OneToMany(() => PedidoItem, (item) => item.pedido)
  items: PedidoItem[];

  @OneToMany(() => PedidoHistorial, (fila) => fila.pedido)
  historial: PedidoHistorial[];
}
