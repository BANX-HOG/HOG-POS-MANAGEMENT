import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// En web (solo para desarrollo) SecureStore no existe; usamos localStorage.
export const almacen = {
  async leer(clave: string) {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(clave) ?? null;
    return SecureStore.getItemAsync(clave);
  },
  async guardar(clave: string, valor: string) {
    if (Platform.OS === 'web') return globalThis.localStorage?.setItem(clave, valor);
    return SecureStore.setItemAsync(clave, valor);
  },
  async borrar(clave: string) {
    if (Platform.OS === 'web') return globalThis.localStorage?.removeItem(clave);
    return SecureStore.deleteItemAsync(clave);
  },
};
