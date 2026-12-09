import { diasEntre } from "./fechas";
import type { Prestamo } from "./tipos";

// Cálculo de intereses que se usó hasta diciembre de 2026 (interés diario,
// mes = 30 días). Ya no lo usa la app: queda solo para comparar con el
// cálculo mensual nuevo (scripts/comparar-intereses.ts).

export interface EstadoPrestamoDiario {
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
export function estadoPrestamoDiario(
  prestamo: Pick<Prestamo, "monto" | "tasaMensual" | "fechaDesembolso">,
  abonos: { fecha: string; abonoCapital?: number; abonoInteres?: number }[],
  hoy: string,
): EstadoPrestamoDiario {
  const ordenados = [...abonos].sort((a, b) => a.fecha.localeCompare(b.fecha));
  let saldo = prestamo.monto;
  let desde = prestamo.fechaDesembolso;
  let interesCausado = 0;
  let interesPagado = 0;

  for (const ab of ordenados) {
    const dias = Math.max(0, diasEntre(desde, ab.fecha));
    interesCausado += saldo * prestamo.tasaMensual * (dias / 30);
    saldo = Math.max(0, saldo - (ab.abonoCapital ?? 0));
    interesPagado += ab.abonoInteres ?? 0;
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

