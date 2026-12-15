import type { CobroEntrada } from '@hog/core';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { ErrorApi, llamar } from './api';
import { guardarJSON, leerJSON } from './disco';

/**
 * Ventas cobradas sin señal. Se guardan en el teléfono al instante y se suben solas
 * cada 30 segundos o al volver a la app. El servidor no duplica una venta con el mismo id,
 * así que reintentar siempre es seguro. Idea tomada del POS de Doña Concha.
 */
export interface VentaPendiente {
  id: string;
  creadaEn: string;
  partidas: { productoId: string; cantidad: number }[];
  descuentoId: string | null;
  cobro: CobroEntrada;
  totalDispositivoCentavos: number;
  /** Para mostrarla en la lista: «2 productos · $260.00» */
  descripcion: string;
  intentos: number;
  ultimoError: string | null;
}

type Respuesta = { ok: true; folio: number } | { ok: false; error: string };

const ARCHIVO = 'cola-ventas';
let pendientes: VentaPendiente[] = [];
let cargada = false;
let subiendo = false;
const subs = new Set<() => void>();

function avisar() {
  subs.forEach((f) => f());
}

async function cargar() {
  if (cargada) return;
  pendientes = (await leerJSON<VentaPendiente[]>(ARCHIVO)) ?? [];
  cargada = true;
  avisar();
}

async function guardar(lista: VentaPendiente[]) {
  pendientes = lista;
  avisar();
  await guardarJSON(ARCHIVO, lista);
}

export async function encolar(venta: VentaPendiente) {
  await cargar();
  if (pendientes.some((v) => v.id === venta.id)) return;
  await guardar([...pendientes, venta]);
}

export async function descartar(id: string) {
  await cargar();
  await guardar(pendientes.filter((v) => v.id !== id));
}

/** Sube lo pendiente en orden. Se detiene al primer error de red para reintentar después. */
export async function sincronizar(token: string | null): Promise<void> {
  await cargar();
  if (subiendo || !token || pendientes.length === 0) return;
  subiendo = true;
  try {
    for (const venta of [...pendientes]) {
      let r: Respuesta;
      try {
        r = await llamar<Respuesta>('/api/v1/ventas', token, {
          method: 'POST',
          body: JSON.stringify({
            id: venta.id,
            partidas: venta.partidas,
            descuentoId: venta.descuentoId,
            cobro: venta.cobro,
            sinConexion: true,
            creadaEn: venta.creadaEn,
            totalDispositivoCentavos: venta.totalDispositivoCentavos,
          }),
        });
      } catch (e) {
        // Sin red o sesión vencida: se queda en la cola.
        if (e instanceof ErrorApi && e.estado !== 401) {
          await guardar(pendientes.map((v) => (v.id === venta.id ? { ...v, intentos: v.intentos + 1, ultimoError: e.message } : v)));
          continue;
        }
        break;
      }
      if (r.ok) {
        await guardar(pendientes.filter((v) => v.id !== venta.id));
      } else {
        // El servidor la rechazó (p. ej. no hay caja abierta): se reintenta y se muestra el motivo.
        await guardar(pendientes.map((v) => (v.id === venta.id ? { ...v, intentos: v.intentos + 1, ultimoError: r.error } : v)));
      }
    }
  } finally {
    subiendo = false;
  }
}

function suscribir(f: () => void) {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
}

export function useCola(): VentaPendiente[] {
  useEffect(() => {
    cargar();
  }, []);
  return useSyncExternalStore(suscribir, () => pendientes, () => pendientes);
}

/** Sube la cola al abrir, al volver a la app y cada 30 s. */
export function useSincronizarCola(token: string | null) {
  useEffect(() => {
    if (!token) return;
    const correr = () => {
      sincronizar(token).catch(() => undefined);
    };
    correr();
    const id = setInterval(correr, 30000);
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') correr();
    });
    return () => {
      clearInterval(id);
      sub.remove();
    };
  }, [token]);
}
