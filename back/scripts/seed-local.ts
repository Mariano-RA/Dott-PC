/**
 * Carga datos de prueba en la base MySQL LOCAL (la de docker-compose.dev.yml).
 *
 *   npm run seed:local                  # catálogo: proveedores, dólar, categorías y productos
 *   npm run seed:local -- --reset-config  # además borra calculadora y planes de cuotas
 *                                         # (el back recrea los defaults en el primer GET)
 *
 * Borra y vuelve a cargar las tablas del catálogo cada vez, así que se puede correr las veces
 * que haga falta. No toca event_logs. Se niega a correr si DB_HOST no es local o NODE_ENV es
 * production.
 */
import { existsSync, readFileSync } from "fs";
import { join, resolve } from "path";
import { DataSource } from "typeorm";
import { buildTypeOrmOptions } from "../src/database/typeorm-options";
import { Proveedor } from "../src/proveedor/entities/proveedor.entity";
import { Dolar } from "../src/dolar/entities/dolar.entity";
import { DolarHistory } from "../src/dolar/entities/dolar-history.entity";
import { Producto } from "../src/productos/entities/producto.entity";
import { MasterCategory } from "../src/categories/entities/master-category.entity";
import { CategoryProvider } from "../src/categories/entities/category-provider.entity";
import { ProviderCategoryMapping } from "../src/categories/entities/provider-category-mapping.entity";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

const CATALOG_TABLES = [
  "Productos",
  "ProductImages",
  "ProductImageSources",
  "DolarHistorial",
  "Dolares",
  "provider_category_mappings",
  "master_categories",
  "providers",
  "Proveedores",
];
const CONFIG_TABLES = ["CalculatorSettings", "CuotaPlanes"];

/** Dólar por proveedor (ARS). */
const PROVEEDORES: Record<string, number> = { elit: 1465, air: 1470, nb: 1455 };

type SeedProduct = {
  proveedor: keyof typeof PROVEEDORES;
  categoria: string;
  producto: string;
  /** Precio de lista en USD (entero, igual que en la tabla real). */
  precio: number;
  atributos?: Record<string, string>;
};

