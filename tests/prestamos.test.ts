import { describe, expect, it } from "vitest";
import { efectivoEnMano } from "../src/lib/calculos";
import { esquemaNuevoPrestamo, esquemaPagoPrestamo } from "../src/lib/esquemas";
import { decimalATexto, filtrarDecimal, formatearMiles, leerDecimal, leerEntero } from "../src/lib/numeros";
import {
  estadoPrestamo,
  interesesPorMes,
  mesesEntre,
  mesSugerido,
  normalizarPagos,
  saldoAlInicioDelMes,
} from "../src/lib/prestamos";
import type { Abono } from "../src/lib/tipos";

const p = { monto: 100_000, tasaMensual: 0.05, fechaDesembolso: "2026-12-05" };
const pago = (tipo: "interes" | "capital", valor: number, fecha: string, mesCubre = fecha.slice(0, 7)) =>
  ({ tipo, valor, fecha, mesCubre }) as const;

describe("campos de dinero", () => {
  it("formatea miles y lee el número limpio (50000, 100000, 1500000)", () => {
    expect(formatearMiles(50_000)).toBe("50.000");
    expect(formatearMiles(100_000)).toBe("100.000");
    expect(formatearMiles(1_500_000)).toBe("1.500.000");
    expect(formatearMiles(null)).toBe("");
    expect(leerEntero("50000")).toBe(50_000);
    expect(leerEntero("100.000")).toBe(100_000);
    expect(leerEntero("$ 1.500.000")).toBe(1_500_000);
    expect(leerEntero("1.500.0005")).toBe(15_000_005); // se sigue escribiendo
    expect(leerEntero("")).toBeNull();
    expect(leerEntero("abc")).toBeNull();
    expect(leerEntero("007")).toBe(7);
  });

  it("lee porcentajes con coma o punto", () => {
    expect(leerDecimal("2,5")).toBe(2.5);
    expect(leerDecimal("2.5")).toBe(2.5);
    expect(leerDecimal("5")).toBe(5);
    expect(leerDecimal("")).toBeNull();
    expect(leerDecimal("2,")).toBeNull();
    expect(filtrarDecimal("2,5,3a")).toBe("2,53");
    expect(decimalATexto(0.025 * 100)).toBe("2,5");
  });

  it("zod: monto entero mayor que cero, con mensajes en español", () => {
    const base = { socioId: "ana", monto: 100_000, tasaPct: 2.5, fecha: "2026-12-05" };
    expect(esquemaNuevoPrestamo.safeParse(base).success).toBe(true);
    for (const monto of [50_000, 100_000, 1_500_000]) expect(esquemaNuevoPrestamo.safeParse({ ...base, monto }).success).toBe(true);
    const errores: [unknown, string][] = [
      [0, "El monto debe ser mayor que cero"],
      [-1, "El monto debe ser mayor que cero"],
      [10.5, "El monto debe ser un número entero de pesos, sin decimales"],
      [null, "Escribe el monto"],
    ];
    for (const [monto, msg] of errores) expect(esquemaNuevoPrestamo.safeParse({ ...base, monto }).error?.issues[0].message).toBe(msg);
    expect(esquemaNuevoPrestamo.safeParse({ ...base, tasaPct: 101 }).success).toBe(false);
  });

  it("zod: pago con tipo, valor y mes", () => {
    const ok = { tipo: "interes", valor: 5_000, fecha: "2026-12-10", mesCubre: "2026-12" };
    expect(esquemaPagoPrestamo.safeParse(ok).success).toBe(true);
    expect(esquemaPagoPrestamo.safeParse({ ...ok, tipo: "multa" }).success).toBe(false);
    expect(esquemaPagoPrestamo.safeParse({ ...ok, mesCubre: "2026-13" }).success).toBe(false);
    expect(esquemaPagoPrestamo.safeParse({ ...ok, valor: 0 }).success).toBe(false);
  });
});

