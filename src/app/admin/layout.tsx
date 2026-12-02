import { AdminShell } from "@/components/AdminShell";

// El panel se autentica en el navegador (Firebase Auth) y sus datos llegan en
// tiempo real desde Firestore, así que no se puede pintar en el servidor:
// se excluye de la validación de navegación instantánea.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <AdminShell>{children}</AdminShell>;
}
