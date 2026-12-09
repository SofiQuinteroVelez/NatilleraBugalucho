import { describe, expect, it } from "vitest";
import { estadoAhorro, sabadosEsperados, sociosParaMultar, totalMultasPendientes } from "../src/lib/calculos";
import { estadoPrestamoDiario as estadoPrestamo } from "../src/lib/prestamos-legado";
import { esSabado, hoyISO, proximoSabado, sabadoAnterior, sabadosDelAnio } from "../src/lib/fechas";

const config = { fechaInicio: "2027-01-02", fechaFin: "2027-12-25" };

describe("fechas", () => {
  it("encuentra los sábados", () => {
    expect(esSabado("2027-01-02")).toBe(true);
    expect(proximoSabado("2027-01-01")).toBe("2027-01-02");
    expect(sabadoAnterior("2027-01-05")).toBe("2027-01-02");
    expect(sabadoAnterior("2027-01-02")).toBe("2027-01-02");
    expect(sabadosDelAnio(2027)).toHaveLength(52);
  });

  it("usa la hora de Colombia", () => {
    // 2027-01-03 02:00 UTC = 2027-01-02 21:00 en Bogotá
    expect(hoyISO(new Date("2027-01-03T02:00:00Z"))).toBe("2027-01-02");
  });
});

describe("ahorro", () => {
  it("lista los sábados esperados hasta hoy", () => {
    expect(sabadosEsperados(config, "2027-01-20")).toEqual(["2027-01-02", "2027-01-09", "2027-01-16"]);
    expect(sabadosEsperados(config, "2026-12-30")).toEqual([]);
    expect(sabadosEsperados(config, "2028-03-01")).toHaveLength(52);
  });

  it("calcula atraso: cuota 20.000 y 3 sábados sin pagar", () => {
    const aportes = [{ fechaSabado: "2027-01-02", valor: 20000 }];
    const e = estadoAhorro({ cuotaSemanal: 20000 }, aportes, config, "2027-01-28");
    expect(e.totalAportado).toBe(20000);
    expect(e.sabadosAtrasados).toEqual(["2027-01-09", "2027-01-16", "2027-01-23"]);
    expect(e.valorAtrasado).toBe(60000);
    expect(e.alDia).toBe(false);
  });

  it("el sábado actual no cuenta como atraso todavía", () => {
    const aportes = [{ fechaSabado: "2027-01-02", valor: 20000 }];
    const e = estadoAhorro({ cuotaSemanal: 20000 }, aportes, config, "2027-01-09");
    expect(e.alDia).toBe(true);
    expect(e.pendienteHoy).toBe(true);
  });

  it("genera multas solo para socios activos sin aporte ni multa", () => {
    const socios = [
      { id: "a", activo: true },
      { id: "b", activo: true },
      { id: "c", activo: true },
      { id: "d", activo: false },
    ];
    expect(sociosParaMultar(socios, [{ socioId: "a" }], [{ socioId: "b" }])).toEqual(["c"]);
    expect(totalMultasPendientes([{ valor: 2000, pagada: false }, { valor: 2000, pagada: true }])).toBe(2000);
  });
});

describe("préstamos (cálculo diario anterior, solo para comparar)", () => {
  const p = { monto: 1_000_000, tasaMensual: 0.03, fechaDesembolso: "2027-01-01" };

  it("causa 30.000 de interés tras 30 días al 3%", () => {
    const e = estadoPrestamo(p, [], "2027-01-31");
    expect(e.interesPendiente).toBe(30000);
    expect(e.totalAdeudado).toBe(1_030_000);
  });

  it("calcula interés por tramos con el saldo vigente", () => {
    const abonos = [{ fecha: "2027-01-31", abonoCapital: 500_000, abonoInteres: 30_000 }];
    const e = estadoPrestamo(p, abonos, "2027-03-02");
    expect(e.saldoCapital).toBe(500_000);
    expect(e.interesCausado).toBe(45_000); // 30.000 + 500.000 × 3% × 30/30
    expect(e.interesPendiente).toBe(15_000);
  });

  it("deja de causar interés cuando se paga el capital", () => {
    const abonos = [{ fecha: "2027-01-31", abonoCapital: 1_000_000, abonoInteres: 30_000 }];
    const e = estadoPrestamo(p, abonos, "2027-06-01");
    expect(e.saldoCapital).toBe(0);
    expect(e.totalAdeudado).toBe(0);
  });
});
