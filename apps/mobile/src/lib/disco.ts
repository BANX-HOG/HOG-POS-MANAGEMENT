import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

// Datos que deben sobrevivir sin red: la cola de ventas, el catálogo y el contexto.
// En el teléfono van a un archivo de la app; en web (solo desarrollo), a localStorage.
// No se guardan aquí secretos: el token vive en el llavero (almacen.ts).

export async function leerJSON<T>(nombre: string): Promise<T | null> {
  try {
    if (Platform.OS === 'web') {
      const v = globalThis.localStorage?.getItem(`hog:${nombre}`);
      return v ? (JSON.parse(v) as T) : null;
    }
    const archivo = new File(Paths.document, `${nombre}.json`);
    if (!archivo.exists) return null;
    return JSON.parse(await archivo.text()) as T;
  } catch {
    return null;
  }
}

export async function guardarJSON(nombre: string, valor: unknown): Promise<void> {
  const texto = JSON.stringify(valor);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(`hog:${nombre}`, texto);
    return;
  }
  const archivo = new File(Paths.document, `${nombre}.json`);
  if (!archivo.exists) archivo.create();
  await archivo.write(texto);
}
