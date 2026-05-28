import { io, Socket } from 'socket.io-client';
import { CONFIG } from './config';
import { getAccessToken } from './auth';

let _socket: Socket | null = null;

export async function getSocket(): Promise<Socket> {
  if (_socket?.connected) return _socket;

  const token = await getAccessToken();

  _socket = io(CONFIG.API_URL, {
    auth: { token },
    transports: ['websocket'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: 5,
  });

  return _socket;
}

export function disconnectSocket(): void {
  _socket?.disconnect();
  _socket = null;
}
