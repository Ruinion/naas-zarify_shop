import { io, Socket } from 'socket.io-client';
import { CONFIG } from './config';
import { getAccessToken } from './auth';

// The chat gateway lives on the `/chat` namespace (apps/api chat.gateway.ts)
// and authenticates via `auth.token` on the handshake.
//
// Singleton with an in-flight guard: concurrent getSocket() calls during the
// async token read must not each create their own connection.

let socketPromise: Promise<Socket> | null = null;

async function createSocket(): Promise<Socket> {
  const token = await getAccessToken();

  const socket = io(`${CONFIG.API_URL}/chat`, {
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 10000,
    // Never give up permanently — chat silently dying after 5 attempts is
    // worse than idle retries with capped backoff.
    reconnectionAttempts: Infinity,
    // Callback form: every (re)connection attempt reads the CURRENT token,
    // so a refreshed session does not reconnect with a stale JWT.
    auth: async (cb) => {
      const current = await getAccessToken();
      cb({ token: current ?? token });
    },
  });

  return socket;
}

export async function getSocket(): Promise<Socket> {
  if (!socketPromise) {
    socketPromise = createSocket().catch((err) => {
      socketPromise = null; // allow retry after a failed create
      throw err;
    });
  }
  return socketPromise;
}

export function disconnectSocket(): void {
  const pending = socketPromise;
  socketPromise = null;
  pending?.then((s) => {
    s.removeAllListeners();
    s.disconnect();
  }).catch(() => {
    // socket never materialized — nothing to clean up
  });
}
