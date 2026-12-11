# HOG POS Management

Monorepo npm workspaces: `apps/web` (Next.js), `apps/mobile` (Expo), `packages/core`, `packages/db`.

## Reglas
- Todo dato de negocio lleva `empresa_id` y política RLS `aislamiento_empresa`. Nunca crear una tabla de negocio sin ella.
- Montos en centavos (`bigint`), nunca flotantes.
- `registros_jornada` y firmas son solo de agregar: no update ni delete.
- Proveedores externos (BanxPay, CFDI, DIDIT, Weetrust) solo detrás de interfaces en `packages/core`.
- Textos de la interfaz en español de México.
- Reutilizar patrones de `BANX-HOG/HOG-OPERATIONS` (operación) y `BANX-HOG/BANX-WEBAPP` (finanzas, KYC, API y webhooks).

## Comandos
- `npm test` corre las pruebas de `packages/core`.
- `npm run db:migrate` aplica migraciones (requiere `DATABASE_URL`).
