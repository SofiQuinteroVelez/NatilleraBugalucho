import type { Abono, Aporte, ConfigNatillera, Multa, Prestamo, Socio } from "./tipos";
import { diasEntre, sumarDias } from "./fechas";

/**
 * Sábados en los que ya debía haberse hecho el aporte: desde fechaInicio
 * hasta hoy (inclusive) sin pasar de fechaFin.
 */
export function sabadosEsperados(config: Pick<ConfigNatillera, "fechaInicio" | "fechaFin">, hoy: string): string[] {
  const res: string[] = [];
  const limite = hoy < config.fechaFin ? hoy : config.fechaFin;
  for (let s = config.fechaInicio; s <= limite; s = sumarDias(s, 7)) res.push(s);
  return res;
}

export interface EstadoAhorro {
  totalAportado: number;
  sabadosPagados: string[];
  /** Sábados ya vencidos (anteriores a hoy) sin aporte. */
  sabadosAtrasados: string[];
  valorAtrasado: number;
  /** Hoy es sábado y aún no ha aportado. */
  pendienteHoy: boolean;
  alDia: boolean;
}

export function estadoAhorro(
  socio: Pick<Socio, "cuotaSemanal">,
  aportes: Pick<Aporte, "fechaSabado" | "valor">[],
  config: Pick<ConfigNatillera, "fechaInicio" | "fechaFin">,
  hoy: string,
): EstadoAhorro {
  const pagados = new Set(aportes.map((a) => a.fechaSabado));
  const esperados = sabadosEsperados(config, hoy);
  const sabadosAtrasados = esperados.filter((s) => s < hoy && !pagados.has(s));
  const pendienteHoy = esperados.includes(hoy) && !pagados.has(hoy);
  return {
    totalAportado: aportes.reduce((t, a) => t + a.valor, 0),
    sabadosPagados: [...pagados].sort(),
    sabadosAtrasados,
    valorAtrasado: sabadosAtrasados.length * socio.cuotaSemanal,
    pendienteHoy,
    alDia: sabadosAtrasados.length === 0,
  };
}

/** Sábados de una fecha para los que se debe generar multa (no tienen aporte ni multa ya creada). */
export function sociosParaMultar(
  socios: Pick<Socio, "id" | "activo">[],
  aportesDelSabado: Pick<Aporte, "socioId">[],
  multasDelSabado: Pick<Multa, "socioId">[],
): string[] {
  const conAporte = new Set(aportesDelSabado.map((a) => a.socioId));
  const conMulta = new Set(multasDelSabado.map((m) => m.socioId));
  return socios.filter((s) => s.activo && !conAporte.has(s.id) && !conMulta.has(s.id)).map((s) => s.id);
}

export function totalMultasPendientes(multas: Pick<Multa, "valor" | "pagada">[]): number {
  return multas.filter((m) => !m.pagada).reduce((t, m) => t + m.valor, 0);
}

export interface EstadoPrestamo {
  saldoCapital: number;
  interesCausado: number;
  interesPagado: number;
  interesPendiente: number;
  totalAdeudado: number;
  capitalPagado: number;
}

/**
 * Interés mensual simple sobre el saldo de capital, causado por días (mes = 30 días).
 * Se recorre cada tramo entre abonos con el saldo vigente en ese tramo.
 */
export function estadoPrestamo(
  prestamo: Pick<Prestamo, "monto" | "tasaMensual" | "fechaDesembolso">,
  abonos: Pick<Abono, "fecha" | "abonoCapital" | "abonoInteres">[],
  hoy: string,
): EstadoPrestamo {
  const ordenados = [...abonos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  let saldo = prestamo.monto;
  let desde = prestamo.fechaDesembolso;
  let interesCausado = 0;
  let interesPagado = 0;

  for (const ab of ordenados) {
    const dias = Math.max(0, diasEntre(desde, ab.fecha));
    interesCausado += saldo * prestamo.tasaMensual * (dias / 30);
    saldo = Math.max(0, saldo - ab.abonoCapital);
    interesPagado += ab.abonoInteres;
    if (ab.fecha > desde) desde = ab.fecha;
  }
  if (saldo > 0) {
    const dias = Math.max(0, diasEntre(desde, hoy));
    interesCausado += saldo * prestamo.tasaMensual * (dias / 30);
  }

  interesCausado = Math.round(interesCausado);
  const interesPendiente = Math.max(0, interesCausado - interesPagado);
  return {
    saldoCapital: saldo,
    interesCausado,
    interesPagado,
    interesPendiente,
    totalAdeudado: saldo + interesPendiente,
    capitalPagado: prestamo.monto - saldo,
  };
}
