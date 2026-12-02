import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

/**
 * Crea la cuenta de un socio (Firebase Auth) y su documento en /socios.
 * Solo la administradora puede llamarla: se valida su token y el claim admin.
 */
export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return Response.json({ error: "No autenticado" }, { status: 401 });

  let adminUid: string;
  try {
    const decoded = await adminAuth().verifyIdToken(token);
    if (decoded.admin !== true) return Response.json({ error: "Solo la administradora" }, { status: 403 });
    adminUid = decoded.uid;
  } catch {
    return Response.json({ error: "Sesión inválida" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const nombre = String(body?.nombre ?? "").trim();
  const email = String(body?.email ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const documento = String(body?.documento ?? "").trim();
  const telefono = String(body?.telefono ?? "").trim();
  const cuotaSemanal = Number(body?.cuotaSemanal);

  if (!nombre || !email) return Response.json({ error: "Nombre y correo son obligatorios" }, { status: 400 });
  if (password.length < 6) return Response.json({ error: "La contraseña debe tener al menos 6 caracteres" }, { status: 400 });
  if (!Number.isFinite(cuotaSemanal) || cuotaSemanal <= 0)
    return Response.json({ error: "La cuota semanal debe ser mayor que cero" }, { status: 400 });

  let uid: string;
  try {
    const user = await adminAuth().createUser({ email, password, displayName: nombre });
    uid = user.uid;
  } catch (e) {
    const code = (e as { code?: string }).code;
    const msg = code === "auth/email-already-exists" ? "Ya existe una cuenta con ese correo" : "No se pudo crear la cuenta";
    return Response.json({ error: msg }, { status: 400 });
  }

  await adminDb().doc(`socios/${uid}`).set({
    nombre,
    email,
    documento,
    telefono,
    cuotaSemanal,
    activo: true,
    creadoEn: FieldValue.serverTimestamp(),
    creadoPor: adminUid,
  });

  return Response.json({ id: uid });
}
