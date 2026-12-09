import { z } from "zod";
import { parseISO, toISO } from "./fechas";
import { esGanadorValido } from "./rifas";
import type { RifaParticipante } from "./tipos";

// Validación de las rifas. La usan el formulario (antes de enviar) y el
// servidor (siempre, sin confiar en lo que llega del navegador).

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (AAAA-MM-DD)")
  // Rechaza fechas imposibles como 2026-02-31 (JavaScript las corre al mes siguiente).
  .refine((f) => {
    const d = parseISO(f);
    return !Number.isNaN(d.getTime()) && toISO(d) === f;
  }, "Fecha inválida");

/** Monto en pesos: entero mayor que cero. */
export const dinero = z
  .number("Escribe el monto")
  .refine((n) => Number.isFinite(n), "Escribe el monto")
  .pipe(z.int("El monto debe ser un número entero de pesos, sin decimales").positive("El monto debe ser mayor que cero").max(100_000_000_000, "El monto es demasiado grande"));

/** Porcentaje con decimales entre 0 y 100 (ej. 2,5). */
export const porcentaje = z
  .number("Escribe el porcentaje")
  .min(0, "El porcentaje no puede ser negativo")
  .max(100, "El porcentaje no puede pasar de 100");

const mes = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mes inválido (AAAA-MM)");
const nota = z.string().trim().max(300, "La nota es muy larga").optional().default("");

export const esquemaNuevoPrestamo = z.object({
  socioId: z.string().trim().min(1, "Elige el socio").max(128),
  monto: dinero,
  tasaPct: porcentaje,
  fecha,
  nota,
});

export const esquemaPagoPrestamo = z.object({
  tipo: z.enum(["interes", "capital"], "Elige si el pago es de interés o de capital"),
  valor: dinero,
  fecha,
  mesCubre: mes,
  nota,
});

export type NuevoPrestamo = z.infer<typeof esquemaNuevoPrestamo>;
export type PagoPrestamoEntrada = z.infer<typeof esquemaPagoPrestamo>;

/** Valores de dinero y porcentajes de la Configuración. El mensaje indica el campo. */
export const esquemaConfigValores = z.object({
  multaPorSemana: z
    .number("Multa: escribe un valor (0 si no hay multa)")
    .pipe(z.int("Multa: debe ser un número entero de pesos").min(0, "Multa: no puede ser negativa")),
  tasaPct: z.number("Interés mensual: escribe un porcentaje, ej. 2,5").min(0, "Interés mensual: no puede ser negativo").max(100, "Interés mensual: no puede pasar de 100"),
  valorBoleta: z
    .number("Aporte a la polla: escribe el monto")
    .pipe(z.int("Aporte a la polla: debe ser un número entero de pesos").positive("Aporte a la polla: debe ser mayor que cero")),
  porcentajePremio: z
    .number("Premio de la polla: escribe un porcentaje")
    .pipe(z.int("Premio de la polla: debe ser un porcentaje entero").min(0, "Premio de la polla: no puede ser negativo").max(100, "Premio de la polla: no puede pasar de 100")),
});

export const esquemaId = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, "Identificador inválido");

export const esquemaIdRifa = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Polla inválida");

const aporte = z.object({
  socioId: z.string().trim().min(1, "Falta el socio").max(128),
  valor: z.int("El valor debe ser un número entero de pesos").min(0, "El valor no puede ser negativo").max(100_000_000),
});

const participantes = z
  .array(aporte)
  .min(1, "Marca al menos un participante")
  .max(500)
  .refine((ps) => new Set(ps.map((p) => p.socioId)).size === ps.length, "Hay un socio repetido");

export function fechaEnElMes(anio: number, mes: number, f: string): boolean {
  return f.slice(0, 7) === `${anio}-${String(mes).padStart(2, "0")}`;
}

export const esquemaNuevaRifa = z
  .object({
    anio: z.int().min(2000).max(2100),
    mes: z.int().min(1, "Mes inválido").max(12, "Mes inválido"),
    fecha,
    participantes,
  })
  .refine((r) => fechaEnElMes(r.anio, r.mes, r.fecha), { message: "La fecha debe estar dentro del mes de la polla", path: ["fecha"] });

export type NuevaRifa = z.infer<typeof esquemaNuevaRifa>;

/** Acciones sobre una rifa existente (PATCH /api/rifas/[id]). */
export const esquemaAccionRifa = z.discriminatedUnion("accion", [
  z.object({ accion: z.literal("ganador"), ganadorSocioId: z.string().trim().min(1).max(128).nullable() }),
  z.object({ accion: z.literal("premioPagado"), pagado: z.boolean() }),
  z.object({ accion: z.literal("aportes"), fecha, participantes }),
]);

export type AccionRifa = z.infer<typeof esquemaAccionRifa>;

/** El ganador tiene que ser uno de los participantes que pagó ese mes. */
export function esquemaGanador(participantesRifa: Pick<RifaParticipante, "socioId" | "valor">[]) {
  return z
    .string()
    .refine((id) => esGanadorValido(id, participantesRifa), "El ganador debe ser uno de los participantes que pagó ese mes");
}

/** Primer mensaje de error de zod, para mostrarlo tal cual. */
export function mensajeError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Datos inválidos";
}
