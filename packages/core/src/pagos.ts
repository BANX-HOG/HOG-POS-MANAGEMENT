/**
 * Interfaz de proveedor de cobro. BanxPay será la primera implementación
 * cuando llegue su documentación; mientras, el POS programa contra esta interfaz.
 */

export type MetodoPago = "EFECTIVO" | "TARJETA" | "TRANSFERENCIA" | "QR";

export interface SolicitudCobro {
  /** Identificador único generado por el POS; evita cobros duplicados. */
  idempotencyKey: string;
  empresaId: string;
  sucursalId: string;
  montoCentavos: number;
  moneda: "MXN" | "USD";
  metodo: MetodoPago;
  referencia?: string;
}

export type EstadoCobro = "PENDIENTE" | "APROBADO" | "RECHAZADO" | "CANCELADO";

export interface ResultadoCobro {
  idProveedor: string;
  estado: EstadoCobro;
  mensaje?: string;
}

export interface ProveedorCobro {
  readonly nombre: string;
  cobrar(solicitud: SolicitudCobro): Promise<ResultadoCobro>;
  consultar(idProveedor: string): Promise<ResultadoCobro>;
  cancelar(idProveedor: string): Promise<ResultadoCobro>;
}

/** Proveedor para efectivo: se aprueba en el momento y no sale del POS. */
export class CobroEfectivo implements ProveedorCobro {
  readonly nombre = "efectivo";
  async cobrar(s: SolicitudCobro): Promise<ResultadoCobro> {
    if (s.montoCentavos <= 0) return { idProveedor: s.idempotencyKey, estado: "RECHAZADO", mensaje: "Monto inválido" };
    return { idProveedor: s.idempotencyKey, estado: "APROBADO" };
  }
  async consultar(id: string): Promise<ResultadoCobro> {
    return { idProveedor: id, estado: "APROBADO" };
  }
  async cancelar(id: string): Promise<ResultadoCobro> {
    return { idProveedor: id, estado: "CANCELADO" };
  }
}
