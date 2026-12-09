import { beforeEach, describe, expect, it, vi } from "vitest";

// Igual que api-rifas: tokens simulados y adminDb espiado para comprobar que
// una petición rechazada nunca llega a la base de datos.
const { adminDb } = vi.hoisted(() => ({ adminDb: vi.fn(() => ({}) as never) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({
  adminAuth: () => ({
    verifyIdToken: async (token: string) => {
      if (token === "admin") return { uid: "adm", admin: true };
      if (token === "socio") return { uid: "beto" };
      throw new Error("token inválido");
    },
  }),
  adminDb,
}));

const { POST: crearPrestamo } = await import("@/app/api/prestamos/route");
const { POST: registrarPago } = await import("@/app/api/prestamos/[id]/pagos/route");
const { DELETE: borrarPago } = await import("@/app/api/prestamos/[id]/pagos/[pagoId]/route");

function peticion(metodo: string, token: string | null, cuerpo?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request("http://localhost/api/prestamos", {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }) as never;
}
const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;

const prestamo = { socioId: "beto", monto: 100_000, tasaPct: 5, fecha: "2026-12-05" };
const pago = { tipo: "capital", valor: 100_000, fecha: "2026-12-10", mesCubre: "2026-12" };

beforeEach(() => adminDb.mockClear());

describe("un socio NO puede registrar ni borrar préstamos o pagos", () => {
  it("responde 403 sin tocar la base de datos", async () => {
    expect((await crearPrestamo(peticion("POST", "socio", prestamo))).status).toBe(403);
    expect((await registrarPago(peticion("POST", "socio", pago), ctx({ id: "p1" }))).status).toBe(403);
    expect((await borrarPago(peticion("DELETE", "socio"), ctx({ id: "p1", pagoId: "a1" }))).status).toBe(403);
    expect(adminDb).not.toHaveBeenCalled();
  });

  it("sin sesión responde 401", async () => {
    expect((await crearPrestamo(peticion("POST", null, prestamo))).status).toBe(401);
    expect((await borrarPago(peticion("DELETE", "falso"), ctx({ id: "p1", pagoId: "a1" }))).status).toBe(401);
    expect(adminDb).not.toHaveBeenCalled();
  });
});

describe("la administradora con datos inválidos", () => {
  it("se rechaza con 400 y un mensaje claro antes de escribir", async () => {
    const res = await crearPrestamo(peticion("POST", "admin", { ...prestamo, monto: 0 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("El monto debe ser mayor que cero");
    expect((await crearPrestamo(peticion("POST", "admin", { ...prestamo, monto: 10.5 }))).status).toBe(400);
    expect((await registrarPago(peticion("POST", "admin", { ...pago, tipo: "otro" }), ctx({ id: "p1" }))).status).toBe(400);
    expect((await registrarPago(peticion("POST", "admin", pago), ctx({ id: "../socios" }))).status).toBe(400);
    expect((await borrarPago(peticion("DELETE", "admin"), ctx({ id: "p1", pagoId: "a/b" }))).status).toBe(400);
    expect(adminDb).not.toHaveBeenCalled();
  });
});
