import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { conEmpresa, pool } from "./db";

export type Rol = "DUENO" | "ADMIN" | "GERENTE" | "CAJERO" | "EMPLEADO";

export interface Contexto {
  usuario: { id: string; nombre: string; email: string };
  empresa: { id: string; nombre: string; giro: string; rol: Rol };
  sucursal: { id: string; nombre: string; zonaHoraria: string };
  sucursales: { id: string; nombre: string; zonaHoraria: string }[];
}

export async function usuarioActual() {
  const sesion = await auth.api.getSession({ headers: await headers() });
  return sesion?.user ?? null;
}

/** Usuario, empresa y sucursal activas. Redirige si falta sesión o empresa. */
export async function contexto(): Promise<Contexto> {
  const ctx = await contextoOpcional();
  if (ctx === "SIN_SESION") redirect("/entrar");
  if (ctx === "SIN_EMPRESA") redirect("/bienvenida");
  return ctx;
}

/** Igual que `contexto()` pero sin redirigir: para las rutas de API. */
export async function contextoOpcional(): Promise<Contexto | "SIN_SESION" | "SIN_EMPRESA"> {
  const usuario = await usuarioActual();
  if (!usuario) return "SIN_SESION";

  const { rows: empresas } = await pool.query<{ empresa_id: string; nombre: string; giro: string; rol: Rol }>(
    "SELECT * FROM empresas_de_usuario($1)",
    [usuario.id],
  );
  if (empresas.length === 0) return "SIN_EMPRESA";

  // La web elige empresa y sucursal con cookies; la app móvil, con encabezados.
  const galletas = await cookies();
  const encabezados = await headers();
  const empresaElegida = encabezados.get("x-empresa") ?? galletas.get("empresa")?.value;
  const sucursalElegida = encabezados.get("x-sucursal") ?? galletas.get("sucursal")?.value;
  const empresa = empresas.find((e) => e.empresa_id === empresaElegida) ?? empresas[0];

  const sucursales = await conEmpresa(empresa.empresa_id, async (db) => {
    const { rows } = await db.query<{ id: string; nombre: string; zonaHoraria: string }>(
      `SELECT id, nombre, zona_horaria AS "zonaHoraria" FROM sucursales ORDER BY creada_en`,
    );
    return rows;
  });
  const sucursal = sucursales.find((s) => s.id === sucursalElegida) ?? sucursales[0];

  return {
    usuario: { id: usuario.id, nombre: usuario.name, email: usuario.email },
    empresa: { id: empresa.empresa_id, nombre: empresa.nombre, giro: empresa.giro, rol: empresa.rol },
    sucursal,
    sucursales,
  };
}

export function puedeAdministrar(rol: Rol) {
  return rol === "DUENO" || rol === "ADMIN" || rol === "GERENTE";
}
