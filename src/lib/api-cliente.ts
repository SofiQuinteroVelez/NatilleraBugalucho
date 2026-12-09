"use client";

import type { User } from "firebase/auth";

/** Llama a un endpoint del servidor con el token de la sesión. Lanza Error con el mensaje del servidor. */
export async function llamarApi(user: User, metodo: "POST" | "PATCH" | "DELETE", url: string, cuerpo?: unknown) {
  const res = await fetch(url, {
    method: metodo,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await user.getIdToken()}` },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Error ${res.status}`);
  return data;
}
