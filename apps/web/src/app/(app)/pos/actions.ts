"use server";

import { revalidatePath } from "next/cache";
import { contexto } from "@/lib/contexto";
import { procesarVenta, type VentaEntrada, type VentaResultado } from "@/lib/ventas";

export async function registrarVenta(venta: VentaEntrada): Promise<VentaResultado> {
  const ctx = await contexto();
  const resultado = await procesarVenta(ctx, venta);
  if (resultado.ok) {
    revalidatePath("/caja");
    revalidatePath("/inventario");
  }
  return resultado;
}
