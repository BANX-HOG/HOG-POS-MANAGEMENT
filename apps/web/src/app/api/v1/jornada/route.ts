import { NextResponse } from "next/server";
import { conSesion } from "@/lib/api";
import { registrarChecada, ultimasChecadas } from "@/lib/jornada";

export const GET = conSesion(async (ctx) => NextResponse.json({ checadas: await ultimasChecadas(ctx) }));

export const POST = conSesion(async (ctx, req) => {
  const cuerpo = await req.json().catch(() => ({}));
  const r = await registrarChecada(ctx, { ...cuerpo, origen: "APP" });
  return NextResponse.json(r, { status: r.ok ? 201 : 422 });
});
