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
  const usuario = await usuarioActual();
  if (!usuario) redirect("/entrar");

  const { rows: empresas } = await pool.query<{ empresa_id: string; nombre: string; giro: string; rol: Rol }>(
    "SELECT * FROM empresas_de_usuario($1)",
    [usuario.id],
  );
  if (empresas.length === 0) redirect("/bienvenida");

  const galletas = await cookies();
  const empresa = empresas.find((e) => e.empresa_id === galletas.get("empresa")?.value) ?? empresas[0];

  const sucursales = await conEmpresa(empresa.empresa_id, async (db) => {
    const { rows } = await db.query<{ id: string; nombre: string; zonaHoraria: string }>(
      `SELECT id, nombre, zona_horaria AS "zonaHoraria" FROM sucursales ORDER BY creada_en`,
    );
    return rows;
  });
  const sucursal = sucursales.find((s) => s.id === galletas.get("sucursal")?.value) ?? sucursales[0];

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
