import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { almacen } from './almacen';
import { ErrorApi, iniciarSesion, llamar, type Contexto } from './api';
import { guardarJSON, leerJSON } from './disco';

interface Sesion {
  cargando: boolean;
  token: string | null;
  contexto: Contexto | null;
  entrar: (email: string, password: string) => Promise<void>;
  salir: () => Promise<void>;
}

const SesionContext = createContext<Sesion | null>(null);
const CLAVE = 'hog-token';
const CONTEXTO = 'contexto';

export function SesionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [contexto, setContexto] = useState<Contexto | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargarContexto = useCallback(async (t: string) => {
    try {
      const ctx = await llamar<Contexto>('/api/v1/yo', t);
      setContexto(ctx);
      setToken(t);
      await guardarJSON(CONTEXTO, ctx);
    } catch (e) {
      // Sin red: se sigue con la última sesión conocida para poder vender sin internet.
      const guardado = e instanceof ErrorApi && e.estado === 401 ? null : await leerJSON<Contexto>(CONTEXTO);
      if (guardado) {
        setContexto(guardado);
        setToken(t);
        return;
      }
      if (e instanceof ErrorApi && e.estado === 401) await almacen.borrar(CLAVE);
      setToken(null);
      setContexto(null);
      throw e;
    }
  }, []);

  useEffect(() => {
    almacen
      .leer(CLAVE)
      .then((t) => (t ? cargarContexto(t) : undefined))
      .catch(() => undefined)
      .finally(() => setCargando(false));
  }, [cargarContexto]);

  const entrar = useCallback(
    async (email: string, password: string) => {
      const t = await iniciarSesion(email, password);
      await almacen.guardar(CLAVE, t);
      await cargarContexto(t);
    },
    [cargarContexto],
  );

  const salir = useCallback(async () => {
    await almacen.borrar(CLAVE);
    setToken(null);
    setContexto(null);
  }, []);

  return <SesionContext.Provider value={{ cargando, token, contexto, entrar, salir }}>{children}</SesionContext.Provider>;
}

export function useSesion() {
  const s = useContext(SesionContext);
  if (!s) throw new Error('useSesion debe usarse dentro de SesionProvider');
  return s;
}
