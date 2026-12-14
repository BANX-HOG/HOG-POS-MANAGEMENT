import "server-only";
import pg from "pg";

// bigint (int8) y numeric llegan como texto; los convertimos donde se leen.
const globalPg = globalThis as unknown as { hogPool?: pg.Pool };

/**
 * Conexión del servidor. Sin `conEmpresa` NO aplica RLS: úsala solo para la
 * autenticación y para las funciones SECURITY DEFINER de alta de empresas.
 */
export const pool =
  globalPg.hogPool ?? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
if (process.env.NODE_ENV !== "production") globalPg.hogPool = pool;

/**
 * Ejecuta `fn` en una transacción con el rol `hog_rls` y la empresa activa,
 * de modo que las políticas RLS solo dejan ver y escribir datos de esa empresa.
 */
export async function conEmpresa<T>(empresaId: string, fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL ROLE hog_rls");
    await db.query("SELECT set_config('app.empresa_id', $1, true)", [empresaId]);
    const resultado = await fn(db);
    await db.query("COMMIT");
    return resultado;
  } catch (error) {
    await db.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    db.release();
  }
}

export const num = (v: string | number | null | undefined): number => (v == null ? 0 : Number(v));
