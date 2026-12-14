import "server-only";
import { revisarGeocerca, type ResultadoGeocerca } from "@hog/core";
import type { Contexto } from "./contexto";
import { conEmpresa, num } from "./db";

export interface ChecadaEntrada {
  tipo: "ENTRADA" | "SALIDA";
  latitud?: number;
  longitud?: number;
  precisionM?: number;
  origen?: "APP" | "WEB" | "KIOSCO";
}

export type ChecadaResultado =
  | { ok: true; tipo: "ENTRADA" | "SALIDA"; registradoEn: string; geocerca: ResultadoGeocerca }
  | { ok: false; error: string };

const coordenadaValida = (lat?: number, lon?: number) =>
  typeof lat === "number" && typeof lon === "number" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/** Registro electrónico de jornada (LFT art. 132 fr. XXXIV). Solo agrega; nunca edita. */
export async function registrarChecada(ctx: Contexto, c: ChecadaEntrada): Promise<ChecadaResultado> {
  if (c.tipo !== "ENTRADA" && c.tipo !== "SALIDA") return { ok: false, error: "Tipo de checada inválido." };
  const tieneUbicacion = coordenadaValida(c.latitud, c.longitud);

  return conEmpresa(ctx.empresa.id, async (db) => {
    const { rows: miembros } = await db.query("SELECT id FROM miembros WHERE usuario_id = $1", [ctx.usuario.id]);
    if (!miembros[0]) return { ok: false as const, error: "No estás dado de alta como personal de esta empresa." };

    const { rows: ultimo } = await db.query(
      "SELECT tipo FROM registros_jornada WHERE miembro_id = $1 ORDER BY registrado_en DESC LIMIT 1",
      [miembros[0].id],
    );
    if (ultimo[0]?.tipo === c.tipo) {
      return { ok: false as const, error: c.tipo === "ENTRADA" ? "Ya registraste tu entrada." : "Ya registraste tu salida." };
    }

    const { rows: suc } = await db.query(
      `SELECT s.latitud, s.longitud, s.radio_geocerca_m, e.checador_exige_geocerca
       FROM sucursales s JOIN empresas e ON e.id = s.empresa_id WHERE s.id = $1`,
      [ctx.sucursal.id],
    );
    const s = suc[0];
    const geocerca = revisarGeocerca(
      s?.latitud != null ? { latitud: num(s.latitud), longitud: num(s.longitud), radioM: s.radio_geocerca_m } : null,
      tieneUbicacion ? { latitud: c.latitud!, longitud: c.longitud!, precisionM: c.precisionM } : null,
    );
    if (s?.checador_exige_geocerca && (geocerca.estado === "FUERA" || geocerca.estado === "SIN_UBICACION")) {
      return { ok: false as const, error: "Debes estar en la sucursal para checar." };
    }

    const { rows } = await db.query(
      `INSERT INTO registros_jornada (empresa_id, sucursal_id, miembro_id, tipo, latitud, longitud, precision_m,
         geocerca, distancia_m, origen)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING registrado_en`,
      [ctx.empresa.id, ctx.sucursal.id, miembros[0].id, c.tipo, tieneUbicacion ? c.latitud : null,
        tieneUbicacion ? c.longitud : null, c.precisionM != null ? Math.round(c.precisionM) : null, geocerca.estado,
        "distanciaM" in geocerca ? geocerca.distanciaM : null, c.origen ?? "APP"],
    );
    return { ok: true as const, tipo: c.tipo, registradoEn: new Date(rows[0].registrado_en).toISOString(), geocerca };
  });
}

export async function ultimasChecadas(ctx: Contexto, limite = 10) {
  return conEmpresa(ctx.empresa.id, async (db) => {
    const { rows } = await db.query(
      `SELECT r.tipo, r.registrado_en, r.geocerca, r.distancia_m
       FROM registros_jornada r JOIN miembros m ON m.id = r.miembro_id
       WHERE m.usuario_id = $1 ORDER BY r.registrado_en DESC LIMIT $2`,
      [ctx.usuario.id, limite],
    );
    return rows.map((r) => ({
      tipo: r.tipo as "ENTRADA" | "SALIDA",
      registradoEn: new Date(r.registrado_en).toISOString(),
      geocerca: r.geocerca as string,
      distanciaM: r.distancia_m as number | null,
    }));
  });
}
