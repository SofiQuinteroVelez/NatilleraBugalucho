// Todas las fechas se guardan como texto "YYYY-MM-DD" (hora de Colombia)
// para evitar problemas de zona horaria.

export interface ConfigNatillera {
  nombre: string;
  anio: number;
  fechaInicio: string; // primer sábado de la natillera
  fechaFin: string; // último sábado
  multaPorSemana: number;
  tasaInteresMensual: number; // 0.03 = 3% mensual
  /** Aporte de cada participante a la rifa mensual. Si falta se usa 10.000. */
  valorBoleta?: number;
  /** Porcentaje del pozo que se lleva el ganador. Si falta se usa 50. */
  porcentajePremio?: number;
}

export interface Socio {
  id: string; // uid de Firebase Auth
  nombre: string;
  documento: string;
  telefono: string;
  email: string;
  cuotaSemanal: number;
  activo: boolean;
}

export interface Aporte {
  id: string;
  socioId: string;
  fechaSabado: string;
  valor: number;
  nota?: string;
  registradoPor?: string;
}

export interface Multa {
  id: string;
  socioId: string;
  fechaSabado: string;
  valor: number;
  pagada: boolean;
  fechaPago?: string | null;
}

export interface Prestamo {
  id: string;
  socioId: string;
  monto: number;
  tasaMensual: number;
  fechaDesembolso: string;
  saldoCapital: number;
  estado: "activo" | "pagado";
  nota?: string;
}

/**
 * Documento de prestamos/{id}/abonos. Hay dos formatos:
 *  - Nuevo: un pago por documento, con `tipo`, `valor` y `mesCubre`.
 *  - Antiguo (antes de diciembre 2026): capital e interés juntos en
 *    `abonoCapital` y `abonoInteres`. No se reescriben; `normalizarPagos`
 *    los convierte al formato nuevo al leerlos.
 */
export interface Abono {
  id: string;
  /** Id del préstamo (se agrega al leer con collectionGroup o al guardar pagos nuevos). */
  prestamoId?: string;
  socioId?: string;
  fecha: string;
  tipo?: TipoPago;
  valor?: number;
  mesCubre?: string;
  nota?: string;
  abonoCapital?: number;
  abonoInteres?: number;
  registradoPor?: string;
}

export type TipoPago = "interes" | "capital";

/** Un pago ya normalizado (de cualquiera de los dos formatos). */
export interface PagoPrestamo {
  /** Id único del pago; en abonos antiguos es "{abonoId}:capital" o "{abonoId}:interes". */
  id: string;
  /** Documento al que pertenece (para borrarlo). */
  abonoId: string;
  prestamoId?: string;
  tipo: TipoPago;
  valor: number;
  fecha: string;
  mesCubre: string; // "AAAA-MM"
  nota?: string;
  /** Viene de un abono antiguo que juntaba capital e interés. */
  legado: boolean;
}

/**
 * Rifa del último sábado del mes. El id es "AAAA-MM": una sola rifa por mes.
 * Todos los socios pueden leerla, por eso solo guarda totales del grupo
 * (pozo y número de participantes), nunca los aportes individuales.
 * `pozo` y `numParticipantes` los calcula el servidor desde rifa_participantes.
 */
export interface Rifa {
  id: string;
  anio: number;
  mes: number; // 1-12
  fecha: string;
  valorBoleta: number;
  porcentajePremio: number;
  pozo: number;
  numParticipantes: number;
  ganadorSocioId: string | null;
  premioPagado: boolean;
  fechaPagoPremio?: string | null;
}

/** Lo que un socio aportó a una rifa. Id "AAAA-MM_socioId". Solo lo leen el socio y la administradora. */
export interface RifaParticipante {
  id: string;
  rifaId: string;
  socioId: string;
  anio: number;
  mes: number;
  valor: number;
}
