import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colores } from '@/lib/tema';

export function Boton({
  titulo,
  onPress,
  deshabilitado,
  cargando,
  secundario,
  grande,
}: {
  titulo: string;
  onPress: () => void;
  deshabilitado?: boolean;
  cargando?: boolean;
  secundario?: boolean;
  grande?: boolean;
}) {
  const inactivo = deshabilitado || cargando;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={inactivo}
      style={({ pressed }) => [
        estilos.boton,
        secundario && estilos.botonSecundario,
        grande && estilos.botonGrande,
        (pressed || inactivo) && { opacity: inactivo ? 0.5 : 0.85 },
      ]}>
      {cargando ? (
        <ActivityIndicator color={secundario ? colores.hog : colores.blanco} />
      ) : (
        <Text style={[estilos.textoBoton, secundario && { color: colores.hog }, grande && { fontSize: 22 }]}>{titulo}</Text>
      )}
    </Pressable>
  );
}

export function Campo({ etiqueta, ...props }: { etiqueta: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={estilos.etiqueta}>{etiqueta}</Text>
      <TextInput placeholderTextColor={colores.tintaSuave} style={estilos.campo} {...props} />
    </View>
  );
}

export const estilos = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.crema },
  tarjeta: { backgroundColor: colores.blanco, borderRadius: 14, borderWidth: 1, borderColor: colores.borde, padding: 16 },
  boton: { backgroundColor: colores.hog, borderRadius: 10, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  botonSecundario: { backgroundColor: colores.blanco, borderWidth: 1, borderColor: colores.hog },
  botonGrande: { paddingVertical: 28 },
  textoBoton: { color: colores.blanco, fontSize: 17, fontWeight: '600' },
  etiqueta: { fontSize: 12, fontWeight: '500', letterSpacing: 1, textTransform: 'uppercase', color: colores.tintaSuave },
  campo: {
    backgroundColor: colores.blanco,
    borderWidth: 1,
    borderColor: colores.borde,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 17,
    color: colores.tinta,
  },
  titulo: { fontSize: 24, fontWeight: '700', color: colores.hog },
  error: { color: colores.error, fontSize: 15 },
  exito: { color: colores.hog, fontSize: 15 },
});
