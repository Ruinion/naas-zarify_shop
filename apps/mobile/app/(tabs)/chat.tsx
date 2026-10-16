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
import { formatTime } from '@/lib/formatters';
import { queryKeys } from '@/lib/queryKeys';
import { leading, mirrored, tracking } from '@/lib/rtl';
import type { ChatMessage } from '@/types';

// How long to wait for the gateway's send acknowledgement before treating the
// message as undelivered.
const SEND_TIMEOUT_MS = 5000;

// Own title row, like every other tab root: the tab hides the native header,
// so the 28pt heading sits this far below the status bar.
const TITLE_TOP_GAP = 10;

const SEND_BUTTON_SIZE = 44;
// Composer geometry. A single natural line of the 15pt field is ~20pt in
// Inter and the Persian leading (rtl.ts) in Vazirmatn; the vertical padding
// is derived from it so the empty pill always measures padding + line +
// padding + 2 hairlines = 44pt and shares the send button's baseline.
const INPUT_FONT_SIZE = 15;
const INPUT_BORDER_WIDTH = 1;
const INPUT_LINE_HEIGHT = leading(INPUT_FONT_SIZE, 20);
const INPUT_VERTICAL_PADDING = (SEND_BUTTON_SIZE - 2 * INPUT_BORDER_WIDTH - INPUT_LINE_HEIGHT) / 2;
// The banner's Retry link is bare 13pt text; the slop lifts it to the 44pt
// touch-target minimum without inflating the banner.
const RETRY_HIT_SLOP = { top: 14, bottom: 14, left: 14, right: 14 };

// Empty-state illustration, sized like the prototype's 180x150 SVG: a 130pt
// disc with the large bubble sitting top-left and the small one overlapping
// it to the bottom-right.
const EMPTY_ART_WIDTH = 180;
const EMPTY_ART_HEIGHT = 150;
const EMPTY_ART_DISC = 130;
const EMPTY_ART_BIG_ICON = 64;
const EMPTY_ART_SMALL_ICON = 44;

