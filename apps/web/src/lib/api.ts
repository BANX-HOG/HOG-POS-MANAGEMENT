import "server-only";
import { NextResponse } from "next/server";
import { contextoOpcional, type Contexto } from "./contexto";

/** Envuelve una ruta de la API v1: exige sesión (cookie o Bearer) y empresa. */
export function conSesion(fn: (ctx: Contexto, req: Request) => Promise<Response>) {
  return async (req: Request) => {
    const ctx = await contextoOpcional();
    if (ctx === "SIN_SESION") return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
    if (ctx === "SIN_EMPRESA") return NextResponse.json({ error: "Tu usuario no pertenece a ninguna empresa." }, { status: 403 });
    try {
      return await fn(ctx, req);
    } catch (e) {
      console.error(e);
      return NextResponse.json({ error: "Error interno." }, { status: 500 });
    }
  };
}
