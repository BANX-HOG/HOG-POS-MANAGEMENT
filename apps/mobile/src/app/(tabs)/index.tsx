import {
  armarCobro,
  billetesSugeridos,
  etiquetaDescuento,
  formatoMXN,
  prepararCuenta,
  type CobroEntrada,
  type FormaPropina,
  type ModoCobro,
  type TasaIvaBp,
  type TipoDescuento,
} from '@hog/core';
import { randomUUID } from 'expo-crypto';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, estilos } from '@/components/ui';
import { ErrorApi, llamar } from '@/lib/api';
import { encolar, useCola } from '@/lib/cola';
import { guardarJSON, leerJSON } from '@/lib/disco';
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

interface DescuentoApp {
  id: string;
  nombre: string;
  tipo: TipoDescuento;
  valor: number;
}

interface Catalogo {
  cajaAbierta: boolean;
  productos: Producto[];
  descuentos?: DescuentoApp[];
}

type Resultado = { ok: true; folio: number; cambioCentavos: number } | { ok: false; error: string };

const PROPINAS = [0, 10, 15];
const CATALOGO = 'catalogo';
const aCentavos = (texto: string) => Math.round(Number(texto.replace(/[$,\s]/g, '')) * 100) || 0;

export default function Vender() {
  const { token, contexto } = useSesion();
  const pendientes = useCola();
  const [catalogo, setCatalogo] = useState<Catalogo>({ cajaAbierta: true, productos: [], descuentos: [] });
  const [sinRed, setSinRed] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [descuentoId, setDescuentoId] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoCobro>('EFECTIVO');
  const [propina, setPropina] = useState(0);
  const [propinaForma, setPropinaForma] = useState<FormaPropina>('TARJETA');
  const [recibido, setRecibido] = useState('');
  const [enEfectivo, setEnEfectivo] = useState('');
  const [referencia, setReferencia] = useState('');
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [cobrando, setCobrando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await llamar<Catalogo>('/api/v1/catalogo', token);
      setCatalogo(datos);
      setSinRed(false);
      await guardarJSON(CATALOGO, datos);
    } catch (e) {
      // Sin red: se vende con el último catálogo guardado y la venta se sube después.
      const guardado = await leerJSON<Catalogo>(CATALOGO);
      if (guardado && !(e instanceof ErrorApi && e.estado === 401)) {
        setCatalogo(guardado);
        setSinRed(true);
      } else {
        setMensaje({ ok: false, texto: e instanceof Error ? e.message : 'No se pudo cargar el catálogo.' });
      }
    } finally {
      setCargando(false);
    }
  }, [token]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const { productos } = catalogo;
  const descuentos = catalogo.descuentos ?? [];
  const descuento = descuentos.find((d) => d.id === descuentoId) ?? null;
  const lineas = productos.filter((p) => (cantidades[p.id] ?? 0) > 0);

  const cuenta = useMemo(() => {
    if (lineas.length === 0) return null;
    return prepararCuenta(
      lineas.map((p) => ({
        productoId: p.id,
        descripcion: p.nombre,
        cantidad: cantidades[p.id],
        precioUnitarioCentavos: p.precioCentavos,
        precioIncluyeIva: p.precioIncluyeIva,
        tasaIvaBp: p.tasaIvaBp,
      })),
      descuento,
      propina,
    );
  }, [lineas, cantidades, descuento, propina]);

  const formaPropina: FormaPropina = modo === 'EFECTIVO' ? 'EFECTIVO' : propinaForma;
  const datosCobro: CobroEntrada | null = cuenta
    ? {
        modo,
        recibidoCentavos: aCentavos(recibido),
        propinaCentavos: cuenta.propinaCentavos,
        propinaForma: formaPropina,
        enEfectivoCentavos: aCentavos(enEfectivo),
        referencia,
      }
    : null;
  const cobro = cuenta && datosCobro ? armarCobro(cuenta.totales.totalCentavos, datosCobro) : null;
  const efectivoPorRecibir = cuenta
    ? (modo === 'DIVIDIDO' ? aCentavos(enEfectivo) : modo === 'EFECTIVO' ? cuenta.totales.totalCentavos : 0) +
      (formaPropina === 'EFECTIVO' ? cuenta.propinaCentavos : 0)
    : 0;
  const enTerminal = cuenta
    ? cuenta.totales.totalCentavos - (modo === 'DIVIDIDO' ? aCentavos(enEfectivo) : 0) + (formaPropina === 'TARJETA' ? cuenta.propinaCentavos : 0)
    : 0;

  const sumar = (id: string, delta: number) => {
    setMensaje(null);
    setCantidades((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + delta) }));
  };

  function limpiar() {
    setCantidades({});
    setDescuentoId(null);
    setModo('EFECTIVO');
    setPropina(0);
    setRecibido('');
    setEnEfectivo('');
    setReferencia('');
  }

  async function cobrar() {
    if (!cuenta || !datosCobro || !cobro?.ok) return;
    setCobrando(true);
    const venta = {
      id: randomUUID(),
      partidas: lineas.map((p) => ({ productoId: p.id, cantidad: cantidades[p.id] })),
      descuentoId,
      cobro: datosCobro,
    };
    const cambio = cobro.cambioCentavos > 0 ? ` Cambio: ${formatoMXN(cobro.cambioCentavos)}` : '';
    try {
      const r = await llamar<Resultado>('/api/v1/ventas', token, { method: 'POST', body: JSON.stringify(venta) });
      if (r.ok) {
        setMensaje({ ok: true, texto: `Venta #${r.folio}.${cambio}` });
        limpiar();
      } else {
        setMensaje({ ok: false, texto: r.error });
      }
    } catch (e) {
      if (e instanceof ErrorApi && e.estado === 401) {
        setMensaje({ ok: false, texto: 'Tu sesión venció. Vuelve a entrar.' });
      } else {
        // Sin señal: la venta ya se cobró, se guarda en el teléfono y se sube sola.
        const piezas = lineas.reduce((a, p) => a + cantidades[p.id], 0);
        await encolar({
          ...venta,
          creadaEn: new Date().toISOString(),
          totalDispositivoCentavos: cuenta.totales.totalCentavos,
          descripcion: `${piezas} ${piezas === 1 ? 'producto' : 'productos'} · ${formatoMXN(cuenta.totales.totalCentavos + cuenta.propinaCentavos)}`,
          intentos: 0,
          ultimoError: null,
        });
        setSinRed(true);
        setMensaje({ ok: true, texto: `Guardada sin señal; se subirá sola.${cambio}` });
        limpiar();
      }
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
        {(sinRed || pendientes.length > 0) && (
          <View style={[estilos.tarjeta, { padding: 12 }]}>
            <Text style={{ color: colores.tinta }}>
              {sinRed ? 'Sin señal: puedes seguir vendiendo. ' : ''}
              {pendientes.length > 0 ? `${pendientes.length} ${pendientes.length === 1 ? 'venta' : 'ventas'} por subir.` : ''}
            </Text>
          </View>
        )}
        {!catalogo.cajaAbierta && !sinRed && (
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

        {cuenta && (
          <View style={[estilos.tarjeta, { gap: 10 }]}>
            {descuentos.length > 0 && (
              <>
                <Text style={estilos.etiqueta}>Descuento</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {descuentos.map((d) => (
                    <Boton
                      key={d.id}
                      titulo={`${d.nombre} · ${etiquetaDescuento(d)}`}
                      secundario={descuentoId !== d.id}
                      onPress={() => setDescuentoId(descuentoId === d.id ? null : d.id)}
                    />
                  ))}
                </View>
              </>
            )}
            {cuenta.totales.descuentoCentavos > 0 && <Fila nombre="Descuento" valor={`−${formatoMXN(cuenta.totales.descuentoCentavos)}`} />}
            <Fila nombre="Subtotal" valor={formatoMXN(cuenta.totales.subtotalCentavos)} />
            <Fila nombre="IVA" valor={formatoMXN(cuenta.totales.ivaCentavos)} />
            <Fila nombre="Total" valor={formatoMXN(cuenta.totales.totalCentavos)} fuerte />

            {cuenta.cortesia ? (
              <Text style={{ color: colores.tinta }}>
                Cortesía: no se cobra. Se registra {formatoMXN(cuenta.costoCortesiaCentavos)} a precio de lista.
              </Text>
            ) : (
              <>
                <Text style={estilos.etiqueta}>Forma de pago</Text>
                <Opciones
                  opciones={[
                    ['EFECTIVO', 'Efectivo'],
                    ['TARJETA', 'Tarjeta'],
                    ['DIVIDIDO', 'Dividir'],
                  ]}
                  valor={modo}
                  cambiar={setModo}
                />
                <Text style={estilos.etiqueta}>Propina{cuenta.propinaCentavos > 0 ? ` · ${formatoMXN(cuenta.propinaCentavos)}` : ''}</Text>
                <Opciones opciones={PROPINAS.map((p) => [p, `${p}%`] as [number, string])} valor={propina} cambiar={setPropina} />
                {modo !== 'EFECTIVO' && cuenta.propinaCentavos > 0 && (
                  <>
                    <Text style={estilos.etiqueta}>La propina la deja en</Text>
                    <Opciones
                      opciones={[
                        ['TARJETA', 'Tarjeta'],
                        ['EFECTIVO', 'Efectivo'],
                      ]}
                      valor={propinaForma}
                      cambiar={setPropinaForma}
                    />
                  </>
                )}
                {modo === 'DIVIDIDO' && (
                  <>
                    <Text style={estilos.etiqueta}>¿Cuánto paga en efectivo?</Text>
                    <TextInput style={estilos.campo} keyboardType="decimal-pad" value={enEfectivo} onChangeText={setEnEfectivo} />
                  </>
                )}
                {modo !== 'EFECTIVO' && (
                  <>
                    <Fila nombre="Cobra en la terminal" valor={formatoMXN(enTerminal)} />
                    <Text style={estilos.etiqueta}>Referencia del voucher (opcional)</Text>
                    <TextInput style={estilos.campo} value={referencia} onChangeText={setReferencia} />
                  </>
                )}
                {efectivoPorRecibir > 0 && (
                  <>
                    <Text style={estilos.etiqueta}>Efectivo recibido · {formatoMXN(efectivoPorRecibir)}</Text>
                    <TextInput
                      style={estilos.campo}
                      keyboardType="decimal-pad"
                      placeholder={(efectivoPorRecibir / 100).toFixed(2)}
                      value={recibido}
                      onChangeText={setRecibido}
                    />
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {billetesSugeridos(efectivoPorRecibir).map((b) => (
                        <View key={b} style={{ flex: 1 }}>
                          <Boton titulo={formatoMXN(b)} secundario onPress={() => setRecibido((b / 100).toFixed(2))} />
                        </View>
                      ))}
                    </View>
                  </>
                )}
              </>
            )}
            {cobro && !cobro.ok && (recibido !== '' || enEfectivo !== '' || modo !== 'EFECTIVO') && <Text style={estilos.error}>{cobro.error}</Text>}
            {cobro?.ok && cobro.cambioCentavos > 0 && <Text style={[estilos.exito, { fontSize: 20, fontWeight: '700' }]}>Cambio: {formatoMXN(cobro.cambioCentavos)}</Text>}
            <Boton
              titulo={cuenta.cortesia ? 'Registrar cortesía' : `Cobrar ${formatoMXN(cuenta.totales.totalCentavos + cuenta.propinaCentavos)}`}
              onPress={cobrar}
              cargando={cobrando}
              deshabilitado={(!catalogo.cajaAbierta && !sinRed) || !cobro?.ok}
            />
          </View>
        )}
        {mensaje && <Text style={mensaje.ok ? estilos.exito : estilos.error}>{mensaje.texto}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

const botonCantidad = { borderWidth: 1, borderColor: colores.borde, borderRadius: 8, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' } as const;

function Opciones<T extends string | number>({ opciones, valor, cambiar }: { opciones: [T, string][]; valor: T; cambiar: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {opciones.map(([v, titulo]) => (
        <View key={String(v)} style={{ flex: 1 }}>
          <Boton titulo={titulo} secundario={valor !== v} onPress={() => cambiar(v)} />
        </View>
      ))}
    </View>
  );
}

function Fila({ nombre, valor, fuerte }: { nombre: string; valor: string; fuerte?: boolean }) {
  const estilo = fuerte ? { fontSize: 20, fontWeight: '700' as const, color: colores.hog } : { fontSize: 16, color: colores.tinta };
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={estilo}>{nombre}</Text>
      <Text style={estilo}>{valor}</Text>
    </View>
  );
}
