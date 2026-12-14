import { aplicarPagos, calcularVenta, formatoMXN, propinaPorPorcentaje, type TasaIvaBp } from '@hog/core';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, estilos } from '@/components/ui';
import { llamar } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

interface Producto {
  id: string;
  nombre: string;
  categoria: string;
  precioCentavos: number;
  tasaIvaBp: TasaIvaBp;
  precioIncluyeIva: boolean;
}

type Resultado = { ok: true; folio: number; cambioCentavos: number } | { ok: false; error: string };

const PROPINAS = [0, 10, 15];

export default function Vender() {
  const { token, contexto } = useSesion();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cajaAbierta, setCajaAbierta] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [propina, setPropina] = useState(0);
  const [recibido, setRecibido] = useState('');
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [cobrando, setCobrando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await llamar<{ cajaAbierta: boolean; productos: Producto[] }>('/api/v1/catalogo', token);
      setProductos(datos.productos);
      setCajaAbierta(datos.cajaAbierta);
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo cargar el catálogo.' });
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const lineas = productos.filter((p) => (cantidades[p.id] ?? 0) > 0);
  const totales = useMemo(() => {
    if (lineas.length === 0) return null;
    const base = calcularVenta(
      lineas.map((p) => ({
        productoId: p.id,
        descripcion: p.nombre,
        cantidad: cantidades[p.id],
        precioUnitarioCentavos: p.precioCentavos,
        precioIncluyeIva: p.precioIncluyeIva,
        tasaIvaBp: p.tasaIvaBp,
      })),
    );
    return calcularVenta(base.partidas, propinaPorPorcentaje(base.totalCentavos, propina));
  }, [lineas, cantidades, propina]);

  const recibidoCentavos = Math.round(Number(recibido.replace(/[$,\s]/g, '')) * 100) || 0;
  const pago =
    totales && recibidoCentavos > 0
      ? aplicarPagos(totales.porCobrarCentavos, [{ metodo: 'EFECTIVO', montoCentavos: recibidoCentavos }])
      : null;

  const sumar = (id: string, delta: number) => {
    setMensaje(null);
    setCantidades((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + delta) }));
  };

  async function cobrar() {
    if (!totales) return;
    setCobrando(true);
    try {
      const r = await llamar<Resultado>('/api/v1/ventas', token, {
        method: 'POST',
        body: JSON.stringify({
          id: randomUUID(),
          partidas: lineas.map((p) => ({ productoId: p.id, cantidad: cantidades[p.id] })),
          propinaCentavos: totales.propinaCentavos,
          pagos: [{ metodo: 'EFECTIVO', montoCentavos: recibidoCentavos || totales.porCobrarCentavos }],
        }),
      });
      if (r.ok) {
        setMensaje({ ok: true, texto: `Venta #${r.folio}. Cambio: ${formatoMXN(r.cambioCentavos)}` });
        setCantidades({});
        setPropina(0);
        setRecibido('');
      } else {
        setMensaje({ ok: false, texto: r.error });
      }
    } catch (e) {
      setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo cobrar.' });
    } finally {
      setCobrando(false);
    }
  }

  return (
    <SafeAreaView style={estilos.pantalla} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} refreshControl={<RefreshControl refreshing={cargando} onRefresh={cargar} />}>
        <View>
          <Text style={[estilos.etiqueta, { color: colores.cobre }]}>{contexto?.empresa.nombre}</Text>
          <Text style={estilos.titulo}>Vender</Text>
        </View>
        {!cajaAbierta && (
          <View style={estilos.tarjeta}>
            <Text style={estilos.error}>La caja está cerrada. Ábrela desde la web para vender.</Text>
          </View>
        )}
        {productos.length === 0 && !cargando && <Text style={{ color: colores.tintaSuave }}>No hay productos todavía.</Text>}
        {productos.map((p) => (
          <View key={p.id} style={[estilos.tarjeta, { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }]}>
            <Pressable style={{ flex: 1 }} onPress={() => sumar(p.id, 1)} accessibilityLabel={`Agregar ${p.nombre}`}>
              <Text style={{ fontSize: 17, fontWeight: '500', color: colores.tinta }}>{p.nombre}</Text>
              <Text style={{ color: colores.cobre }}>{formatoMXN(p.precioCentavos)}</Text>
            </Pressable>
            {(cantidades[p.id] ?? 0) > 0 && (
              <>
                <Pressable onPress={() => sumar(p.id, -1)} style={botonCantidad} accessibilityLabel="Quitar uno">
                  <Text style={{ fontSize: 20, color: colores.hog }}>−</Text>
                </Pressable>
                <Text style={{ minWidth: 20, textAlign: 'center', fontSize: 17 }}>{cantidades[p.id]}</Text>
              </>
            )}
            <Pressable onPress={() => sumar(p.id, 1)} style={botonCantidad} accessibilityLabel="Agregar uno">
              <Text style={{ fontSize: 20, color: colores.hog }}>+</Text>
            </Pressable>
          </View>
        ))}

        {totales && (
          <View style={[estilos.tarjeta, { gap: 10 }]}>
            <Fila nombre="Subtotal" valor={formatoMXN(totales.subtotalCentavos)} />
            <Fila nombre="IVA" valor={formatoMXN(totales.ivaCentavos)} />
            <Fila nombre="Total" valor={formatoMXN(totales.totalCentavos)} />
            <Text style={estilos.etiqueta}>Propina</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {PROPINAS.map((p) => (
                <View key={p} style={{ flex: 1 }}>
                  <Boton titulo={`${p}%`} secundario={propina !== p} onPress={() => setPropina(p)} />
                </View>
              ))}
            </View>
            <Fila nombre="Por cobrar" valor={formatoMXN(totales.porCobrarCentavos)} fuerte />
            <Text style={estilos.etiqueta}>Efectivo recibido</Text>
            <TextInput
              style={estilos.campo}
              keyboardType="decimal-pad"
              placeholder={(totales.porCobrarCentavos / 100).toFixed(2)}
              value={recibido}
              onChangeText={setRecibido}
            />
            {pago && pago.faltanteCentavos > 0 && <Text style={estilos.error}>Faltan {formatoMXN(pago.faltanteCentavos)}</Text>}
            {pago && pago.cambioCentavos > 0 && <Text style={estilos.exito}>Cambio: {formatoMXN(pago.cambioCentavos)}</Text>}
            <Boton titulo="Cobrar en efectivo" onPress={cobrar} cargando={cobrando} deshabilitado={!cajaAbierta || (pago?.faltanteCentavos ?? 0) > 0} />
            <Boton titulo="Tarjeta (próximamente con BanxPay)" secundario deshabilitado onPress={() => {}} />
          </View>
        )}
        {mensaje && <Text style={mensaje.ok ? estilos.exito : estilos.error}>{mensaje.texto}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const botonCantidad = { borderWidth: 1, borderColor: colores.borde, borderRadius: 8, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' } as const;

function Fila({ nombre, valor, fuerte }: { nombre: string; valor: string; fuerte?: boolean }) {
  const estilo = fuerte ? { fontSize: 20, fontWeight: '700' as const, color: colores.hog } : { fontSize: 16, color: colores.tinta };
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={estilo}>{nombre}</Text>
      <Text style={estilo}>{valor}</Text>
    </View>
  );
}
