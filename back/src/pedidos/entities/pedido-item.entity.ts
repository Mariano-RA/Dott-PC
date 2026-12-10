import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Pedido } from "./pedido.entity";

/**
 * Ítem de un pedido (C13, tabla `PedidoItems`): copia del producto al momento de la compra
 * (D5). `productoId` se guarda sin FK porque los id del catálogo cambian al recargar listas.
 */
@Entity({ name: "PedidoItems" })
export class PedidoItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Index("idx_pedidoitems_pedidoId")
  @Column("int")
  pedidoId: number;

  @ManyToOne(() => Pedido, (pedido) => pedido.items, { onDelete: "CASCADE" })
  @JoinColumn({ name: "pedidoId" })
  pedido: Pedido;

  @Column("int")
  productoId: number;

  @Column("text")
  producto: string;

  @Column("varchar", { length: 50 })
  proveedor: string;

  @Column("int")
  cantidad: number;

  /** Pesos enteros (D6), calculados por el servidor. */
  @Column("int")
  precioUnitario: number;

  @Column("int")
  subtotal: number;
}
