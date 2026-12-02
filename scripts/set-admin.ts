// Uso: npm run set-admin -- correo@ejemplo.com [contraseña] [Nombre]
// Da permisos de administradora a una cuenta. Si la cuenta no existe y se
// pasa una contraseña, la crea.
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const [email, password, nombre] = process.argv.slice(2);
if (!email) {
  console.error("Uso: npm run set-admin -- correo@ejemplo.com [contraseña] [Nombre]");
  process.exit(1);
}

const projectId = process.env.FIREBASE_PROJECT_ID;
const usaEmulador = !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
initializeApp(
  usaEmulador
    ? { projectId }
    : {
        credential: cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
        }),
      },
);

const auth = getAuth();

async function main() {
  let usuario = await auth.getUserByEmail(email).catch(() => null);
  if (!usuario) {
    if (!password) throw new Error(`No existe ${email}. Pasa una contraseña para crearla.`);
    usuario = await auth.createUser({ email, password, displayName: nombre ?? "Administradora" });
    console.log(`Cuenta creada: ${email}`);
  }
  await auth.setCustomUserClaims(usuario.uid, { ...(usuario.customClaims ?? {}), admin: true });
  console.log(`✔ ${email} ahora es administradora${usaEmulador ? " (emulador)" : ""}.`);
  console.log("  Debe cerrar sesión y volver a entrar para que el permiso aplique.");
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
