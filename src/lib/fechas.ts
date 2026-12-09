const MS_DIA = 24 * 60 * 60 * 1000;

/** Convierte "YYYY-MM-DD" a un Date en UTC a medianoche (sin efectos de zona horaria). */
export function parseISO(fecha: string): Date {
  const [a, m, d] = fecha.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

export function toISO(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

/** Fecha de hoy en Colombia como "YYYY-MM-DD". */
export function hoyISO(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}

export function sumarDias(fecha: string, dias: number): string {
  return toISO(new Date(parseISO(fecha).getTime() + dias * MS_DIA));
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((parseISO(hasta).getTime() - parseISO(desde).getTime()) / MS_DIA);
}

export function esSabado(fecha: string): boolean {
  return parseISO(fecha).getUTCDay() === 6;
}

/** Primer sábado igual o posterior a la fecha dada. */
export function proximoSabado(fecha: string): string {
  const dia = parseISO(fecha).getUTCDay();
  return sumarDias(fecha, (6 - dia + 7) % 7);
}

/** Sábado más reciente igual o anterior a la fecha dada. */
export function sabadoAnterior(fecha: string): string {
  const dia = parseISO(fecha).getUTCDay();
  return sumarDias(fecha, -((dia - 6 + 7) % 7));
}

/** Último sábado del mes (mes de 1 a 12), como "YYYY-MM-DD". */
export function ultimoSabado(anio: number, mes: number): string {
  // Día 0 del mes siguiente = último día de este mes.
  return sabadoAnterior(toISO(new Date(Date.UTC(anio, mes, 0))));
}

/** Todos los sábados del año (útil para configurar la natillera). */
export function sabadosDelAnio(anio: number): string[] {
  const res: string[] = [];
  let s = proximoSabado(`${anio}-01-01`);
  while (s.startsWith(String(anio))) {
    res.push(s);
    s = sumarDias(s, 7);
  }
  return res;
}

export function formatoFecha(fecha: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parseISO(fecha));
}

export function formatoPesos(valor: number): string {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Math.round(valor));
}

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "enero", "febrero"… (mes de 1 a 12). */
export function nombreMes(mes: number): string {
  return MESES[mes - 1] ?? String(mes);
}
