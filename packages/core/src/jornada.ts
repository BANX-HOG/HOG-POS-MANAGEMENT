/**
 * Motor de jornada laboral según la reforma a la LFT (DOF 1 de mayo de 2026).
 *
 * - Jornada semanal máxima (Transitorio Segundo): 48 h en 2026, 46 en 2027,
 *   44 en 2028, 42 en 2029 y 40 desde 2030.
 * - Horas extra (art. 66, Transitorio Cuarto): tope semanal de 9 h en 2026-2027,
 *   10 en 2028, 11 en 2029 y 12 desde 2030; máximo 4 h al día. Se pagan al doble.
 * - Art. 68: lo que exceda esos límites se paga al triple.
 * - Menores de 18 años no pueden trabajar horas extra.
 *
 * Versión inicial: validar con abogado laboral y ajustar cuando la STPS publique
 * sus disposiciones generales (vigentes desde el 1 de enero de 2027).
 */

export const LIMITE_EXTRA_DIARIO = 4;

export function jornadaSemanalMaxima(anio: number): number {
  if (anio <= 2026) return 48;
  if (anio === 2027) return 46;
  if (anio === 2028) return 44;
  if (anio === 2029) return 42;
  return 40;
}

export function topeExtraSemanal(anio: number): number {
  if (anio <= 2027) return 9;
  if (anio === 2028) return 10;
  if (anio === 2029) return 11;
  return 12;
}

export interface DiaTrabajado {
  /** Fecha ISO, p. ej. "2027-01-04" */
  fecha: string;
  /** Horas trabajadas ese día (sin contar descansos no pagados). */
  horas: number;
  /** Horas ordinarias pactadas para ese día (p. ej. 8 en jornada diurna). */
  horasOrdinarias: number;
}

export interface ResultadoSemana {
  ordinarias: number;
  dobles: number;
  triples: number;
  /** Avisos para el dueño: límites rebasados o casos no permitidos. */
  alertas: string[];
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * Clasifica las horas de una semana en ordinarias, dobles y triples.
 * Las horas extra se cuentan día por día (lo que excede la jornada ordinaria
 * del día) y se pagan al doble mientras no se rebase el tope diario ni el semanal.
 */
export function calcularSemana(
  dias: DiaTrabajado[],
  opciones: { anio: number; menorDeEdad?: boolean },
): ResultadoSemana {
  const tope = topeExtraSemanal(opciones.anio);
  const maxSemanal = jornadaSemanalMaxima(opciones.anio);
  const alertas: string[] = [];

  let ordinarias = 0;
  let dobles = 0;
  let triples = 0;
  let diasConExtra = 0;

  for (const dia of dias) {
    if (dia.horas < 0 || dia.horasOrdinarias < 0) {
      throw new Error(`Horas negativas en ${dia.fecha}`);
    }
    const ord = Math.min(dia.horas, dia.horasOrdinarias);
    const extra = Math.max(0, dia.horas - dia.horasOrdinarias);
    ordinarias += ord;
    if (extra === 0) continue;

    diasConExtra += 1;
    if (opciones.menorDeEdad) {
      triples += extra;
      alertas.push(`${dia.fecha}: una persona menor de 18 años no puede trabajar horas extra.`);
      continue;
    }

    const disponibleSemana = Math.max(0, tope - dobles);
    const puedeDoble = diasConExtra <= 4 ? Math.min(extra, LIMITE_EXTRA_DIARIO, disponibleSemana) : 0;
    dobles += puedeDoble;
    triples += extra - puedeDoble;

    if (extra > LIMITE_EXTRA_DIARIO) {
      alertas.push(`${dia.fecha}: ${redondear(extra)} h extra, el máximo diario es ${LIMITE_EXTRA_DIARIO}.`);
    }
    if (dia.horas > 12) {
      alertas.push(`${dia.fecha}: la jornada total no puede pasar de 12 horas.`);
    }
  }

  if (diasConExtra > 4) {
    alertas.push(`Hubo horas extra en ${diasConExtra} días; el máximo es 4 días por semana.`);
  }
  if (ordinarias > maxSemanal) {
    alertas.push(`Las horas ordinarias (${redondear(ordinarias)}) rebasan la jornada máxima de ${maxSemanal} h para ${opciones.anio}.`);
  }
  if (dobles >= tope && triples > 0) {
    alertas.push(`Se rebasó el tope de ${tope} h extra a la semana; el excedente se paga al triple.`);
  }

  return {
    ordinarias: redondear(ordinarias),
    dobles: redondear(dobles),
    triples: redondear(triples),
    alertas,
  };
}