describe("interés mensual (mes o fracción)", () => {
  it("100.000 al 5 %: el mes del desembolso causa 5.000", () => {
    const e = estadoPrestamo(p, [], "2026-12-20");
    expect(e.interesDelMes).toBe(5_000);
    expect(e.interesCausado).toBe(5_000);
    expect(e.interesPendiente).toBe(5_000);
    expect(e.saldoCapital).toBe(100_000);
  });

  it("ejemplo: paga 5.000 de interés y abona 20.000 a capital", () => {
    const pagos = [pago("interes", 5_000, "2026-12-10"), pago("capital", 20_000, "2026-12-15")];
    const dic = estadoPrestamo(p, pagos, "2026-12-20");
    expect(dic.saldoCapital).toBe(80_000);
    expect(dic.interesDelMes).toBe(5_000); // diciembre se calcula con el saldo al inicio del mes
    expect(dic.interesPagado).toBe(5_000);
    expect(dic.interesPendiente).toBe(0);
    expect(dic.interesProximoMes).toBe(4_000);

    const ene = estadoPrestamo(p, pagos, "2027-01-10");
    expect(ene.interesDelMes).toBe(4_000); // 80.000 × 5 %
    expect(ene.interesCausado).toBe(9_000);
    expect(ene.interesPendiente).toBe(4_000);
    expect(ene.totalAdeudado).toBe(84_000);
  });

  it("el abono a capital baja el interés desde el mes siguiente", () => {
    const pagos = [pago("capital", 50_000, "2027-01-31")];
    expect(saldoAlInicioDelMes(100_000, pagos, "2027-01")).toBe(100_000);
    expect(saldoAlInicioDelMes(100_000, pagos, "2027-02")).toBe(50_000);
    expect(estadoPrestamo(p, pagos, "2027-02-01").meses.map((m) => m.interes)).toEqual([5_000, 5_000, 2_500]);
  });

  it("los pagos de interés no bajan el saldo", () => {
    expect(estadoPrestamo(p, [pago("interes", 30_000, "2026-12-10")], "2026-12-20").saldoCapital).toBe(100_000);
  });

  it("al pagar todo el capital deja de causar interés", () => {
    const pagos = [pago("interes", 5_000, "2026-12-30"), pago("capital", 100_000, "2026-12-30")];
    const e = estadoPrestamo(p, pagos, "2027-06-01");
    expect(e.saldoCapital).toBe(0);
    expect(e.interesCausado).toBe(5_000);
    expect(e.interesDelMes).toBe(0);
    expect(e.totalAdeudado).toBe(0);
  });

  it("acepta tasas con decimales (2,5 %) y redondea al peso", () => {
    expect(estadoPrestamo({ ...p, tasaMensual: 0.025 }, [], "2026-12-20").interesDelMes).toBe(2_500);
    expect(estadoPrestamo({ ...p, monto: 33_333, tasaMensual: 0.025 }, [], "2026-12-20").interesDelMes).toBe(833);
  });

  it("sugiere el primer mes sin cubrir", () => {
    const pagos = [pago("interes", 5_000, "2027-01-05", "2026-12")];
    const e = estadoPrestamo(p, pagos, "2027-02-10");
    expect(mesSugerido(e, pagos, "2027-02-10")).toBe("2027-01");
    expect(mesesEntre("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });
});

describe("abonos antiguos", () => {
  it("se convierten sin perder nada: capital e interés por separado", () => {
    const abonos: Abono[] = [
      { id: "viejo", fecha: "2026-11-30", abonoCapital: 20_000, abonoInteres: 3_000 },
      { id: "soloInteres", fecha: "2026-10-30", abonoCapital: 0, abonoInteres: 1_000 },
      { id: "nuevo", fecha: "2026-12-10", tipo: "interes", valor: 5_000, mesCubre: "2026-12", nota: "dic" },
    ];
    const pagos = normalizarPagos(abonos);
    expect(pagos).toEqual([
      { id: "viejo:capital", abonoId: "viejo", prestamoId: undefined, tipo: "capital", valor: 20_000, fecha: "2026-11-30", mesCubre: "2026-11", legado: true },
      { id: "viejo:interes", abonoId: "viejo", prestamoId: undefined, tipo: "interes", valor: 3_000, fecha: "2026-11-30", mesCubre: "2026-11", legado: true },
      { id: "soloInteres:interes", abonoId: "soloInteres", prestamoId: undefined, tipo: "interes", valor: 1_000, fecha: "2026-10-30", mesCubre: "2026-10", legado: true },
      { id: "nuevo", abonoId: "nuevo", prestamoId: undefined, tipo: "interes", valor: 5_000, fecha: "2026-12-10", mesCubre: "2026-12", nota: "dic", legado: false },
    ]);
    // El saldo de capital es el mismo que guardaba el cálculo anterior.
    expect(estadoPrestamo({ ...p, fechaDesembolso: "2026-10-01" }, pagos, "2026-12-20").saldoCapital).toBe(80_000);
  });
});

describe("intereses cobrados mes a mes", () => {
  it("agrupa por fecha de pago y acumula; ignora capital y otros años", () => {
    const pagos = [
      pago("interes", 5_000, "2026-01-10"),
      pago("interes", 4_000, "2026-03-10", "2026-02"),
      pago("interes", 1_000, "2026-03-20"),
      pago("capital", 20_000, "2026-03-20"),
      pago("interes", 9_999, "2025-12-31"),
    ];
    const { filas, total } = interesesPorMes(pagos, 2026);
    expect(filas.slice(0, 4)).toEqual([
      { mes: 1, cobrado: 5_000, acumulado: 5_000 },
      { mes: 2, cobrado: 0, acumulado: 5_000 },
      { mes: 3, cobrado: 5_000, acumulado: 10_000 },
      { mes: 4, cobrado: 0, acumulado: 10_000 },
    ]);
    expect(filas[11].acumulado).toBe(10_000);
    expect(total).toBe(10_000);
  });
});

describe("efectivo en mano con pagos de préstamos", () => {
  it("sigue cuadrando: el desembolso sale, el capital y los intereses entran", () => {
    const base = { aportes: [{ valor: 200_000 }], multas: [], rifas: [] };
    // Préstamo de 100.000: sale de la caja.
    expect(efectivoEnMano({ ...base, prestamos: [{ saldoCapital: 100_000 }], abonos: [] })).toBe(100_000);
    // Paga 5.000 de interés y 20.000 a capital (el saldo guardado baja a 80.000).
    const abonos: Abono[] = [
      { id: "i", fecha: "2026-12-10", tipo: "interes", valor: 5_000, mesCubre: "2026-12" },
      { id: "c", fecha: "2026-12-15", tipo: "capital", valor: 20_000, mesCubre: "2026-12" },
    ];
    expect(efectivoEnMano({ ...base, prestamos: [{ saldoCapital: 80_000 }], abonos })).toBe(125_000);
  });
});
