import type { ConfigNatillera, Rifa, RifaParticipante } from "./tipos";

// Único lugar con las reglas de negocio de las rifas. Lo usan el servidor
// (al guardar), el panel de la administradora y la vista del socio.

export const VALOR_BOLETA_DEFECTO = 10_000;
export const PORCENTAJE_PREMIO_DEFECTO = 50;

export function parametrosRifa(config: Pick<ConfigNatillera, "valorBoleta" | "porcentajePremio"> | null | undefined) {
  return {
    valorBoleta: config?.valorBoleta ?? VALOR_BOLETA_DEFECTO,
    porcentajePremio: config?.porcentajePremio ?? PORCENTAJE_PREMIO_DEFECTO,
  };
}

/** Id del documento de la rifa: "AAAA-MM". Garantiza una sola rifa por mes. */
export function idRifa(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/** Id del aporte de un socio a una rifa. Garantiza un solo registro por socio y rifa. */
export function idParticipante(rifaId: string, socioId: string): string {
  return `${rifaId}_${socioId}`;
}

/** Pozo = suma de lo que realmente aportó cada participante. */
export function calcularPozo(participantes: Pick<RifaParticipante, "valor">[]): number {
  return participantes.reduce((t, p) => t + p.valor, 0);
}

export interface Reparto {
  pozo: number;
  premio: number;
  reserva: number;
}

/** premio = floor(pozo × % / 100); reserva = pozo − premio (el peso que sobra va a la reserva). */
export function premioYReserva(pozo: number, porcentajePremio: number): Reparto {
  const premio = Math.floor((pozo * porcentajePremio) / 100);
  return { pozo, premio, reserva: pozo - premio };
}

/** Socios que pagaron (valor > 0): son los únicos que pueden ganar. */
export function quienesPagaron(participantes: Pick<RifaParticipante, "socioId" | "valor">[]): string[] {
  return participantes.filter((p) => p.valor > 0).map((p) => p.socioId);
}

export function esGanadorValido(socioId: string, participantes: Pick<RifaParticipante, "socioId" | "valor">[]): boolean {
  return quienesPagaron(participantes).includes(socioId);
}

export interface FilaRifaAnual extends Reparto {
  rifa: Rifa;
  reservaAcumulada: number;
}

export interface ResumenAnual {
  filas: FilaRifaAnual[];
  totales: Reparto & { participantes: number };
}

/** Tabla mes a mes de un año con la reserva acumulada. */
export function resumenAnual(rifas: Rifa[], anio: number): ResumenAnual {
  let acumulada = 0;
  const filas = rifas
    .filter((r) => r.anio === anio)
    .sort((a, b) => a.mes - b.mes)
    .map((rifa) => {
      const r = premioYReserva(rifa.pozo, rifa.porcentajePremio);
      acumulada += r.reserva;
      return { rifa, ...r, reservaAcumulada: acumulada };
    });
  return {
    filas,
    totales: {
      pozo: filas.reduce((t, f) => t + f.pozo, 0),
      premio: filas.reduce((t, f) => t + f.premio, 0),
      reserva: acumulada,
      participantes: filas.reduce((t, f) => t + f.rifa.numParticipantes, 0),
    },
  };
}

export interface ParteSocio {
  socioId: string;
  aportado: number;
  parte: number;
}

/**
 * Reparto de la reserva a fin de año en proporción a lo que cada socio aportó
 * a las rifas del año. Se redondea al peso con el método del mayor residuo:
 * cada socio recibe la parte entera de lo suyo y los pesos que sobran se dan,
 * uno por uno, a quienes tienen el mayor residuo. Así la suma de las partes
 * es exactamente igual a la reserva. Todo se calcula con enteros.
 */
export function repartoFinDeAnio(reserva: number, participantes: Pick<RifaParticipante, "socioId" | "valor">[]): ParteSocio[] {
  const porSocio = new Map<string, number>();
  for (const p of participantes) porSocio.set(p.socioId, (porSocio.get(p.socioId) ?? 0) + p.valor);
  const total = [...porSocio.values()].reduce((t, v) => t + v, 0);

  const filas = [...porSocio].map(([socioId, aportado]) => {
    const producto = reserva * aportado;
    return {
      socioId,
      aportado,
      parte: total > 0 ? Math.floor(producto / total) : 0,
      residuo: total > 0 ? producto % total : 0,
    };
  });
  if (total <= 0 || reserva <= 0) return filas.map(({ socioId, aportado }) => ({ socioId, aportado, parte: 0 }));

  let sobrante = reserva - filas.reduce((t, f) => t + f.parte, 0);
  const orden = [...filas].sort(
    (a, b) => b.residuo - a.residuo || b.aportado - a.aportado || a.socioId.localeCompare(b.socioId),
  );
  for (const f of orden) {
    if (sobrante <= 0) break;
    f.parte += 1;
    sobrante -= 1;
  }
  return filas.map(({ socioId, aportado, parte }) => ({ socioId, aportado, parte }));
}

/**
 * Lo que puede ver un socio: su parte estimada con solo los totales del grupo
 * (pozos de las rifas) y sus propios aportes. Puede diferir en un peso del
 * reparto final por el redondeo.
 */
export function parteEstimada(reserva: number, aportadoPorSocio: number, aportadoPorTodos: number): number {
  if (aportadoPorTodos <= 0) return 0;
  return Math.floor((reserva * aportadoPorSocio) / aportadoPorTodos);
}

/** Efectivo que dejan las rifas en la caja: todo lo recaudado menos los premios ya entregados. */
export function cajaRifas(rifas: Pick<Rifa, "pozo" | "porcentajePremio" | "premioPagado">[]): number {
  return rifas.reduce((t, r) => t + r.pozo - (r.premioPagado ? premioYReserva(r.pozo, r.porcentajePremio).premio : 0), 0);
}
