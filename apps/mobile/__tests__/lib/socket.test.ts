import '../helpers/disable-expo-lazy-fetch';
import { io } from 'socket.io-client';
import { getSocket, disconnectSocket } from '@/lib/socket';
import { getAccessToken } from '@/lib/auth';
import { CONFIG } from '@/lib/config';

const mockSocket = {
  connected: false,
  disconnect: jest.fn(),
  removeAllListeners: jest.fn(),
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
};

jest.mock('socket.io-client', () => ({
  io: jest.fn(() => mockSocket),
}));

jest.mock('@/lib/auth', () => ({
  getAccessToken: jest.fn(() => Promise.resolve('initial-token')),
}));

const mockIo = jest.mocked(io);
const mockGetAccessToken = jest.mocked(getAccessToken);

const flushPromises = () => new Promise<void>((resolve) => setImmediate(resolve));

type AuthCallback = (data: { token: string | null }) => void;

interface CapturedSocketOptions {
  transports: string[];
  reconnection: boolean;
  reconnectionAttempts: number;
  auth: (cb: AuthCallback) => Promise<void>;
}

function capturedOptions(callIndex = 0): CapturedSocketOptions {
  return mockIo.mock.calls[callIndex][1] as unknown as CapturedSocketOptions;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAccessToken.mockResolvedValue('initial-token');
});

afterEach(async () => {
  // disconnectSocket always clears the singleton, so each test starts fresh.
  disconnectSocket();
  await flushPromises();
  jest.clearAllMocks();
});

describe('getSocket', () => {
  it('creates the socket against the /chat namespace with websocket transport', async () => {
    await getSocket();

    expect(mockIo).toHaveBeenCalledTimes(1);
    expect(mockIo).toHaveBeenCalledWith(
      `${CONFIG.API_URL}/chat`,
      expect.objectContaining({
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: Infinity,
      })
    );
  });

  it('shares a single connection between concurrent callers', async () => {
    const [first, second] = await Promise.all([getSocket(), getSocket()]);

    expect(first).toBe(second);
    expect(mockIo).toHaveBeenCalledTimes(1);
  });

  it('reuses the existing socket on later calls', async () => {
    const first = await getSocket();
    const second = await getSocket();

    expect(first).toBe(second);
    expect(mockIo).toHaveBeenCalledTimes(1);
  });

  it('supplies the current access token via the auth callback', async () => {
    await getSocket();
    mockGetAccessToken.mockResolvedValue('refreshed-token');
    const cb = jest.fn();

    await capturedOptions().auth(cb);

    expect(cb).toHaveBeenCalledWith({ token: 'refreshed-token' });
  });

  it('falls back to the creation-time token when the current token is null', async () => {
    await getSocket();
    mockGetAccessToken.mockResolvedValue(null);
    const cb = jest.fn();

    await capturedOptions().auth(cb);

    expect(cb).toHaveBeenCalledWith({ token: 'initial-token' });
  });

  it('resets the singleton when creation fails so the next call retries', async () => {
    mockGetAccessToken.mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(getSocket()).rejects.toThrow('storage unavailable');
    await expect(getSocket()).resolves.toBe(mockSocket);
    expect(mockIo).toHaveBeenCalledTimes(1);
  });
});

describe('disconnectSocket', () => {
  it('removes listeners and disconnects the active socket', async () => {
    await getSocket();

    disconnectSocket();
    await flushPromises();

    expect(mockSocket.removeAllListeners).toHaveBeenCalledTimes(1);
    expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  });

  it('clears the singleton so the next getSocket creates a new connection', async () => {
    await getSocket();

    disconnectSocket();
    await flushPromises();
    await getSocket();

    expect(mockIo).toHaveBeenCalledTimes(2);
  });

  it('is a no-op when no socket was ever created', async () => {
    disconnectSocket();
    await flushPromises();

    expect(mockSocket.removeAllListeners).not.toHaveBeenCalled();
    expect(mockSocket.disconnect).not.toHaveBeenCalled();
  });

  it('swallows a pending creation failure instead of leaking a rejection', async () => {
    let rejectToken!: (err: Error) => void;
    mockGetAccessToken.mockReturnValueOnce(
      new Promise<string | null>((_resolve, reject) => {
        rejectToken = reject;
      })
    );
    const pending = getSocket();
    pending.catch(() => undefined);

    disconnectSocket();
    rejectToken(new Error('never connected'));
    await flushPromises();

    expect(mockSocket.disconnect).not.toHaveBeenCalled();
  });
});
