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

// Height of the tab header bar excluding the status-bar inset — React
// Navigation's default for a portrait phone (44 on iOS, 56 on Android). The
// KeyboardAvoidingView offset must cover header + inset exactly, or the input
// row sits behind the keyboard / above a gap. Read here instead of through
// useHeaderHeight(): the resolvable @react-navigation/elements copy is not a
// declared dependency and is a different major than the navigator in use.
const HEADER_BAR_HEIGHT = Platform.OS === 'android' ? 56 : 44;

const SEND_BUTTON_SIZE = 44;
// The banner's Retry link is bare 13pt text; the slop lifts it to the 44pt
// touch-target minimum without inflating the banner.
const RETRY_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

export default function ChatScreen() {
  const { t, i18n } = useTranslation();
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
                {new Date(item.createdAt).toLocaleTimeString(i18n.language, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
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
      keyboardVerticalOffset={insets.top + HEADER_BAR_HEIGHT}
    >
      {hasThread && (
        <View style={styles.statusBar}>
          <View style={[styles.dot, connected ? styles.dotOnline : styles.dotOffline]} />
          <Text style={styles.statusText} numberOfLines={1}>
            {connected ? partner?.partnerName ?? t('chat.online') : t('chat.connecting')}
          </Text>
        </View>
      )}

      {socketFailed && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorBannerText}>{t('chat.connectionFailed')}</Text>
          <TouchableOpacity
            style={styles.errorBannerRetryBtn}
            onPress={() => setSocketAttempt((n) => n + 1)}
            hitSlop={RETRY_HIT_SLOP}
            accessibilityRole="button"
          >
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
          placeholderTextColor={COLORS.textMuted}
          value={text}
          onChangeText={setText}
          multiline
          editable={hasThread}
          returnKeyType="send"
          // A multiline field swallows the return key as a newline by default,
          // so the "send" key drawn above would never fire onSubmitEditing.
          submitBehavior="submit"
          onSubmitEditing={handleSend}
        />
        <TouchableOpacity
          style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={sendDisabled}
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          accessibilityState={{ disabled: sendDisabled }}
        >
          <Ionicons name="arrow-up" size={20} color={sendDisabled ? COLORS.textMuted : COLORS.ink} />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.surfaceDeep },
  // Status strip and error banner share the list's 12pt gutter so the dot,
  // the banner text and the bubbles sit on one left edge.
  statusBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.surfaceDeep, paddingHorizontal: 12, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dotOnline: { backgroundColor: COLORS.success },
  dotOffline: { backgroundColor: COLORS.textMuted },
  statusText: { flex: 1, fontSize: 13, fontFamily: FONTS.serif, color: COLORS.creamDim },
  errorBanner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: COLORS.errorSoft, paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  // Text yields, the Retry link never shrinks: a long RU/TR message wraps
  // instead of pushing the link off-screen.
  errorBannerText: { flex: 1, marginRight: 12, fontSize: 13, fontFamily: FONTS.serif, color: COLORS.error },
  errorBannerRetryBtn: { flexShrink: 0 },
  errorBannerRetry: { fontSize: 13, fontFamily: FONTS.serifBold, color: COLORS.error },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  list: { padding: 12, gap: 8, flexGrow: 1 },
  emptyTitle: { color: COLORS.cream, fontSize: 17, fontFamily: FONTS.serifSemiBold },
  emptyText: { color: COLORS.creamDim, fontSize: 15, fontFamily: FONTS.serif, textAlign: 'center' },
  // Same geometry as the retry buttons on the orders screens.
  retryBtn: {
    marginTop: 8, paddingHorizontal: 28, paddingVertical: 12, minHeight: 44,
    alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.button, backgroundColor: COLORS.primary,
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifSemiBold },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.bubble, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: COLORS.primaryDark, borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: COLORS.surfaceElevated, borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream },
  bubbleTextMine: { color: COLORS.ink },
  bubbleTime: { fontSize: 11, fontFamily: FONTS.serif, color: COLORS.creamDim, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: COLORS.ink, opacity: 0.7 },
  inputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 12, backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  // Single-line height = 11 + ~20 line + 11 + 2 border = 44, matching the
  // send button so the pill and the button share one baseline before the
  // field grows; textAlignVertical keeps that first line centred on Android.
  input: {
    flex: 1, backgroundColor: COLORS.field, borderRadius: RADIUS.pill,
    paddingHorizontal: 16, paddingVertical: 11, fontSize: 15, fontFamily: FONTS.serif,
    color: COLORS.cream, minHeight: SEND_BUTTON_SIZE, maxHeight: 120,
    textAlignVertical: 'center', borderWidth: 1, borderColor: COLORS.border,
  },
  inputDisabled: { opacity: 0.5 },
  sendBtn: {
    width: SEND_BUTTON_SIZE, height: SEND_BUTTON_SIZE, borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
});
