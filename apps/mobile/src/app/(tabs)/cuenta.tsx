import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, estilos } from '@/components/ui';
import { URL_API } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

export default function Cuenta() {
  const { contexto, salir } = useSesion();
  return (
    <SafeAreaView style={estilos.pantalla} edges={['top']}>
      <View style={{ padding: 16, gap: 16 }}>
        <Text style={estilos.titulo}>Cuenta</Text>
        <View style={[estilos.tarjeta, { gap: 6 }]}>
          <Text style={{ fontSize: 17, fontWeight: '600' }}>{contexto?.usuario.nombre}</Text>
          <Text style={{ color: colores.tintaSuave }}>{contexto?.usuario.email}</Text>
          <Text style={{ marginTop: 8 }}>{contexto?.empresa.nombre} · {contexto?.sucursal.nombre}</Text>
        </View>
        <Boton titulo="Cerrar sesión" secundario onPress={salir} />
        <Text style={{ fontSize: 12, color: colores.tintaSuave }}>Servidor: {URL_API}</Text>
      </View>
    </SafeAreaView>
  );
}
