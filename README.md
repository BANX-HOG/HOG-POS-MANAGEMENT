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
