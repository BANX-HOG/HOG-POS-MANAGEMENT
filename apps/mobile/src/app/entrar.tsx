import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Boton, Campo, estilos } from '@/components/ui';
import { useSesion } from '@/lib/sesion';
import { colores } from '@/lib/tema';

export default function Entrar() {
  const { entrar } = useSesion();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    setEnviando(true);
    setError(null);
    try {
      await entrar(email.trim(), password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <SafeAreaView style={estilos.pantalla}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', padding: 24 }}>
        <View style={[estilos.tarjeta, { gap: 16, padding: 24 }]}>
          <View>
            <Text style={[estilos.etiqueta, { color: colores.cobre }]}>HOG POS</Text>
            <Text style={estilos.titulo}>Bienvenido</Text>
          </View>
          <Campo etiqueta="Correo" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Campo etiqueta="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          {error && <Text style={estilos.error}>{error}</Text>}
          <Boton titulo="Entrar" onPress={enviar} cargando={enviando} deshabilitado={!email || !password} />
          <Text style={{ color: colores.tintaSuave, fontSize: 13 }}>
            ¿No tienes cuenta? Créala desde la web de HOG POS y da de alta tu negocio.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
