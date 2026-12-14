import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib/supabase';

type Mode = 'signIn' | 'signUp';

export default function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    setInfo(null);
    const credentials = { email: email.trim(), password };

    if (mode === 'signIn') {
      const { error } = await supabase.auth.signInWithPassword(credentials);
      if (error) setError(error.message);
      // On success, App.tsx sees the new session and shows the Library.
    } else {
      const { data, error } = await supabase.auth.signUp(credentials);
      if (error) {
        setError(error.message);
      } else if (!data.session) {
        setInfo('Check your email and click the confirmation link, then sign in here.');
        setMode('signIn');
      }
    }
    setBusy(false);
  }

  const canSubmit = email.trim().length > 0 && password.length >= 6 && !busy;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>study-app</Text>
        <Text style={styles.subtitle}>{mode === 'signIn' ? 'Sign in' : 'Create an account'}</Text>

        <TextInput
          style={styles.input}
          placeholder="Email"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />
        <TextInput
          style={styles.input}
          placeholder="Password (min 6 characters)"
          secureTextEntry
          autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={() => canSubmit && submit()}
        />

        {error && <Text style={styles.error}>{error}</Text>}
        {info && <Text style={styles.info}>{info}</Text>}

        <Pressable
          style={[styles.button, !canSubmit && styles.buttonDisabled]}
          disabled={!canSubmit}
          onPress={submit}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>{mode === 'signIn' ? 'Sign in' : 'Create account'}</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => {
            setMode(mode === 'signIn' ? 'signUp' : 'signIn');
            setError(null);
          }}
        >
          <Text style={styles.switch}>
            {mode === 'signIn' ? 'No account yet? Create one' : 'Already have an account? Sign in'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: '#f5f5f7' },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#fff', borderRadius: 12, padding: 24, gap: 12 },
  title: { fontSize: 24, fontWeight: '700' },
  subtitle: { fontSize: 16, color: '#555', marginBottom: 4 },
  input: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16 },
  button: { backgroundColor: '#2563eb', borderRadius: 8, padding: 14, alignItems: 'center' },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  switch: { color: '#2563eb', textAlign: 'center', marginTop: 4 },
  error: { color: '#b91c1c' },
  info: { color: '#166534' },
});
