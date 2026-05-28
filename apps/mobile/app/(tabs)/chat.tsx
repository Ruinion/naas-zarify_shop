import { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { authApi } from '@/lib/api';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { COLORS } from '@/lib/config';
import type { ChatMessage } from '@/types';

export default function ChatScreen() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [connected, setConnected] = useState(false);
  const listRef = useRef<FlatList>(null);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: authApi.me, retry: false });

  useEffect(() => {
    let mounted = true;

    getSocket().then((socket) => {
      if (!mounted) return;
      setConnected(socket.connected);

      socket.on('connect', () => setConnected(true));
      socket.on('disconnect', () => setConnected(false));
      socket.on('chat:history', (history: ChatMessage[]) => {
        if (mounted) setMessages(history);
      });
      socket.on('chat:message', (msg: ChatMessage) => {
        if (mounted) setMessages((prev) => [...prev, msg]);
      });

      socket.emit('chat:join');
    });

    return () => {
      mounted = false;
      disconnectSocket();
    };
  }, []);

  useEffect(() => {
    if (messages.length > 0) listRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  const handleSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    const socket = await getSocket();
    socket.emit('chat:send', { text: trimmed });
  }, [text]);

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={90}
    >
      <View style={styles.statusBar}>
        <View style={[styles.dot, connected ? styles.dotOnline : styles.dotOffline]} />
        <Text style={styles.statusText}>{connected ? 'Support Online' : 'Connecting…'}</Text>
      </View>

      {messages.length === 0 && !connected ? (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.centered}>
              <Text style={styles.emptyText}>No messages yet. Say hello!</Text>
            </View>
          }
          renderItem={({ item }) => {
            const isMine = item.senderId === me?.id;
            return (
              <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleOther]}>
                <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{item.text}</Text>
                <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>
                  {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>
            );
          }}
        />
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          placeholder="Message…"
          value={text}
          onChangeText={setText}
          multiline
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <TouchableOpacity
          style={[styles.sendBtn, !text.trim() && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={!text.trim()}
        >
          <Text style={styles.sendBtnText}>↑</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.gray100 },
  statusBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.white, paddingHorizontal: 16, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.gray200,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: COLORS.success },
  dotOffline: { backgroundColor: COLORS.gray400 },
  statusText: { fontSize: 13, color: COLORS.gray600 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list: { padding: 12, gap: 8, flexGrow: 1 },
  emptyText: { color: COLORS.gray600, fontSize: 15 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: '#1A1A14', borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: COLORS.cream, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, color: COLORS.gray800 },
  bubbleTextMine: { color: COLORS.white },
  bubbleTime: { fontSize: 11, color: COLORS.gray400, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.7)' },
  inputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 12, backgroundColor: COLORS.white,
    borderTopWidth: 1, borderTopColor: COLORS.gray200,
  },
  input: {
    flex: 1, backgroundColor: COLORS.gray100, borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 15,
    maxHeight: 120, borderWidth: 1, borderColor: COLORS.gray200,
  },
  sendBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled: { backgroundColor: COLORS.gray400 },
  sendBtnText: { color: COLORS.white, fontSize: 20, fontWeight: 'bold' },
});
