import axios, { isAxiosError } from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

// ─── Request interceptor: attach access token ───
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  // Catalog text always comes back in Russian, whatever the admin UI language
  // or the manager's browser is set to. Russian is the source, so it is the one
  // stable identifier for a row: a product list that renamed itself when the
  // manager switched to English — or worse, fell back to Russian only for the
  // untranslated half — would be unusable for finding and comparing rows.
  // Sent as a header rather than `?lang=` so it applies uniformly: the query
  // override has to be declared per DTO to survive `forbidNonWhitelisted`,
  // whereas the header reaches every endpoint without one.
  config.headers['Accept-Language'] = 'ru';
  return config;
});

// ─── Response interceptor: auto-refresh on 401 ───
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refreshToken');
        if (!refreshToken) throw new Error('No refresh token');

        const { data } = await axios.post(`${API_URL}/auth/refresh`, { refreshToken });

        localStorage.setItem('accessToken', data.accessToken);
        localStorage.setItem('refreshToken', data.refreshToken);
        // Keep middleware cookie in sync with the refreshed access token
        document.cookie = `accessToken=${data.accessToken}; path=/; max-age=900; SameSite=Strict`;

        originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(originalRequest);
      } catch {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    }

    return Promise.reject(error);
  },
);

// ─── Typed API helpers ───

export async function apiGet<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  const { data } = await api.get<T>(url, { params });
  return data;
}

export async function apiPost<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await api.post<T>(url, body);
  return data;
}

export async function apiPatch<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await api.patch<T>(url, body);
  return data;
}

export async function apiPut<T>(url: string, body?: unknown): Promise<T> {
  const { data } = await api.put<T>(url, body);
  return data;
}

export async function apiDelete<T>(url: string): Promise<T> {
  const { data } = await api.delete<T>(url);
  return data;
}

export async function apiUpload<T>(url: string, formData: FormData): Promise<T> {
  const { data } = await api.post<T>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function apiPatchUpload<T>(url: string, formData: FormData): Promise<T> {
  const { data } = await api.patch<T>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

export async function apiPutUpload<T>(url: string, formData: FormData): Promise<T> {
  const { data } = await api.put<T>(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
}

// ─── Error text for toasts ───

/** What Nest said: `message` is a string or, for validation, a list. */
function apiErrorDetail(error: unknown): string | undefined {
  if (!isAxiosError(error)) return undefined;
  const message = (error.response?.data as { message?: unknown } | undefined)?.message;
  if (Array.isArray(message) && message.length > 0) return message.join('; ');
  if (typeof message === 'string' && message.trim() !== '') return message;
  return undefined;
}

/**
 * The API's own words for a failed request, else the fallback. Axios's
 * "Request failed with status code 400" tells a manager nothing.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  return apiErrorDetail(error) ?? fallback;
}

/**
 * "<what failed>: <why>", e.g. "Ошибка сохранения: name should not be empty".
 * The label leads because API messages are English; without one, the HTTP
 * status (a proxy's 413 has no JSON body) or the network failure ("Network
 * Error", a timeout) still says more than the label alone.
 */
export function labelledApiError(error: unknown, label: string): string {
  const reason = apiErrorDetail(error) ?? failureReason(error);
  return reason ? `${label}: ${reason}` : label;
}

function failureReason(error: unknown): string | undefined {
  if (isAxiosError(error)) {
    return error.response ? `HTTP ${error.response.status}` : error.message || undefined;
  }
  // A bug after the request (or a failed `fetch`) is still worth naming; form
  // validation rejects with a plain object and gets no suffix.
  return error instanceof Error && error.message ? error.message : undefined;
}
