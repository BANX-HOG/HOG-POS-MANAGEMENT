/** Consumo de inventario por venta, incluidas recetas (un platillo descuenta sus insumos). */

export interface ProductoInventario {
  id: string;
  tipo: "PRODUCTO" | "SERVICIO" | "RECETA" | "INSUMO";
  controlaInventario: boolean;
}

export interface LineaReceta {
  productoId: string;
  insumoId: string;
  cantidad: number;
}

export interface LineaVendida {
  productoId: string;
  cantidad: number;
}

const redondear3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Devuelve cuánto sale de inventario por producto (cantidades positivas).
 * Las recetas se expanden en sus insumos, también recetas anidadas, hasta 5 niveles.
 */
export function consumoPorVenta(
  lineas: LineaVendida[],
  productos: Map<string, ProductoInventario>,
  recetas: LineaReceta[],
): Map<string, number> {
  const porProducto = new Map<string, LineaReceta[]>();
  for (const r of recetas) {
    const lista = porProducto.get(r.productoId) ?? [];
    lista.push(r);
    porProducto.set(r.productoId, lista);
  }
  const consumo = new Map<string, number>();

  const agregar = (productoId: string, cantidad: number, nivel: number) => {
    if (nivel > 5) throw new Error("Receta con demasiados niveles o con ciclo");
    const producto = productos.get(productoId);
    if (!producto) throw new Error(`Producto desconocido: ${productoId}`);
    if (producto.tipo === "RECETA") {
      for (const r of porProducto.get(productoId) ?? []) agregar(r.insumoId, cantidad * r.cantidad, nivel + 1);
      return;
    }
    if (producto.tipo === "SERVICIO" || !producto.controlaInventario) return;
    consumo.set(productoId, redondear3((consumo.get(productoId) ?? 0) + cantidad));
  };

  for (const l of lineas) agregar(l.productoId, l.cantidad, 0);
  return consumo;
}

export interface ExistenciaBaja {
  productoId: string;
  cantidad: number;
  minimo: number;
}

/** Productos que quedarían en o por debajo de su mínimo después de la venta. */
export function alertasExistencia(
  existencias: Map<string, { cantidad: number; minimo: number }>,
  consumo: Map<string, number>,
): ExistenciaBaja[] {
  const alertas: ExistenciaBaja[] = [];
  for (const [productoId, sale] of consumo) {
    const e = existencias.get(productoId) ?? { cantidad: 0, minimo: 0 };
    const queda = redondear3(e.cantidad - sale);
    if (queda <= e.minimo) alertas.push({ productoId, cantidad: queda, minimo: e.minimo });
  }
  return alertas;
}
