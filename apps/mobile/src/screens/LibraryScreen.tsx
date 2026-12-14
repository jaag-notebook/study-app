import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import {
  addVideoErrorMessage,
  displayTitle,
  needsPolling,
  type Source,
  statusLabel,
} from '../lib/library';

const POLL_MS = 4000;

export default function LibraryScreen({ email }: { email: string | undefined }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('sources')
      .select('id, url, youtube_id, title, status, error, created_at')
      .order('created_at', { ascending: false });
    if (error) {
      setLoadError(error.message);
    } else {
      setLoadError(null);
      setSources(data as Source[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh every few seconds while a video is still processing.
  const polling = needsPolling(sources);
  useEffect(() => {
    if (!polling) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [polling, load]);

  async function addVideo() {
    setAdding(true);
    setAddError(null);
    const { error } = await supabase.functions.invoke('ingest-video', {
      body: { url: url.trim() },
    });
    if (error) {
      let status: number | undefined;
      let body: unknown;
      if (error instanceof FunctionsHttpError) {
        status = error.context.status;
        body = await error.context.json().catch(() => null);
      }
      setAddError(addVideoErrorMessage(status, body));
    } else {
      setUrl('');
      await load();
    }
    setAdding(false);
  }

  const canAdd = url.trim().length > 0 && !adding;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Library</Text>
        <View style={styles.headerRight}>
          <Text style={styles.email} numberOfLines={1}>
            {email}
          </Text>
          <Pressable onPress={() => supabase.auth.signOut()}>
            <Text style={styles.link}>Sign out</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.addRow}>
        <TextInput
          style={styles.input}
          placeholder="Paste a YouTube link"
          autoCapitalize="none"
          autoCorrect={false}
          value={url}
          onChangeText={setUrl}
          onSubmitEditing={() => canAdd && addVideo()}
        />
        <Pressable
          style={[styles.button, !canAdd && styles.buttonDisabled]}
          disabled={!canAdd}
          onPress={addVideo}
        >
          {adding ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Add</Text>}
        </Pressable>
      </View>
      {addError && <Text style={styles.error}>{addError}</Text>}
      {loadError && <Text style={styles.error}>Couldn't load your videos: {loadError}</Text>}

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={sources}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ gap: 8, paddingBottom: 32 }}
          ListEmptyComponent={
            <Text style={styles.empty}>No videos yet. Paste a YouTube link above to start.</Text>
          }
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.rowTitle}>{displayTitle(item)}</Text>
                <Pressable onPress={() => Linking.openURL(item.url)}>
                  <Text style={styles.link}>Open on YouTube</Text>
                </Pressable>
                {item.status === 'failed' && item.error && (
                  <Text style={styles.error} numberOfLines={3}>
                    {item.error}
                  </Text>
                )}
              </View>
              <Text style={[styles.badge, badgeStyles[item.status]]}>{statusLabel(item.status)}</Text>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center', padding: 16, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1 },
  title: { fontSize: 28, fontWeight: '700' },
  email: { color: '#555', flexShrink: 1 },
  addRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16 },
  button: { backgroundColor: '#2563eb', borderRadius: 8, paddingHorizontal: 20, justifyContent: 'center' },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 14,
    borderRadius: 10,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e5e5e5',
  },
  rowTitle: { fontSize: 16, fontWeight: '600' },
  link: { color: '#2563eb' },
  badge: { fontSize: 13, fontWeight: '600', paddingVertical: 4, paddingHorizontal: 10, borderRadius: 999, overflow: 'hidden' },
  error: { color: '#b91c1c' },
  empty: { color: '#666', textAlign: 'center', marginTop: 32 },
});

const badgeStyles = StyleSheet.create({
  queued: { backgroundColor: '#f3f4f6', color: '#374151' },
  processing: { backgroundColor: '#fef3c7', color: '#92400e' },
  done: { backgroundColor: '#dcfce7', color: '#166534' },
  failed: { backgroundColor: '#fee2e2', color: '#991b1b' },
});
