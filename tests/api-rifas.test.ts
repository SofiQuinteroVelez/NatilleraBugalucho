import { beforeEach, describe, expect, it, vi } from "vitest";

// Sin Firebase real: el token "admin" tiene el claim admin, "socio" no,
// y cualquier otro es inválido. Si una petición rechazada llegara a la base
// de datos, adminDb() quedaría registrado como llamado.
const { adminDb } = vi.hoisted(() => ({ adminDb: vi.fn(() => ({}) as never) }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/firebase-admin", () => ({
  adminAuth: () => ({
    verifyIdToken: async (token: string) => {
      if (token === "admin") return { uid: "adm", admin: true };
      if (token === "socio") return { uid: "ana" };
      throw new Error("token inválido");
    },
  }),
  adminDb,
}));

const { POST } = await import("@/app/api/rifas/route");
const { PATCH, DELETE } = await import("@/app/api/rifas/[id]/route");

const rifaValida = {
  anio: 2026,
  mes: 12,
  fecha: "2026-12-26",
  participantes: [{ socioId: "ana", valor: 10_000 }],
};

function peticion(metodo: string, token: string | null, cuerpo?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request("http://localhost/api/rifas", {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  }) as never;
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

beforeEach(() => adminDb.mockClear());

describe("un socio NO puede ejecutar acciones de administradora", () => {
  const acciones: [string, () => Promise<Response>][] = [
    ["crear rifa", () => POST(peticion("POST", "socio", rifaValida))],
    ["elegirse ganador", () => PATCH(peticion("PATCH", "socio", { accion: "ganador", ganadorSocioId: "ana" }), ctx("2026-12"))],
    ["marcar premio pagado", () => PATCH(peticion("PATCH", "socio", { accion: "premioPagado", pagado: true }), ctx("2026-12"))],
    [
      "editar aportes",
      () => PATCH(peticion("PATCH", "socio", { accion: "aportes", fecha: "2026-12-26", participantes: [{ socioId: "ana", valor: 0 }] }), ctx("2026-12")),
    ],
    ["borrar rifa", () => DELETE(peticion("DELETE", "socio"), ctx("2026-12"))],
  ];

  for (const [nombre, llamar] of acciones) {
    it(`${nombre}: 403 sin tocar la base de datos`, async () => {
      const res = await llamar();
      expect(res.status).toBe(403);
      expect(adminDb).not.toHaveBeenCalled();
    });
  }
});

describe("sin sesión o con sesión inválida", () => {
  it("responde 401", async () => {
    expect((await POST(peticion("POST", null, rifaValida))).status).toBe(401);
    expect((await POST(peticion("POST", "falso", rifaValida))).status).toBe(401);
    expect((await DELETE(peticion("DELETE", null), ctx("2026-12"))).status).toBe(401);
    expect(adminDb).not.toHaveBeenCalled();
  });
});

describe("la administradora con datos inválidos", () => {
  it("se rechaza con 400 antes de escribir", async () => {
    const malos = [
      { ...rifaValida, participantes: [{ socioId: "ana", valor: -5 }] },
      { ...rifaValida, fecha: "2026-11-28" },
      { ...rifaValida, mes: 0 },
      null,
    ];
    for (const m of malos) {
      const res = await POST(peticion("POST", "admin", m));
      expect(res.status).toBe(400);
    }
    expect((await PATCH(peticion("PATCH", "admin", { accion: "x" }), ctx("2026-12"))).status).toBe(400);
    expect((await PATCH(peticion("PATCH", "admin", { accion: "premioPagado", pagado: true }), ctx("../socios"))).status).toBe(400);
    expect(adminDb).not.toHaveBeenCalled();
  });
});
