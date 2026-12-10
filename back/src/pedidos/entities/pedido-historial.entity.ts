import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { ESTADOS_PEDIDO, EstadoPedido } from "./pedido.constants";
import { Pedido } from "./pedido.entity";

/**
 * Una fila por cambio de estado (C13, tabla `PedidoHistorial`; D7, D14). Solo se inserta.
 * `estadoAnterior` y `usuarioSub` son de auditoría: los ve solo el admin, nunca el cliente.
 */
@Entity({ name: "PedidoHistorial" })
export class PedidoHistorial {
  @PrimaryGeneratedColumn()
  id: number;

  @Index("idx_pedidohistorial_pedidoId")
  @Column("int")
  pedidoId: number;

  @ManyToOne(() => Pedido, (pedido) => pedido.historial, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "pedidoId" })
  pedido: Pedido;

  @Column({ type: "enum", enum: ESTADOS_PEDIDO })
  estado: EstadoPedido;

  /** NULL solo en la primera fila (creación del pedido). */
  @Column({ type: "enum", enum: ESTADOS_PEDIDO, nullable: true })
  estadoAnterior: EstadoPedido | null;

  /** `sub` de Auth0 de quien hizo el cambio; en la primera fila, el cliente. */
  @Column("varchar", { length: 128 })
  usuarioSub: string;

  @Column("varchar", { length: 300, nullable: true })
  nota: string | null;

  @Column("datetime")
  fecha: Date;
}
