import { describe, expect, it } from "vitest";
import { efectivoEnMano } from "../src/lib/calculos";
import { esquemaAccionRifa, esquemaGanador, esquemaNuevaRifa } from "../src/lib/esquemas";
import { ultimoSabado } from "../src/lib/fechas";
import {
  cajaRifas,
  calcularPozo,
  esGanadorValido,
  idRifa,
  parametrosRifa,
  parteEstimada,
  premioYReserva,
  repartoFinDeAnio,
  resumenAnual,
} from "../src/lib/rifas";
import type { Rifa } from "../src/lib/tipos";

const nueve = Array.from({ length: 9 }, (_, i) => ({ socioId: `s${i + 1}`, valor: 10_000 }));

function rifa(mes: number, pozo: number, extra: Partial<Rifa> = {}): Rifa {
  return {
    id: idRifa(2026, mes),
    anio: 2026,
    mes,
    fecha: ultimoSabado(2026, mes),
    valorBoleta: 10_000,
    porcentajePremio: 50,
    pozo,
    numParticipantes: pozo / 10_000,
    ganadorSocioId: null,
    premioPagado: false,
    ...extra,
  };
}

describe("ultimoSabado", () => {
  it("encuentra el último sábado del mes", () => {
    expect(ultimoSabado(2026, 12)).toBe("2026-12-26");
    expect(ultimoSabado(2027, 1)).toBe("2027-01-30");
    expect(ultimoSabado(2026, 10)).toBe("2026-10-31"); // el último día ya es sábado
    expect(ultimoSabado(2028, 2)).toBe("2028-02-26"); // año bisiesto
    expect(ultimoSabado(2027, 2)).toBe("2027-02-27");
  });
});

describe("pozo, premio y reserva", () => {
  it("9 socios × 10.000 = pozo 90.000, premio 45.000 y reserva 45.000", () => {
    const pozo = calcularPozo(nueve);
    expect(pozo).toBe(90_000);
    expect(premioYReserva(pozo, 50)).toEqual({ pozo: 90_000, premio: 45_000, reserva: 45_000 });
  });

  it("si alguien no paga, su valor es 0 y no suma al pozo", () => {
    const conUnoSinPagar = nueve.map((p, i) => (i === 0 ? { ...p, valor: 0 } : p));
    expect(calcularPozo(conUnoSinPagar)).toBe(80_000);
  });

  it("el premio se redondea hacia abajo y el peso sobrante va a la reserva", () => {
    expect(premioYReserva(10_001, 50)).toEqual({ pozo: 10_001, premio: 5_000, reserva: 5_001 });
    expect(premioYReserva(100_000, 33)).toEqual({ pozo: 100_000, premio: 33_000, reserva: 67_000 });
  });

  it("usa 10.000 y 50 % por defecto si la configuración no los tiene", () => {
    expect(parametrosRifa(null)).toEqual({ valorBoleta: 10_000, porcentajePremio: 50 });
    expect(parametrosRifa({ valorBoleta: 5_000, porcentajePremio: 60 })).toEqual({ valorBoleta: 5_000, porcentajePremio: 60 });
  });
});

describe("resumen anual", () => {
  it("acumula la reserva mes a mes y suma totales", () => {
    const r = resumenAnual([rifa(3, 80_000), rifa(1, 90_000), rifa(2, 90_000), rifa(1, 50_000, { anio: 2025 })], 2026);
    expect(r.filas.map((f) => f.rifa.mes)).toEqual([1, 2, 3]);
    expect(r.filas.map((f) => f.reservaAcumulada)).toEqual([45_000, 90_000, 130_000]);
    expect(r.totales).toEqual({ pozo: 260_000, premio: 130_000, reserva: 130_000, participantes: 26 });
  });
});

