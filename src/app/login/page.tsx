"use client";

import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSesion } from "@/components/AuthProvider";
import { Aviso } from "@/components/ui";
import { auth } from "@/lib/firebase";

export default function Login() {
  const { user, cargando } = useSesion();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!cargando && user) router.replace("/");
  }, [cargando, user, router]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch {
      setError("Correo o contraseña incorrectos.");
    } finally {
      setEnviando(false);
    }
  }

  async function recuperar() {
    setError(null);
    if (!email.trim()) return setError("Escribe tu correo para enviarte el enlace.");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setMensaje("Te enviamos un correo para cambiar la contraseña.");
    } catch {
      setError("No pudimos enviar el correo. Revisa que esté bien escrito.");
    }
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-10">
      <form onSubmit={entrar} className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          <Image src="/logo.png" alt="Natillera" width={850} height={524} loading="eager" className="mx-auto mb-3 h-auto w-56" />
          <h1 className="sr-only">Natillera</h1>
          <p className="text-sm text-muted">Consulta tus aportes y préstamos.</p>
        </div>
        <div>
          <label className="label" htmlFor="email">
            Correo
          </label>
          <input
            id="email"
            type="email"
            className="input"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            className="input"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        {error && <Aviso>{error}</Aviso>}
        {mensaje && <Aviso tono="ok">{mensaje}</Aviso>}
        <button className="btn-primary w-full" disabled={enviando}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
        <button type="button" onClick={recuperar} className="w-full text-center text-xs text-muted hover:underline">
          ¿Olvidaste tu contraseña?
        </button>
      </form>
    </main>
  );
}
