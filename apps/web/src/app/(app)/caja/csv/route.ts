import { corteCSV, type ResumenCorte } from "@hog/core";
import { contextoOpcional } from "@/lib/contexto";
import { conEmpresa, num } from "@/lib/db";
import { resumenTurno } from "@/lib/caja";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CSV del corte: del turno abierto (al momento) o de uno cerrado (la copia guardada al cerrar). */
export async function GET(req: Request) {
  const ctx = await contextoOpcional();
  if (typeof ctx === "string") return new Response("Inicia sesión.", { status: 401 });
  const turnoId = new URL(req.url).searchParams.get("turno") ?? "";
  if (!UUID.test(turnoId)) return new Response("Turno inválido.", { status: 400 });

  const datos = await conEmpresa(ctx.empresa.id, async (db) => {
    const { rows } = await db.query(
      `SELECT id, caja, estado, abierto_en, fondo_inicial_centavos, efectivo_contado_centavos, resumen
       FROM turnos_caja WHERE id = $1`,
      [turnoId],
    );
    const t = rows[0];
    if (!t) return null;
    const resumen: ResumenCorte | null =
      t.resumen ??
      (await resumenTurno(
        db,
        { id: t.id, caja: t.caja, abiertoEn: t.abierto_en, fondoInicialCentavos: num(t.fondo_inicial_centavos) },
        t.efectivo_contado_centavos == null ? null : num(t.efectivo_contado_centavos),
      ));
    return { t, resumen };
  });
  if (!datos?.resumen) return new Response("No existe ese turno.", { status: 404 });

  const fecha = new Intl.DateTimeFormat("en-CA", { timeZone: ctx.sucursal.zonaHoraria }).format(new Date(datos.t.abierto_en));
  const csv = corteCSV(datos.resumen, `${ctx.sucursal.nombre} · ${datos.t.caja} · ${fecha}`);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="corte-${fecha}.csv"`,
    },
  });
}
