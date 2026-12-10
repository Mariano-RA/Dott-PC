#!/usr/bin/env node
/**
 * Corre un comando con el .env del back, pero apuntando a la infraestructura de
 * docker-compose.dev.yml desde el host: los nombres de servicio de Docker (mysql,
 * dottpc-rabbit, minio) no resuelven fuera de la red de Docker, así que se cambian por 127.0.0.1.
 *
 * Uso: node scripts/with-local-env.js <comando> [args...]
 * Las variables que ya estén en la shell tienen prioridad sobre el .env.
 */
const { existsSync, readFileSync } = require("fs");
const { parseEnv } = require("util");
const { spawn } = require("child_process");
const { resolve } = require("path");

const DOCKER_HOSTS = new Set(["mysql", "dottpc-mysql", "dottpc-rabbit", "rabbitmq", "minio", "dottpc-minio", "dottpc-s3mock"]);
const LOCAL_HOST = "127.0.0.1";

const fileEnv = existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")) : {};
const env = { ...fileEnv, ...process.env };

function localUrl(value, fallback) {
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (DOCKER_HOSTS.has(url.hostname)) url.hostname = LOCAL_HOST;
    return url.toString();
  } catch {
    return value;
  }
}

if (!env.DB_HOST || DOCKER_HOSTS.has(env.DB_HOST)) env.DB_HOST = LOCAL_HOST;
env.RABBIT_MQ_URI = localUrl(env.RABBIT_MQ_URI, `amqp://guest:guest@${LOCAL_HOST}:5672`);
env.MINIO_ENDPOINT = localUrl(env.MINIO_ENDPOINT, `http://${LOCAL_HOST}:9000`);
// En Docker se monta ./python-api/data/categories; en el host se usa esa carpeta directamente.
if (!env.CATEGORIES_DATA_PATH || !existsSync(env.CATEGORIES_DATA_PATH)) {
  env.CATEGORIES_DATA_PATH = resolve(__dirname, "..", "..", "python-api", "data", "categories");
}

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("Uso: node scripts/with-local-env.js <comando> [args...]");
  process.exit(1);
}

const child = spawn(command, args, { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code, signal) => process.exit(signal ? 1 : code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
