import type { Abono, PagoPrestamo, Prestamo } from "./tipos";

// Único lugar con las reglas de los préstamos.
//
// Interés "mes o fracción": cada mes calendario desde el mes del desembolso
// (incluido) hasta el mes actual causa saldo × tasa mensual, donde saldo es el
// capital pendiente al INICIO de ese mes. Un abono a capital baja el interés
// desde el mes siguiente. Ej.: 100.000 al 5 % → 5.000 el primer mes; si en
// ese mes abona 20.000, el siguiente mes causa 80.000 × 5 % = 4.000.

/** Convierte los abonos guardados (formato nuevo o antiguo) en pagos individuales. */
export function normalizarPagos(abonos: Abono[]): PagoPrestamo[] {
  const pagos: PagoPrestamo[] = [];
  for (const a of abonos) {
    if (a.tipo) {
      pagos.push({
        id: a.id,
        abonoId: a.id,
        prestamoId: a.prestamoId,
        tipo: a.tipo,
        valor: a.valor ?? 0,
        fecha: a.fecha,
        mesCubre: a.mesCubre ?? a.fecha.slice(0, 7),
        nota: a.nota,
        legado: false,
      });
      continue;
    }
    // Abono antiguo: capital e interés en el mismo documento. El mes que cubre es el de su fecha.
    const base = { abonoId: a.id, prestamoId: a.prestamoId, fecha: a.fecha, mesCubre: a.fecha.slice(0, 7), legado: true };
    if ((a.abonoCapital ?? 0) > 0) pagos.push({ ...base, id: `${a.id}:capital`, tipo: "capital", valor: a.abonoCapital! });
    if ((a.abonoInteres ?? 0) > 0) pagos.push({ ...base, id: `${a.id}:interes`, tipo: "interes", valor: a.abonoInteres! });
  }
  return pagos;
}

export const sumar = (pagos: Pick<PagoPrestamo, "valor">[]) => pagos.reduce((t, p) => t + p.valor, 0);
export const deTipo = <T extends Pick<PagoPrestamo, "tipo">>(pagos: T[], tipo: PagoPrestamo["tipo"]) => pagos.filter((p) => p.tipo === tipo);

/** Meses "AAAA-MM" desde `desde` hasta `hasta`, ambos incluidos. */
export function mesesEntre(desde: string, hasta: string): string[] {
  const res: string[] = [];
  let [a, m] = desde.split("-").map(Number);
  const [ah, mh] = hasta.split("-").map(Number);
  while (a < ah || (a === ah && m <= mh)) {
    res.push(`${a}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
  }
  return res;
}

export function mesSiguiente(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
}

/** Capital pendiente al inicio del mes (pagos de capital con fecha anterior al día 1 de ese mes). */
export function saldoAlInicioDelMes(monto: number, pagos: Pick<PagoPrestamo, "tipo" | "valor" | "fecha">[], mes: string): number {
  const pagado = sumar(deTipo(pagos, "capital").filter((p) => p.fecha < `${mes}-01`));
  return Math.max(0, monto - pagado);
}

export function interesDeUnMes(saldo: number, tasaMensual: number): number {
  return Math.round(saldo * tasaMensual);
}

export interface MesDePrestamo {
  mes: string;
  saldoInicio: number;
  interes: number;
}

export interface EstadoPrestamo {
  /** Capital pendiente hoy. */
  saldoCapital: number;
  capitalPagado: number;
  /** Interés que causa el mes actual (saldo al inicio del mes × tasa). */
  interesDelMes: number;
  /** Lo que causará el mes siguiente con el saldo de hoy. */
  interesProximoMes: number;
  /** Interés causado desde el mes del desembolso hasta el mes actual. */
  interesCausado: number;
  interesPagado: number;
  interesPendiente: number;
  totalAdeudado: number;
  meses: MesDePrestamo[];
}

export function estadoPrestamo(
  prestamo: Pick<Prestamo, "monto" | "tasaMensual" | "fechaDesembolso">,
  pagos: Pick<PagoPrestamo, "tipo" | "valor" | "fecha">[],
  hoy: string,
): EstadoPrestamo {
  const capitalPagado = Math.min(prestamo.monto, sumar(deTipo(pagos, "capital")));
  const saldoCapital = prestamo.monto - capitalPagado;
  const mesActual = hoy.slice(0, 7);

  const meses: MesDePrestamo[] = [];
  for (const mes of mesesEntre(prestamo.fechaDesembolso.slice(0, 7), mesActual)) {
    const saldoInicio = saldoAlInicioDelMes(prestamo.monto, pagos, mes);
    if (saldoInicio <= 0) break; // pagado: ya no causa interés
    meses.push({ mes, saldoInicio, interes: interesDeUnMes(saldoInicio, prestamo.tasaMensual) });
  }

  const interesCausado = meses.reduce((t, m) => t + m.interes, 0);
  const interesPagado = sumar(deTipo(pagos, "interes"));
  const interesPendiente = Math.max(0, interesCausado - interesPagado);
  return {
    saldoCapital,
    capitalPagado,
    interesDelMes: meses.find((m) => m.mes === mesActual)?.interes ?? 0,
    interesProximoMes: interesDeUnMes(saldoCapital, prestamo.tasaMensual),
    interesCausado,
    interesPagado,
    interesPendiente,
    totalAdeudado: saldoCapital + interesPendiente,
    meses,
  };
}

export interface FilaInteresesMes {
  mes: number; // 1-12
  cobrado: number;
  acumulado: number;
}

/** Intereses cobrados por mes del año según la FECHA del pago (dinero que entró), con acumulado. */
export function interesesPorMes(pagos: Pick<PagoPrestamo, "tipo" | "valor" | "fecha">[], anio: number) {
  const delAnio = deTipo(pagos, "interes").filter((p) => p.fecha.startsWith(`${anio}-`));
  let acumulado = 0;
  const filas: FilaInteresesMes[] = Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, "0");
    const cobrado = sumar(delAnio.filter((p) => p.fecha.slice(5, 7) === mm));
    acumulado += cobrado;
    return { mes: i + 1, cobrado, acumulado };
  });
  return { filas, total: acumulado };
}

/** Mes que se sugiere al registrar un pago de interés: el primero con interés sin cubrir, o el actual. */
export function mesSugerido(estado: Pick<EstadoPrestamo, "meses">, pagos: Pick<PagoPrestamo, "tipo" | "valor" | "mesCubre">[], hoy: string): string {
  const pagadoPorMes = new Map<string, number>();
  for (const p of deTipo(pagos, "interes")) pagadoPorMes.set(p.mesCubre, (pagadoPorMes.get(p.mesCubre) ?? 0) + p.valor);
  return estado.meses.find((m) => (pagadoPorMes.get(m.mes) ?? 0) < m.interes)?.mes ?? hoy.slice(0, 7);
}
