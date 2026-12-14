import { NextResponse } from "next/server";
import { conSesion } from "@/lib/api";
import { procesarVenta } from "@/lib/ventas";

export const POST = conSesion(async (ctx, req) => {
  const venta = await req.json().catch(() => null);
  const r = await procesarVenta(ctx, venta);
  return NextResponse.json(r, { status: r.ok ? 201 : 422 });
});