const PRODUCTOS: SeedProduct[] = [
  // elit
  { proveedor: "elit", categoria: "Notebooks", producto: 'Notebook Lenovo IdeaPad Slim 3 15" Ryzen 5 7520U 8GB 512GB SSD', precio: 529, atributos: { Procesador: "AMD Ryzen 5 7520U", RAM: "8GB", Almacenamiento: "512GB SSD", Pantalla: '15.6" FHD' } },
  { proveedor: "elit", categoria: "Notebooks", producto: "Notebook ASUS Vivobook 15 Intel Core i5-1235U 16GB 512GB SSD", precio: 649, atributos: { Procesador: "Intel Core i5-1235U", RAM: "16GB", Almacenamiento: "512GB SSD" } },
  { proveedor: "elit", categoria: "Notebooks", producto: "Notebook HP 15-fd0000 Intel Core i3-1315U 8GB 256GB SSD", precio: 449 },
  { proveedor: "elit", categoria: "Monitores", producto: 'Monitor Samsung 24" LF24T350 IPS 75Hz', precio: 119, atributos: { Panel: "IPS", Frecuencia: "75Hz", Resolución: "1920x1080" } },
  { proveedor: "elit", categoria: "Monitores", producto: 'Monitor LG 27" 27GS60F IPS 180Hz FreeSync', precio: 199 },
  { proveedor: "elit", categoria: "Impresoras y Multifunciones", producto: "Impresora Multifunción Epson EcoTank L3250 WiFi", precio: 219 },
  { proveedor: "elit", categoria: "Cartuchos y Toners", producto: "Botella de tinta Epson 544 Negro", precio: 9 },
  { proveedor: "elit", categoria: "Routers y Access Points", producto: "Router TP-Link Archer C6 AC1200 Dual Band", precio: 39 },
  { proveedor: "elit", categoria: "Switches y Hubs", producto: "Switch TP-Link TL-SG108 8 puertos Gigabit", precio: 25 },
  { proveedor: "elit", categoria: "Mouses y Mousepads", producto: "Mouse Logitech G203 Lightsync", precio: 25 },
  { proveedor: "elit", categoria: "Teclados", producto: "Teclado mecánico Redragon Kumara K552 RGB", precio: 39 },
  { proveedor: "elit", categoria: "Auriculares y Headsets", producto: "Auriculares HyperX Cloud Stinger 2", precio: 45 },
  { proveedor: "elit", categoria: "UPS y Estabilizadores", producto: "UPS Lyonn CTB-800V 800VA", precio: 69 },
  { proveedor: "elit", categoria: "Smart TV", producto: 'Smart TV Samsung 50" Crystal UHD 4K', precio: 449 },
  // air
  { proveedor: "air", categoria: "Procesadores", producto: "Procesador AMD Ryzen 5 7600 AM5", precio: 199, atributos: { Socket: "AM5", Núcleos: "6", Hilos: "12" } },
  { proveedor: "air", categoria: "Procesadores", producto: "Procesador Intel Core i5-14400F LGA1700", precio: 189 },
  { proveedor: "air", categoria: "Procesadores", producto: "Procesador AMD Ryzen 7 7800X3D AM5", precio: 429 },
  { proveedor: "air", categoria: "Motherboards", producto: "Motherboard ASUS TUF Gaming B650-PLUS WiFi", precio: 199 },
  { proveedor: "air", categoria: "Motherboards", producto: "Motherboard MSI PRO B760M-A WiFi DDR5", precio: 159 },
  { proveedor: "air", categoria: "Memorias RAM", producto: "Memoria RAM Kingston Fury Beast 16GB DDR5 5600MHz", precio: 59 },
  { proveedor: "air", categoria: "Memorias RAM", producto: "Memoria RAM Corsair Vengeance 32GB (2x16GB) DDR5 6000MHz", precio: 115 },
  { proveedor: "air", categoria: "Almacenamiento Interno (SSD/HDD)", producto: "SSD Kingston NV2 1TB M.2 NVMe", precio: 65 },
  { proveedor: "air", categoria: "Almacenamiento Interno (SSD/HDD)", producto: "SSD Samsung 990 EVO 2TB M.2 NVMe", precio: 159 },
  { proveedor: "air", categoria: "Tarjetas de Video", producto: "Placa de Video ASUS Dual GeForce RTX 4060 8GB", precio: 359, atributos: { Memoria: "8GB GDDR6", Chipset: "NVIDIA RTX 4060" } },
  { proveedor: "air", categoria: "Tarjetas de Video", producto: "Placa de Video Sapphire Pulse Radeon RX 7800 XT 16GB", precio: 579 },
  { proveedor: "air", categoria: "Fuentes de Alimentación", producto: "Fuente Corsair RM750e 750W 80 Plus Gold", precio: 109 },
  { proveedor: "air", categoria: "Gabinetes", producto: "Gabinete Lian Li Lancool 216 RGB", precio: 109 },
  { proveedor: "air", categoria: "Refrigeración y Coolers", producto: "Cooler CPU DeepCool AK400", precio: 35 },
  // nb
  { proveedor: "nb", categoria: "PC de Escritorio", producto: "PC Armada Ryzen 5 7600 16GB DDR5 1TB SSD RTX 4060", precio: 1149 },
  { proveedor: "nb", categoria: "Mini PC", producto: "Mini PC Intel NUC 13 Pro Core i5 16GB 512GB", precio: 599 },
  { proveedor: "nb", categoria: "Discos Externos y Portátiles", producto: "Disco Externo WD Elements 2TB USB 3.0", precio: 85 },
  { proveedor: "nb", categoria: "Pendrives y Memorias USB", producto: "Pendrive Kingston DataTraveler Exodia 64GB", precio: 6 },
  { proveedor: "nb", categoria: "Tarjetas de Memoria", producto: "Tarjeta microSD SanDisk Ultra 128GB", precio: 14 },
  { proveedor: "nb", categoria: "Celulares y Telefonía", producto: "Celular Samsung Galaxy A35 5G 128GB", precio: 379 },
  { proveedor: "nb", categoria: "Wearables y Smartwatches", producto: "Smartwatch Xiaomi Redmi Watch 4", precio: 99 },
  { proveedor: "nb", categoria: "Consolas de Videojuegos", producto: "Consola PlayStation 5 Slim 1TB", precio: 649 },
  { proveedor: "nb", categoria: "Joysticks y Volantes", producto: "Joystick inalámbrico 8BitDo Ultimate", precio: 59 },
  { proveedor: "nb", categoria: "Sillas y Escritorios Gamers", producto: "Silla Gamer Corsair TC100 Relaxed", precio: 249 },
  { proveedor: "nb", categoria: "Cables (HDMI/DisplayPort/USB)", producto: "Cable HDMI 2.1 Ugreen 2m 8K", precio: 12 },
  { proveedor: "nb", categoria: "Adaptadores y Conversores", producto: "Adaptador USB-C a USB-A OTG", precio: 3 },
  { proveedor: "nb", categoria: "Cámaras de Seguridad e IP", producto: "Cámara IP TP-Link Tapo C200 WiFi 1080p", precio: 29 },
  { proveedor: "nb", categoria: "Cámaras Web", producto: "Webcam Logitech C920 Full HD", precio: 69 },
  { proveedor: "nb", categoria: "Sistemas Operativos", producto: "Licencia Windows 11 Home OEM", precio: 129 },
];

