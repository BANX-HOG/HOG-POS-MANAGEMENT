import { formatoMXN } from '@hog/core';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, estilos } from '@/components/ui';
import { URL_API } from '@/lib/api';
import { descartar, sincronizar, useCola } from '@/lib/cola';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

export default function Cuenta() {
  const { contexto, salir, token } = useSesion();
  const pendientes = useCola();
  const [subiendo, setSubiendo] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);

  async function subir() {
    setSubiendo(true);
    await sincronizar(token).catch(() => undefined);
    setSubiendo(false);
  }

  return (
    <SafeAreaView style={estilos.pantalla} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <Text style={estilos.titulo}>Cuenta</Text>
        <View style={[estilos.tarjeta, { gap: 6 }]}>
          <Text style={{ fontSize: 17, fontWeight: '600' }}>{contexto?.usuario.nombre}</Text>
          <Text style={{ color: colores.tintaSuave }}>{contexto?.usuario.email}</Text>
          <Text style={{ marginTop: 8 }}>{contexto?.empresa.nombre} · {contexto?.sucursal.nombre}</Text>
        </View>

        {pendientes.length > 0 && (
          <View style={[estilos.tarjeta, { gap: 10 }]}>
            <Text style={estilos.etiqueta}>Ventas por subir ({pendientes.length})</Text>
            {pendientes.map((v) => (
              <View key={v.id} style={{ gap: 4, borderTopWidth: 1, borderTopColor: colores.borde, paddingTop: 8 }}>
                <Text style={{ fontSize: 15 }}>
                  {new Date(v.creadaEn).toLocaleTimeString('es-MX', { timeStyle: 'short' })} · {v.descripcion}
                </Text>
                {v.ultimoError && <Text style={estilos.error}>{v.ultimoError}</Text>}
                {v.ultimoError &&
                  (confirmar === v.id ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Boton titulo="Sí, descartar" onPress={() => descartar(v.id)} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Boton titulo="No" secundario onPress={() => setConfirmar(null)} />
                      </View>
                    </View>
                  ) : (
                    <Boton titulo={`Descartar venta de ${formatoMXN(v.totalDispositivoCentavos)}`} secundario onPress={() => setConfirmar(v.id)} />
                  ))}
              </View>
            ))}
            <Boton titulo="Subir ahora" onPress={subir} cargando={subiendo} />
          </View>
        )}

        {pendientes.length > 0 ? (
          <Text style={{ color: colores.tintaSuave }}>Sube las ventas pendientes antes de cerrar sesión.</Text>
        ) : (
          <Boton titulo="Cerrar sesión" secundario onPress={salir} />
        )}
        <Text style={{ fontSize: 12, color: colores.tintaSuave }}>Servidor: {URL_API}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}
