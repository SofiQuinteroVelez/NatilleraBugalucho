import type { Abono, Aporte, ConfigNatillera, Multa, Prestamo, Rifa, Socio } from "./tipos";
import { sumarDias } from "./fechas";
import { deTipo, normalizarPagos, sumar } from "./prestamos";
import { cajaRifas } from "./rifas";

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

export interface EntradasEfectivo {
  aportes: Pick<Aporte, "valor">[];
  multas: Pick<Multa, "valor" | "pagada">[];
  prestamos: Pick<Prestamo, "saldoCapital">[];
  /** Abonos de todos los préstamos, en formato nuevo o antiguo. */
  abonos: Abono[];
  rifas: Pick<Rifa, "pozo" | "porcentajePremio" | "premioPagado">[];
}

/**
 * Efectivo que debe tener la natillera en la caja:
 *   aportes + multas pagadas + intereses cobrados − capital prestado aún sin devolver
 *   + rifas (todo lo recaudado − premios ya entregados).
 * El capital abonado ya está descontado del saldo de cada préstamo.
 */
export function efectivoEnMano(e: EntradasEfectivo): number {
  const aportes = e.aportes.reduce((t, a) => t + a.valor, 0);
  const multas = e.multas.filter((m) => m.pagada).reduce((t, m) => t + m.valor, 0);
  const intereses = sumar(deTipo(normalizarPagos(e.abonos), "interes"));
  const prestado = e.prestamos.reduce((t, p) => t + p.saldoCapital, 0);
  return aportes + multas + intereses - prestado + cajaRifas(e.rifas);
}
