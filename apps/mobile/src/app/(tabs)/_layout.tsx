import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { useCola, useSincronizarCola } from '@/lib/cola';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

const icono = (simbolo: string) =>
  function Icono({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{simbolo}</Text>;
  };

export default function LayoutTabs() {
  const { token } = useSesion();
  const pendientes = useCola();
  useSincronizarCola(token);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colores.hog,
        tabBarInactiveTintColor: colores.tintaSuave,
        tabBarStyle: { backgroundColor: colores.blanco },
        sceneStyle: { backgroundColor: colores.crema },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Vender', tabBarIcon: icono('$') }} />
      <Tabs.Screen name="checador" options={{ title: 'Checador', tabBarIcon: icono('◷') }} />
      <Tabs.Screen
        name="cuenta"
        options={{ title: 'Cuenta', tabBarIcon: icono('☰'), tabBarBadge: pendientes.length > 0 ? pendientes.length : undefined }}
      />
    </Tabs>
  );
}
