import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, estilos } from '@/components/ui';
import { llamar } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

interface Checada {
  tipo: 'ENTRADA' | 'SALIDA';
  registradoEn: string;
  geocerca: string;
  distanciaM: number | null;
}

type Resultado = { ok: true; tipo: 'ENTRADA' | 'SALIDA' } | { ok: false; error: string };

const GEOCERCA: Record<string, string> = {
  DENTRO: 'en sucursal',
  FUERA: 'fuera de la sucursal',
  SIN_GEOCERCA: 'sucursal sin geocerca',
  SIN_UBICACION: 'sin ubicación',
};

export default function Checador() {
  const { token, contexto } = useSesion();
  const [checadas, setChecadas] = useState<Checada[]>([]);
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const d = await llamar<{ checadas: Checada[] }>('/api/v1/jornada', token);
      setChecadas(d.checadas);
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudieron cargar tus registros.' });
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const siguiente = checadas[0]?.tipo === 'ENTRADA' ? 'SALIDA' : 'ENTRADA';

  async function checar() {
    setEnviando(true);
    setMensaje(null);
    try {
      // La ubicación solo se pide al checar; si el permiso se niega, se registra sin ubicación.
      let coords: Location.LocationObjectCoords | null = null;
      const permiso = await Location.requestForegroundPermissionsAsync();
      if (permiso.granted) {
        coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })).coords;
      }
      const r = await llamar<Resultado>('/api/v1/jornada', token, {
        method: 'POST',
        body: JSON.stringify({
          tipo: siguiente,
          latitud: coords?.latitude,
          longitud: coords?.longitude,
          precisionM: coords?.accuracy ?? undefined,
        }),
      });
      setMensaje(r.ok ? { ok: true, texto: r.tipo === 'ENTRADA' ? 'Entrada registrada' : 'Salida registrada' } : { ok: false, texto: r.error });
      if (r.ok) await cargar();
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo registrar.' });
    } finally {
      setEnviando(false);
    }
  }

  const hora = (iso: string) =>
    new Date(iso).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short', timeZone: contexto?.sucursal.zonaHoraria });

  return (
    <SafeAreaView style={estilos.pantalla} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}>
        <View>
          <Text style={[estilos.etiqueta, { color: colores.cobre }]}>{contexto?.sucursal.nombre}</Text>
          <Text style={estilos.titulo}>Checador</Text>
          <Text style={{ color: colores.tintaSuave }}>{contexto?.usuario.nombre}</Text>
        </View>
        <Boton grande titulo={siguiente === 'ENTRADA' ? 'Registrar entrada' : 'Registrar salida'} onPress={checar} cargando={enviando} />
        {mensaje && <Text style={[mensaje.ok ? estilos.exito : estilos.error, { textAlign: 'center' }]}>{mensaje.texto}</Text>}
        <View style={[estilos.tarjeta, { padding: 0 }]}>
          <Text style={[estilos.etiqueta, { padding: 12 }]}>Mis registros</Text>
          {checadas.map((c, i) => (
            <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colores.borde }}>
              <Text>
                {c.tipo === 'ENTRADA' ? 'Entrada' : 'Salida'} <Text style={{ color: colores.tintaSuave }}>· {GEOCERCA[c.geocerca]}</Text>
              </Text>
              <Text>{hora(c.registradoEn)}</Text>
            </View>
          ))}
          {checadas.length === 0 && <Text style={{ padding: 12, color: colores.tintaSuave }}>Aún no hay registros.</Text>}
        </View>
        <Text style={{ fontSize: 12, color: colores.tintaSuave }}>
          Registro electrónico de jornada (LFT art. 132 fr. XXXIV). Los registros no se pueden modificar.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
