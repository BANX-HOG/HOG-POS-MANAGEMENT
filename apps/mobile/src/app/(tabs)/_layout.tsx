import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { colores } from '@/lib/tema';

const icono = (simbolo: string) =>
  function Icono({ color }: { color: ColorValue }) {
    return <Text style={{ color, fontSize: 20 }}>{simbolo}</Text>;
  };

export default function LayoutTabs() {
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
      <Tabs.Screen name="cuenta" options={{ title: 'Cuenta', tabBarIcon: icono('☰') }} />
    </Tabs>
  );
}
