import { io, type Socket } from 'socket.io-client';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

// The chat gateway lives on the `/chat` namespace (apps/api chat.gateway.ts)
// and authenticates via `auth.token` on the handshake. One socket per tab.
let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket) return socket;
  socket = io(`${API_URL}/chat`, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    // Never give up permanently — idle retries with capped backoff beat a
    // chat that silently dies.
    reconnectionAttempts: Infinity,
    // Callback form: every (re)connection attempt reads the CURRENT token,
    // so a refreshed session does not reconnect with a stale JWT.
    auth: (cb) => cb({ token: localStorage.getItem('access_token') ?? '' }),
  });
  return socket;
}

export function disconnectSocket(): void {
  socket?.removeAllListeners();
  socket?.disconnect();
  socket = null;
}