function assertLocalDatabase(host: string | undefined) {
  if ((process.env.NODE_ENV || "").toLowerCase() === "production") {
    throw new Error("NODE_ENV=production: el seed solo corre en desarrollo.");
  }
  if (!host || !LOCAL_HOSTS.has(host)) {
    throw new Error(`DB_HOST="${host}" no es local. El seed solo corre contra localhost/127.0.0.1.`);
  }
}

function readJson<T>(file: string): T {
  if (!existsSync(file)) throw new Error(`No se encontró ${file}`);
  return JSON.parse(readFileSync(file, "utf8")) as T;
}

function slugOf(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, "_");
}

async function main() {
  const resetConfig = process.argv.includes("--reset-config");
  const options = buildTypeOrmOptions((key) => process.env[key]);
  assertLocalDatabase(options.host);

  const categoriesDir = resolve(
    process.env.CATEGORIES_DATA_PATH || join(__dirname, "..", "..", "python-api", "data", "categories")
  );
  const maestro = readJson<{ categorias_maestras: { nombre: string; subcategorias?: string[] }[] }>(
    join(categoriesDir, "maestro_categorias.json")
  );
  const diccionarios = readJson<Record<string, Record<string, string>>>(
    join(categoriesDir, "diccionarios.json")
  );

  // synchronize: crea las tablas si la base está vacía (seguro: ya se verificó que es local).
  const ds = new DataSource({ ...options, synchronize: true, logging: false });
  await ds.initialize();
  console.log(`Conectado a ${options.host}:${options.port}/${options.database}`);

  try {
    const runner = ds.createQueryRunner();
    await runner.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const table of [...CATALOG_TABLES, ...(resetConfig ? CONFIG_TABLES : [])]) {
      await runner.query(`TRUNCATE TABLE \`${table}\``);
    }
    await runner.query("SET FOREIGN_KEY_CHECKS = 1");
    await runner.release();

    // Categorías maestras (padre + subcategorías), igual que POST /categories/sql/import-master.
    const masterRepo = ds.getRepository(MasterCategory);
    const masterByName = new Map<string, MasterCategory>();
    for (const item of maestro.categorias_maestras) {
      const parent = await masterRepo.save(
        masterRepo.create({ name: item.nombre.trim(), slug: slugOf(item.nombre), parent: null })
      );
      masterByName.set(parent.name, parent);
      const children = (item.subcategorias ?? [])
        .map((s) => s.trim())
        .filter((s) => s && !masterByName.has(s))
        .map((s) => masterRepo.create({ name: s, slug: slugOf(s), parent }));
      for (const child of await masterRepo.save(children)) masterByName.set(child.name, child);
    }

    // Mapeos de categorías por proveedor, igual que POST /categories/sql/import.
    const providerRepo = ds.getRepository(CategoryProvider);
    const mappingRepo = ds.getRepository(ProviderCategoryMapping);
    let mappingCount = 0;
    for (const [code, mapping] of Object.entries(diccionarios)) {
      if (!mapping || typeof mapping !== "object") continue;
      const provider = await providerRepo.save(
        providerRepo.create({ code: code.toLowerCase(), name: code.toUpperCase() })
      );
      const rows: ProviderCategoryMapping[] = [];
      for (const [key, masterName] of Object.entries(mapping)) {
        if (typeof masterName !== "string" || !masterName.trim()) continue;
        let master = masterByName.get(masterName.trim());
        if (!master) {
          master = await masterRepo.save(
            masterRepo.create({ name: masterName.trim(), slug: slugOf(masterName), parent: null })
          );
          masterByName.set(master.name, master);
        }
        rows.push(mappingRepo.create({ provider, providerCategoryKey: key, masterCategory: master }));
      }
      await mappingRepo.save(rows, { chunk: 200 });
      mappingCount += rows.length;
    }

    // Proveedores, dólar actual e historial de los últimos 30 días.
    const proveedorRepo = ds.getRepository(Proveedor);
    const dolarRepo = ds.getRepository(Dolar);
    const historyRepo = ds.getRepository(DolarHistory);
    const proveedorIds: Record<string, number> = {};
    for (const [nombre, precioDolar] of Object.entries(PROVEEDORES)) {
      const prov = await proveedorRepo.save(proveedorRepo.create({ nombre, activo: true }));
      proveedorIds[nombre] = prov.id;
      await dolarRepo.save(dolarRepo.create({ proveedorId: prov.id, precioDolar }));
      const history = [30, 21, 14, 7, 0].map((daysAgo, i, all) =>
        historyRepo.create({
          proveedorId: prov.id,
          precioDolar: precioDolar - (all.length - 1 - i) * 10,
          fechaVigencia: new Date(Date.now() - daysAgo * 86_400_000),
          usuario: "seed-local",
          motivo: "Datos de prueba",
        })
      );
      await historyRepo.save(history);
    }

    // Productos.
    const missing = PRODUCTOS.filter((p) => !masterByName.has(p.categoria)).map((p) => p.categoria);
    if (missing.length > 0) {
      throw new Error(`Categorías inexistentes en maestro_categorias.json: ${[...new Set(missing)].join(", ")}`);
    }
    const productoRepo = ds.getRepository(Producto);
    const counters: Record<string, number> = {};
    await productoRepo.save(
      PRODUCTOS.map((p) => {
        counters[p.proveedor] = (counters[p.proveedor] ?? 0) + 1;
        return productoRepo.create({
          proveedorId: proveedorIds[p.proveedor],
          producto: p.producto,
          categoria: p.categoria,
          precio: p.precio,
          codigo: `SEED-${p.proveedor.toUpperCase()}-${String(counters[p.proveedor]).padStart(3, "0")}`,
          imagenUrl: null,
          descripcion: `${p.producto}. Producto de prueba cargado por seed-local.`,
          atributos: p.atributos
            ? Object.entries(p.atributos).map(([nombre, valor]) => ({ nombre, valor }))
            : null,
        });
      })
    );

    console.log(
      [
        `Categorías maestras: ${masterByName.size}`,
        `Mapeos de categorías: ${mappingCount} (${Object.keys(diccionarios).length} proveedores)`,
        `Proveedores: ${Object.keys(PROVEEDORES).join(", ")} (con dólar e historial)`,
        `Productos: ${PRODUCTOS.length}`,
        resetConfig
          ? "Calculadora y planes de cuotas borrados: el back recrea los defaults en el primer GET."
          : "Calculadora y planes de cuotas: sin cambios (usá --reset-config para volver a los defaults).",
      ].join("\n")
    );
  } finally {
    await ds.destroy();
  }
}

main().catch((error) => {
  console.error(`Seed fallido: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
