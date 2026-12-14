export const URL_API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    public estado: number,
  ) {
    super(mensaje);
  }
}

/** Llama a la API del servidor con el token Bearer de la sesión. */
export async function llamar<T>(ruta: string, token: string | null, opciones: RequestInit = {}): Promise<T> {
  const respuesta = await fetch(`${URL_API}${ruta}`, {
    ...opciones,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opciones.headers,
    },
  });
  const datos = await respuesta.json().catch(() => ({}));
  // Las rutas de negocio responden { ok: false, error } con 422: eso lo maneja cada pantalla.
  if (!respuesta.ok && !('ok' in datos)) {
    throw new ErrorApi(datos.error ?? datos.message ?? 'No se pudo conectar con el servidor.', respuesta.status);
  }
  return datos as T;
}

/** Inicio de sesión con Better Auth; el plugin bearer regresa el token en `set-auth-token`. */
export async function iniciarSesion(email: string, password: string): Promise<string> {
  const respuesta = await fetch(`${URL_API}/api/auth/sign-in/email`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const token = respuesta.headers.get('set-auth-token');
  if (!respuesta.ok || !token) throw new ErrorApi('Correo o contraseña incorrectos.', respuesta.status);
  return token;
}

export interface Contexto {
  usuario: { id: string; nombre: string; email: string };
  empresa: { id: string; nombre: string; giro: string; rol: string };
  sucursal: { id: string; nombre: string; zonaHoraria: string };
}
