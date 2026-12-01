# Docker - Desarrollo local y producción

El front se publica en otro lado; el compose solo incluye backend, python-api y python-api-fetch.

## Desarrollo local (build activo)

El `docker-compose.yml` tiene **build** activo para `backend` y `python-api`.  
`python-api-fetch` **no tiene Dockerfile propio**: usa la **misma imagen** que `python-api` (mismo código en `./python-api`, otro comando: `fetch_price_list_consumer.py`). La imagen se construye una vez con el servicio `python-api` y ambos servicios la reutilizan.

Desde la raíz del repo:

```powershell
docker compose up -d --build
```

Variables: copiá `.env.example` a `.env` y completá.

## Desarrollo local con datos de prueba (back y front en el host)

`docker-compose.dev.yml` levanta solo la infraestructura: MySQL, RabbitMQ y un S3 falso (`adobe/s3mock`) en lugar de MinIO.

```bash
docker compose -f docker-compose.dev.yml up -d
cd back
npm run seed:local                    # proveedores, dólar, categorías y 43 productos de prueba
npm run seed:local -- --reset-config  # además vuelve calculadora y cuotas a los defaults
npm run start:local                   # back en :3000 (watch)
```

- `start:local` y `seed:local` usan `back/.env`, pero cambian los hosts de Docker (`mysql`, `dottpc-rabbit`, `minio`) por `127.0.0.1` y apuntan `CATEGORIES_DATA_PATH` a `python-api/data/categories`.
- El seed borra y recarga las tablas del catálogo cada vez. Solo corre si `DB_HOST` es local y `NODE_ENV` no es `production`.
- El front (`npm run dev` en `dott-front`) necesita `NEXT_PUBLIC_APP_API_SERVER_URL=http://localhost:3000` en `.env.local`.

## Producción (solo imágenes)

Para usar imágenes ya construidas (por CI u otro), usá el override **docker-compose.prod.yml** (quita el `build` y usa solo imágenes):

```powershell
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Requisitos:

1. Tener las imágenes `dottpc-back:latest` y `dottpc-python:latest` en el servidor (construidas en CI y pusheadas a un registry, o cargadas a mano).
2. En el servidor, el `.env` con variables de producción (no hace falta el código fuente de `back/` ni `python-api/`).

Si usás un registry privado, editá `docker-compose.prod.yml` y reemplazá `image:` por tu repo (ej. `tu-registry/dottpc-back:latest`) y `pull_policy: always`.

## Comandos útiles

| Acción           | Comando                     |
|------------------|-----------------------------|
| Ver logs         | `docker compose logs -f`    |
| Bajar todo       | `docker compose down`       |
| Bajar + volúmenes| `docker compose down -v`    |

## Servicios

| Servicio         | Origen de la imagen      | Puerto (por defecto) |
|------------------|--------------------------|------------------------|
| dottpc-rabbit    | rabbitmq:3-management    | 5672, 15672           |
| mysql            | mysql:8.0                | 3306                   |
| backend          | build ./back             | 3000                   |
| python-api       | build ./python-api       | 5000                   |
| python-api-fetch | misma imagen que python-api (solo otro comando) | — |
