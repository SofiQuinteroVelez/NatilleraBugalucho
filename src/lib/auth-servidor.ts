import "server-only";
import { adminAuth } from "./firebase-admin";

/** Error con código HTTP que los endpoints convierten en respuesta JSON. */
export class ErrorHttp extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Exige que quien llama sea la administradora: token de Firebase válido en
 * `Authorization: Bearer …` y claim `admin: true`. Si no, lanza ErrorHttp
 * (401 sin sesión, 403 si es un socio).
 */
export async function requireAdmin(request: Request): Promise<{ uid: string }> {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) throw new ErrorHttp(401, "No autenticado");
  let decoded: { uid: string; admin?: unknown };
  try {
    decoded = await adminAuth().verifyIdToken(token);
  } catch {
    throw new ErrorHttp(401, "Sesión inválida");
  }
  if (decoded.admin !== true) throw new ErrorHttp(403, "Solo la administradora");
  return { uid: decoded.uid };
}

/** Convierte cualquier error en una respuesta JSON; los inesperados no revelan detalles. */
export function respuestaError(e: unknown): Response {
  if (e instanceof ErrorHttp) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Error inesperado" }, { status: 500 });
}
