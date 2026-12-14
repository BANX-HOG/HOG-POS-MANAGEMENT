"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export interface EstadoFormulario {
  error?: string;
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function entrar(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  try {
    await auth.api.signInEmail({
      body: { email: texto(form, "email"), password: String(form.get("password") ?? "") },
      headers: await headers(),
    });
  } catch {
    return { error: "Correo o contraseña incorrectos." };
  }
  redirect("/pos");
}

export async function registrarse(_: EstadoFormulario, form: FormData): Promise<EstadoFormulario> {
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "La contraseña debe tener al menos 8 caracteres." };
  try {
    await auth.api.signUpEmail({
      body: { name: texto(form, "nombre"), email: texto(form, "email"), password },
      headers: await headers(),
    });
  } catch {
    return { error: "No pudimos crear la cuenta. ¿Ese correo ya está registrado?" };
  }
  redirect("/bienvenida");
}

export async function salir() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/entrar");
}
