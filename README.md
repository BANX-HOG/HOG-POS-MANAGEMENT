# HOG POS Management

Plataforma modular para negocios en México: punto de venta, inventario, cobros con BanxPay,
cumplimiento laboral (registro de jornada 2027), compliance legal y conexión con BANX.

Plan del proyecto: https://claude.ai/artifact/9sSqt4pMMPUPR7QizBdS2E

## Estructura

| Carpeta | Qué es |
| --- | --- |
| `apps/web` | Next.js: panel del dueño y POS en navegador o tablet |
| `apps/mobile` | Expo (React Native): app de Android e iOS (checador, POS móvil, tablero) |
| `packages/core` | Reglas de negocio compartidas: motor de jornada LFT 2026-2030, interfaz de cobros |
| `packages/db` | Migraciones SQL multiempresa con seguridad por filas (RLS) |

## Desarrollo local

```bash
npm install
cp .env.example .env
npm run db:up        # Postgres 17 en Docker
npm run db:migrate   # aplica packages/db/migrations
npm test             # pruebas de packages/core
cp apps/web/.env.example apps/web/.env.local   # pon un BETTER_AUTH_SECRET propio
npm run dev:web      # http://localhost:3000: crea tu cuenta, tu negocio y empieza a vender
npm run dev:mobile   # Expo: abre en Android, iOS o web
```

## Backend

El destino es AWS Amplify (Postgres gestionado + RLS + Better Auth + Data API compatible con
PostgREST). Mientras tanto todo corre local contra Postgres en Docker.

## Multiempresa

Cada tabla de negocio tiene `empresa_id`. El backend fija `app.empresa_id` en cada petición y las
políticas RLS impiden leer o escribir datos de otra empresa. Las tablas usan `FORCE ROW LEVEL
SECURITY`, así que la conexión de la app no debe ser dueña de las tablas ni superusuario.

## Web (apps/web)

- Inicio de sesión con Better Auth (correo y contraseña) y alta del negocio con su primera sucursal.
- Vender: catálogo por categorías, cuenta con IVA desglosado, propina y cobro en efectivo con cambio.
  El cobro con tarjeta queda deshabilitado hasta integrar BanxPay.
- Productos, inventario (entradas, mermas, ajustes) y caja (abrir turno, corte con faltante o sobrante).
- Toda consulta de negocio pasa por `conEmpresa()`, que fija la empresa y asume el rol `hog_rls`.
- Checador web con geocerca opcional por sucursal.

## API v1 (para la app)

Autenticación con `Authorization: Bearer <token>` (el token llega en el encabezado `set-auth-token`
de `/api/auth/sign-in/email`). Encabezados opcionales `x-empresa` y `x-sucursal`.

| Ruta | Qué hace |
| --- | --- |
| `GET /api/v1/yo` | Usuario, empresa, sucursal activa y sucursales |
| `GET /api/v1/catalogo` | Productos activos y si la caja está abierta |
| `POST /api/v1/ventas` | Registra una venta. Idempotente por `id` (uuid del dispositivo) |
| `GET/POST /api/v1/jornada` | Últimas checadas / registra ENTRADA o SALIDA con ubicación |

## App (apps/mobile)

Expo SDK 58 para Android, iOS y web. Pestañas Vender, Checador y Cuenta. Configura
`EXPO_PUBLIC_API_URL` en `apps/mobile/.env` (en un teléfono usa la IP de tu computadora, no
`localhost`). El token se guarda en el llavero del dispositivo (expo-secure-store).
