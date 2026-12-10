-- Cuenta del cliente y pedidos (épica cuenta-cliente-pedidos, contrato C13).
-- Compatible con MySQL 8. Idempotente y de solo creación: se puede correr más de una vez.
-- Se ejecuta a mano (synchronize está en false). Orden: Clientes -> Direcciones -> Pedidos
-- -> PedidoItems -> PedidoHistorial, por las claves foráneas.
--
-- Notas de diseño:
-- * Los `sub` de Auth0 distinguen mayúsculas: las columnas que los guardan usan utf8mb4_bin
--   para que la comparación sea exacta (aislamiento por dueño).
-- * Montos en pesos enteros (D6). Fechas en UTC, las escribe el backend.
-- * Pedidos guarda copias y no referencias (D5): sin FK a Clientes, Direcciones ni Productos.
-- * PedidoHistorial solo se inserta (D14); la base no lo impide, lo garantiza el backend.

CREATE TABLE IF NOT EXISTS `Clientes` (
  `sub` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `nombre` VARCHAR(100) NULL,
  `apellido` VARCHAR(100) NULL,
  `telefono` VARCHAR(30) NULL,
  `canalNotificacion` ENUM('EMAIL','WHATSAPP','AMBOS') NOT NULL DEFAULT 'EMAIL',
  `creadoEn` DATETIME NOT NULL,
  `actualizadoEn` DATETIME NOT NULL,
  PRIMARY KEY (`sub`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `Direcciones` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `clienteSub` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `alias` VARCHAR(50) NOT NULL,
  `calle` VARCHAR(150) NOT NULL,
  `numero` VARCHAR(20) NOT NULL,
  `pisoDepto` VARCHAR(30) NULL,
  `ciudad` VARCHAR(100) NOT NULL,
  `provincia` VARCHAR(100) NOT NULL,
  `codigoPostal` VARCHAR(10) NOT NULL,
  `observaciones` VARCHAR(300) NULL,
  `esPrincipal` TINYINT(1) NOT NULL DEFAULT 0,
  `creadoEn` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_direcciones_clienteSub` (`clienteSub`),
  CONSTRAINT `fk_direcciones_clienteSub`
    FOREIGN KEY (`clienteSub`) REFERENCES `Clientes` (`sub`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `Pedidos` (
  `id` INT NOT NULL AUTO_INCREMENT,
  -- Sin FK a Clientes: el historial de compras no depende del perfil (C13).
  `clienteSub` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `estado` ENUM('PENDIENTE','CONFIRMADO','EN_PREPARACION','ENVIADO','LISTO_PARA_RETIRAR','ENTREGADO','CANCELADO') NOT NULL DEFAULT 'PENDIENTE',
  `modalidadEntrega` ENUM('ENVIO','RETIRO') NOT NULL,
  -- Copia de la dirección al momento del pedido (D5); NULL si es RETIRO.
  `direccionEnvio` JSON NULL,
  `observaciones` VARCHAR(500) NULL,
  `total` INT NOT NULL,
  `creadoEn` DATETIME NOT NULL,
  `actualizadoEn` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  -- Listado del cliente (C8): filtra por dueño y ordena por fecha.
  INDEX `idx_pedidos_clienteSub_creadoEn` (`clienteSub`, `creadoEn`),
  -- Listado de administración (C10): filtra por estado y ordena por fecha.
  INDEX `idx_pedidos_estado_creadoEn` (`estado`, `creadoEn`),
  -- Listado de administración sin filtro (C10), paginado por fecha.
  INDEX `idx_pedidos_creadoEn` (`creadoEn`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `PedidoItems` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pedidoId` INT NOT NULL,
  -- Sin FK a Productos: los id cambian al recargar listas (D5).
  `productoId` INT NOT NULL,
  `producto` TEXT NOT NULL,
  `proveedor` VARCHAR(50) NOT NULL,
  `cantidad` INT NOT NULL,
  `precioUnitario` INT NOT NULL,
  `subtotal` INT NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_pedidoitems_pedidoId` (`pedidoId`),
  CONSTRAINT `fk_pedidoitems_pedidoId`
    FOREIGN KEY (`pedidoId`) REFERENCES `Pedidos` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Auditoría de estados (D7, D14): una fila por cambio, solo inserción.
CREATE TABLE IF NOT EXISTS `PedidoHistorial` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pedidoId` INT NOT NULL,
  `estado` ENUM('PENDIENTE','CONFIRMADO','EN_PREPARACION','ENVIADO','LISTO_PARA_RETIRAR','ENTREGADO','CANCELADO') NOT NULL,
  -- NULL solo en la primera fila (creación del pedido).
  `estadoAnterior` ENUM('PENDIENTE','CONFIRMADO','EN_PREPARACION','ENVIADO','LISTO_PARA_RETIRAR','ENTREGADO','CANCELADO') NULL,
  -- `sub` de Auth0 de quien hizo el cambio (en la primera fila, el cliente).
  `usuarioSub` VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `nota` VARCHAR(300) NULL,
  `fecha` DATETIME NOT NULL,
  PRIMARY KEY (`id`),
  INDEX `idx_pedidohistorial_pedidoId` (`pedidoId`),
  CONSTRAINT `fk_pedidohistorial_pedidoId`
    FOREIGN KEY (`pedidoId`) REFERENCES `Pedidos` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
