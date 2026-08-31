import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { Socket } from 'socket.io-client';
import { useTranslation } from 'react-i18next';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, chatApi } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import { COLORS, FONTS, RADIUS } from '@/lib/config';
import type { ChatMessage } from '@/types';

// How long to wait for the gateway's send acknowledgement before treating the
// message as undelivered.
const SEND_TIMEOUT_MS = 5000;

export default function ChatScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [connected, setConnected] = useState(false);
  const [socketFailed, setSocketFailed] = useState(false);
  const [socketAttempt, setSocketAttempt] = useState(0);

  const { data: me } = useQuery({ queryKey: ['me'], queryFn: authApi.me, retry: false });
  const meId = me?.id ?? null;

  const {
    data: threads,
    isLoading: threadsLoading,
    isError: threadsError,
    refetch: refetchThreads,
  } = useQuery({ queryKey: ['chat', 'threads'], queryFn: chatApi.threads });

  // Buyers cannot start a thread — the first message always comes from a
  // manager, so the only conversation (if any) is threads[0].
  const partner = threads?.[0] ?? null;
  const partnerId = partner?.partnerId ?? null;

  const { data: history, isLoading: historyLoading } = useQuery({
    queryKey: ['chat', 'messages', partnerId],
    queryFn: () => chatApi.messages(partnerId as string),
    enabled: partnerId !== null,
  });

  // Seed local state from history. GET /chat/messages/:partnerId already marks
  // incoming messages read server-side (chat.service.ts getMessages).
  useEffect(() => {
    if (history) setMessages(history);
  }, [history]);

  // Refs so the long-lived socket handlers always see current values.
  const partnerIdRef = useRef<string | null>(null);
  useEffect(() => {
    partnerIdRef.current = partnerId;
  }, [partnerId]);

  // ─── Socket lifecycle ───
  useEffect(() => {
    if (!meId) return;
    let disposed = false;
    let boundSocket: Socket | null = null;

    const handleConnect = () => setConnected(true);
    const handleDisconnect = () => setConnected(false);
    const handleConnectError = () => setConnected(false);
    const handleNewMessage = (msg: ChatMessage) => {
      const currentPartner = partnerIdRef.current;
      if (!currentPartner) {
        // First-ever message: a thread now exists on the server.
        void refetchThreads();
        return;
      }
      if (msg.senderId !== currentPartner && msg.receiverId !== meId) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderId === currentPartner) {
        // We are looking at the conversation — mark it read and notify sender.
        boundSocket?.emit('mark_read', { partnerId: currentPartner });
      }
    };

    getSocket()
      .then((socket) => {
        if (disposed) return;
        boundSocket = socket;
        setSocketFailed(false);
        setConnected(socket.connected);
        socket.on('connect', handleConnect);
        socket.on('disconnect', handleDisconnect);
        socket.on('connect_error', handleConnectError);
        socket.on('new_message', handleNewMessage);
      })
      .catch(() => {
        if (!disposed) setSocketFailed(true);
      });

    return () => {
      disposed = true;
      if (boundSocket) {
        boundSocket.off('connect', handleConnect);
        boundSocket.off('disconnect', handleDisconnect);
        boundSocket.off('connect_error', handleConnectError);
        boundSocket.off('new_message', handleNewMessage);
      }
    };
  }, [meId, refetchThreads, socketAttempt]);

  // Notify the partner their messages were read once history is on screen
  // (the DB rows were already flipped by the REST fetch above).
  useEffect(() => {
    if (!partnerId || !history || history.length === 0) return;
    getSocket()
      .then((socket) => socket.emit('mark_read', { partnerId }))
      .catch(() => {
        // Socket unavailable — the REST fetch already marked them read.
      });
  }, [partnerId, history]);

  const rollbackSend = useCallback((tempId: string, originalText: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== tempId));
    setText(originalText);
    Alert.alert(t('common.errorTitle'), t('chat.sendFailed'));
  }, [t]);

  const handleSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed || !partnerId || !meId) return;

    const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const optimistic: ChatMessage = {
      id: tempId,
      senderId: meId,
      receiverId: partnerId,
      text: trimmed,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    setText('');
    setMessages((prev) => [...prev, optimistic]);

    try {
      const socket = await getSocket();
      // The gateway returns the persisted message as the emit acknowledgement
      // (chat.gateway.ts handleMessage `return message`) — the sender gets no
      // separate 'new_message' event, so reconcile the optimistic bubble here.
      socket
        .timeout(SEND_TIMEOUT_MS)
        .emit(
          'send_message',
          { receiverId: partnerId, text: trimmed },
          (err: Error | null, response?: ChatMessage) => {
            if (err || !response?.id) {
              rollbackSend(tempId, trimmed);
              return;
            }
            setMessages((prev) =>
              prev.some((m) => m.id === response.id)
                ? prev.filter((m) => m.id !== tempId)
                : prev.map((m) => (m.id === tempId ? response : m))
            );
          }
        );
    } catch {
      rollbackSend(tempId, trimmed);
    }
  }, [text, partnerId, meId, rollbackSend]);

  // Inverted FlatList wants newest-first data.
  const invertedMessages = useMemo(() => [...messages].reverse(), [messages]);

  const isInitialLoading =
    threadsLoading || (partnerId !== null && historyLoading && messages.length === 0);
  const hasThread = partnerId !== null;
  const canSend = hasThread && meId !== null && connected;
  const sendDisabled = !text.trim() || !canSend;

  const renderBody = () => {
    if (isInitialLoading) {
      return (
        <View style={styles.centered}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      );
    }
    if (threadsError) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyText}>{t('common.error')}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={() => refetchThreads()}>
            <Text style={styles.retryBtnText}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      );
    }
    if (!hasThread) {
      return (
        <View style={styles.centered}>
          <Text style={styles.emptyTitle}>{t('chat.noThreadTitle')}</Text>
          <Text style={styles.emptyText}>{t('chat.noThreadText')}</Text>
        </View>
      );
    }
    return (
      <FlatList
        data={invertedMessages}
        inverted
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.list}
        renderItem={({ item }) => {
          const isMine = item.senderId === meId;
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
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={insets.top + 44}
    >
      {hasThread && (
        <View style={styles.statusBar}>
          <View style={[styles.dot, connected ? styles.dotOnline : styles.dotOffline]} />
          <Text style={styles.statusText}>
            {connected ? partner?.partnerName ?? t('chat.online') : t('chat.connecting')}
          </Text>
        </View>
      )}

      {socketFailed && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{t('chat.connectionFailed')}</Text>
          <TouchableOpacity onPress={() => setSocketAttempt((n) => n + 1)}>
            <Text style={styles.errorBannerRetry}>{t('common.retry')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {renderBody()}

      {/* Tab bar below already absorbs the home-indicator inset. */}
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.input, !hasThread && styles.inputDisabled]}
          placeholder={t('chat.inputPlaceholder')}
          value={text}
          onChangeText={setText}
          multiline
          editable={hasThread}
          returnKeyType="send"
          onSubmitEditing={handleSend}
        />
        <TouchableOpacity
          style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={sendDisabled}
        >
          <Ionicons name="arrow-up" size={20} color={sendDisabled ? COLORS.white : COLORS.obsidian} />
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
  statusText: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.gray600 },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.errorSoft, paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.gray200,
  },
  errorBannerText: { fontSize: 13, fontFamily: FONTS.serif, color: COLORS.error },
  errorBannerRetry: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.error },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  list: { padding: 12, gap: 8, flexGrow: 1 },
  emptyTitle: { color: COLORS.gray800, fontSize: 17, fontFamily: FONTS.serifSemiBold },
  emptyText: { color: COLORS.gray600, fontSize: 15, fontFamily: FONTS.serif, textAlign: 'center' },
  retryBtn: {
    marginTop: 8, paddingHorizontal: 24, paddingVertical: 10,
    borderRadius: RADIUS.button, backgroundColor: COLORS.primary,
  },
  retryBtnText: { color: COLORS.obsidian, fontSize: 15, fontFamily: FONTS.serifSemiBold },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.bubble, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: COLORS.gray800, borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: COLORS.cream, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.gray800 },
  bubbleTextMine: { color: COLORS.white },
  bubbleTime: { fontSize: 11, fontFamily: FONTS.serif, color: COLORS.gray400, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: 'rgba(255,255,255,0.7)' },
  inputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 12, backgroundColor: COLORS.white,
    borderTopWidth: 1, borderTopColor: COLORS.gray200,
  },
  input: {
    flex: 1, backgroundColor: COLORS.gray100, borderRadius: RADIUS.pill,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, fontFamily: FONTS.serif,
    maxHeight: 120, borderWidth: 1, borderColor: COLORS.gray200,
  },
  inputDisabled: { opacity: 0.5 },
  sendBtn: { width: 42, height: 42, borderRadius: RADIUS.pill, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled: { backgroundColor: COLORS.gray400 },
});