export default function ChatScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [connected, setConnected] = useState(false);
  const [socketFailed, setSocketFailed] = useState(false);
  const [socketAttempt, setSocketAttempt] = useState(0);

  const { data: me } = useQuery({ queryKey: queryKeys.me(), queryFn: authApi.me, retry: false });
  const meId = me?.id ?? null;

  const {
    data: threads,
    isLoading: threadsLoading,
    isError: threadsError,
    refetch: refetchThreads,
  } = useQuery({ queryKey: queryKeys.chatThreads(), queryFn: chatApi.threads });

  // The buyer has one conversation with the shop, listed even before the first
  // message (partnerId 'support'), so they can write first. Every manager of
  // the buyer's region sees it and any of them answers.
  const partner = threads?.[0] ?? null;
  const partnerId = partner?.partnerId ?? null;

  const { data: history, isLoading: historyLoading } = useQuery({
    queryKey: queryKeys.chatMessages(partnerId),
    queryFn: () => chatApi.messages(partnerId as string),
    enabled: partnerId !== null,
  });

  // Seed local state from history. GET /chat/messages/:partnerId already marks
  // the shop's messages read server-side (chat.service.ts history).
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
        // The thread list has not arrived yet: fetch it (and then the history).
        void refetchThreads();
        return;
      }
      // Only this buyer's conversation reaches their socket; stay defensive.
      if (msg.buyerId ? msg.buyerId !== meId : msg.senderId !== meId && msg.receiverId !== meId) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderId !== meId) {
        // We are looking at the conversation — mark it read and tell the shop.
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
      receiverId: null,
      buyerId: meId,
      fromStaff: false,
      text: trimmed,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    setText('');
    setMessages((prev) => [...prev, optimistic]);

    try {
      const socket = await getSocket();
      // The gateway returns the persisted message as the emit acknowledgement
      // (or `{ error }`) — this socket gets no separate 'new_message' event,
      // so reconcile the optimistic bubble here.
      socket
        .timeout(SEND_TIMEOUT_MS)
        .emit(
          'send_message',
          { partnerId, text: trimmed },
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
    if (!hasThread || messages.length === 0) {
      // Prototype empty state: two overlapping speech bubbles over a soft disc,
      // then a bold title and a muted one-line hint inviting the buyer to
      // write first; the composer below is ready.
      return (
        <View style={styles.emptyWrap}>
          <View
            style={styles.emptyArt}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
          >
            <View style={styles.emptyDisc} />
            {/* Yoga mirrors the absolute `left` offsets in RTL sessions but
                not the glyphs, so the bubbles (tails bottom-left) are flipped
                with the layout to keep the composition consistent. */}
            <Ionicons
              name="chatbubble-ellipses"
              size={EMPTY_ART_BIG_ICON}
              color={COLORS.primary}
              style={[styles.emptyBubbleBig, mirrored]}
            />
            <Ionicons
              name="chatbubble-outline"
              size={EMPTY_ART_SMALL_ICON}
              color={COLORS.primaryDark}
              style={[styles.emptyBubbleSmall, mirrored]}
            />
          </View>
          <Text style={styles.emptyHeading} accessibilityRole="header">
            {t('chat.emptyTitle')}
          </Text>
          <Text style={styles.emptyHint}>{t('chat.emptyHint')}</Text>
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
              {!isMine && item.senderName ? (
                <Text style={styles.bubbleSender} numberOfLines={1}>{item.senderName}</Text>
              ) : null}
              <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{item.text}</Text>
              <Text style={[styles.bubbleTime, isMine && styles.bubbleTimeMine]}>
                {/* Latin digits in every language, isolated beside Persian text. */}
                {formatTime(item.createdAt, i18n.language)}
              </Text>
            </View>
          );
        }}
      />
    );
  };

  // The KeyboardAvoidingView is the screen root and hosts the title itself, so
  // its top edge is the window's top edge: there is no native header any more,
  // and the status-bar inset lies inside its own frame. The offset stays 0 —
  // adding insets.top here would open a gap above the keyboard.
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}
    >
      <View style={[styles.titleRow, { paddingTop: insets.top + TITLE_TOP_GAP }]}>
        <Text style={styles.title} accessibilityRole="header">
          {t('chat.title')}
        </Text>
      </View>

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
  // Own header row, same style as the catalog tab so every tab title matches.
  titleRow: { paddingHorizontal: 16, paddingBottom: 4 },
  title: {
    fontSize: 28,
    lineHeight: leading(28, 34),
    letterSpacing: tracking(-0.5),
    fontFamily: FONTS.serifBold,
    color: COLORS.cream,
  },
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
  errorBannerText: { flex: 1, marginRight: 12, fontSize: 14, fontFamily: FONTS.serifMedium, color: COLORS.error },
  errorBannerRetryBtn: { flexShrink: 0 },
  errorBannerRetry: { fontSize: 14, fontFamily: FONTS.serifBold, color: COLORS.error },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 8 },
  list: { padding: 12, gap: 8, flexGrow: 1 },
  emptyText: { color: COLORS.creamDim, fontSize: 15, fontFamily: FONTS.serif, textAlign: 'center' },
  // Prototype: column, centred, gap 18, 40pt side gutters. Vertical centring
  // replaces its fixed 120pt top/bottom padding so the composition stays
  // centred whatever the keyboard or banner leaves free.
  emptyWrap: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    gap: 18, paddingHorizontal: 40,
  },
  emptyArt: { width: EMPTY_ART_WIDTH, height: EMPTY_ART_HEIGHT },
  // The prototype's soft cream disc becomes the warm raised surface; the two
  // bubbles are placed to match its SVG paths (big at ~22..110, small at
  // ~96..172 across a 180pt frame).
  emptyDisc: {
    position: 'absolute', top: 18, left: 28,
    width: EMPTY_ART_DISC, height: EMPTY_ART_DISC, borderRadius: EMPTY_ART_DISC / 2,
    backgroundColor: COLORS.surfaceElevated,
  },
  emptyBubbleBig: { position: 'absolute', top: 22, left: 30 },
  emptyBubbleSmall: { position: 'absolute', top: 66, left: 104 },
  emptyHeading: {
    color: COLORS.cream, fontSize: 22, fontFamily: FONTS.serifBold,
    textAlign: 'center', letterSpacing: tracking(-0.3),
  },
  emptyHint: {
    color: COLORS.creamDim, fontSize: 15, lineHeight: leading(15, 22), fontFamily: FONTS.serif,
    textAlign: 'center', maxWidth: 300,
  },
  // Same geometry as the retry buttons on the orders screens.
  retryBtn: {
    marginTop: 8, paddingHorizontal: 28, paddingVertical: 12, minHeight: 44,
    alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.button, backgroundColor: COLORS.primary,
  },
  retryBtnText: { color: COLORS.ink, fontSize: 15, fontFamily: FONTS.serifBold },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.bubble, gap: 4 },
  bubbleMine: { alignSelf: 'flex-end', backgroundColor: COLORS.primaryDark, borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', backgroundColor: COLORS.surfaceElevated, borderBottomLeftRadius: 4 },
  bubbleSender: { fontSize: 11, fontFamily: FONTS.serifBold, color: COLORS.primary },
  bubbleText: { fontSize: 15, fontFamily: FONTS.serif, color: COLORS.cream },
  bubbleTextMine: { color: COLORS.ink },
  bubbleTime: { fontSize: 11, fontFamily: FONTS.serif, color: COLORS.creamDim, alignSelf: 'flex-end' },
  bubbleTimeMine: { color: COLORS.ink, opacity: 0.7 },
  inputRow: {
    flexDirection: 'row', alignItems: 'flex-end', gap: 8,
    padding: 12, backgroundColor: COLORS.surface,
    borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  // Single-line height = padding + natural line + padding + 2 borders = 44
  // (see INPUT_VERTICAL_PADDING), matching the send button so the pill and
  // the button share one baseline before the field grows; textAlignVertical
  // keeps that first line centred on Android.
  input: {
    flex: 1, backgroundColor: COLORS.field, borderRadius: RADIUS.pill,
    paddingHorizontal: 16, paddingVertical: INPUT_VERTICAL_PADDING,
    fontSize: INPUT_FONT_SIZE, fontFamily: FONTS.serif,
    color: COLORS.cream, minHeight: SEND_BUTTON_SIZE, maxHeight: 120,
    textAlignVertical: 'center', borderWidth: INPUT_BORDER_WIDTH, borderColor: COLORS.border,
  },
  inputDisabled: { opacity: 0.5 },
  sendBtn: {
    width: SEND_BUTTON_SIZE, height: SEND_BUTTON_SIZE, borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: COLORS.surfaceElevated },
});