describe("reparto de fin de año", () => {
  it("si todos pagaron siempre, es en partes iguales", () => {
    const partes = repartoFinDeAnio(45_000, nueve);
    expect(partes.every((p) => p.parte === 5_000)).toBe(true);
  });

  it("es proporcional a lo aportado por cada socio", () => {
    const aportes = [
      { socioId: "a", valor: 10_000 },
      { socioId: "a", valor: 10_000 },
      { socioId: "b", valor: 10_000 },
      { socioId: "b", valor: 0 },
    ];
    expect(repartoFinDeAnio(15_000, aportes)).toEqual([
      { socioId: "a", aportado: 20_000, parte: 10_000 },
      { socioId: "b", aportado: 10_000, parte: 5_000 },
    ]);
  });

  it("reparte el sobrante del redondeo y la suma da exactamente la reserva", () => {
    const tres = [
      { socioId: "a", valor: 10_000 },
      { socioId: "b", valor: 10_000 },
      { socioId: "c", valor: 10_000 },
    ];
    const partes = repartoFinDeAnio(100, tres);
    expect(partes.map((p) => p.parte).sort()).toEqual([33, 33, 34]);
    expect(partes.reduce((t, p) => t + p.parte, 0)).toBe(100);

    // Caso desigual: 7 socios con aportes distintos y una reserva que no divide exacto.
    const desigual = [7, 3, 11, 5, 2, 13, 1].map((n, i) => ({ socioId: `s${i}`, valor: n * 10_000 }));
    for (const reserva of [1, 99, 12_345, 271_828, 1_000_001]) {
      const p = repartoFinDeAnio(reserva, desigual);
      expect(p.reduce((t, x) => t + x.parte, 0)).toBe(reserva);
      // Nadie se aleja más de un peso de su parte exacta.
      const total = desigual.reduce((t, x) => t + x.valor, 0);
      for (const x of p) expect(Math.abs(x.parte - (reserva * x.aportado) / total)).toBeLessThan(1);
    }
  });

  it("sin aportes no reparte nada", () => {
    expect(repartoFinDeAnio(0, nueve).every((p) => p.parte === 0)).toBe(true);
    expect(repartoFinDeAnio(1_000, [{ socioId: "a", valor: 0 }])).toEqual([{ socioId: "a", aportado: 0, parte: 0 }]);
  });

  it("la parte estimada del socio coincide con el reparto cuando divide exacto", () => {
    expect(parteEstimada(45_000, 10_000, 90_000)).toBe(5_000);
    expect(parteEstimada(100, 10_000, 30_000)).toBe(33);
    expect(parteEstimada(100, 0, 0)).toBe(0);
  });
});

describe("ganador", () => {
  const participantes = [
    { socioId: "ana", valor: 10_000 },
    { socioId: "beto", valor: 0 },
  ];

  it("solo puede ganar quien pagó ese mes", () => {
    expect(esGanadorValido("ana", participantes)).toBe(true);
    expect(esGanadorValido("beto", participantes)).toBe(false); // participó pero no pagó
    expect(esGanadorValido("carla", participantes)).toBe(false); // no participó
    expect(esquemaGanador(participantes).safeParse("ana").success).toBe(true);
    expect(esquemaGanador(participantes).safeParse("beto").success).toBe(false);
  });
});

describe("validación con zod", () => {
  const base = { anio: 2026, mes: 12, fecha: "2026-12-26", participantes: nueve };

  it("acepta una rifa válida", () => {
    expect(esquemaNuevaRifa.safeParse(base).success).toBe(true);
  });

  it("rechaza datos inválidos", () => {
    const casos = [
      { ...base, mes: 13 },
      { ...base, fecha: "2026-11-28" }, // fuera del mes
      { ...base, fecha: "26/12/2026" },
      { anio: 2026, mes: 2, fecha: "2026-02-31", participantes: nueve }, // no existe
      { ...base, participantes: [] },
      { ...base, participantes: [{ socioId: "a", valor: -1 }] },
      { ...base, participantes: [{ socioId: "a", valor: 10.5 }] },
      { ...base, participantes: [{ socioId: "a", valor: 1 }, { socioId: "a", valor: 2 }] },
    ];
    for (const c of casos) expect(esquemaNuevaRifa.safeParse(c).success, JSON.stringify(c)).toBe(false);
  });

  it("valida las acciones sobre una rifa", () => {
    expect(esquemaAccionRifa.safeParse({ accion: "ganador", ganadorSocioId: "ana" }).success).toBe(true);
    expect(esquemaAccionRifa.safeParse({ accion: "premioPagado", pagado: "si" }).success).toBe(false);
    expect(esquemaAccionRifa.safeParse({ accion: "borrarTodo" }).success).toBe(false);
  });
});

describe("efectivo en mano", () => {
  const sinRifas = {
    aportes: [{ valor: 100_000 }],
    multas: [{ valor: 2_000, pagada: true }, { valor: 2_000, pagada: false }],
    prestamos: [{ saldoCapital: 50_000 }],
    // Un abono antiguo (capital + interés juntos) y uno nuevo de solo interés.
    abonos: [
      { id: "a1", fecha: "2026-11-02", abonoCapital: 10_000, abonoInteres: 1_000 },
      { id: "a2", fecha: "2026-12-02", tipo: "interes" as const, valor: 500, mesCubre: "2026-12" },
    ],
    rifas: [],
  };

  it("mantiene la fórmula anterior cuando no hay rifas", () => {
    expect(efectivoEnMano(sinRifas)).toBe(100_000 + 2_000 + 1_500 - 50_000);
  });

  it("suma todo el pozo y resta el premio solo cuando ya se pagó", () => {
    expect(cajaRifas([rifa(12, 90_000)])).toBe(90_000); // reserva 45.000 + premio por entregar 45.000
    expect(cajaRifas([rifa(12, 90_000, { premioPagado: true })])).toBe(45_000); // queda la reserva
    expect(efectivoEnMano({ ...sinRifas, rifas: [rifa(12, 90_000, { premioPagado: true })] })).toBe(53_500 + 45_000);
  });
});
