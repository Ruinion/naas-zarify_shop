'use client';

import { create } from 'zustand';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: string;
  type: ToastType;
  message: string;
  title?: string;
}

interface ToastState {
  toasts: Toast[];
  show: (type: ToastType, message: string, title?: string) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  dismiss: (id: string) => void;
}

const AUTO_DISMISS_MS = 4000;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  show: (type, message, title) => {
    const id = crypto.randomUUID();
    set((state) => ({ toasts: [...state.toasts, { id, type, message, title }] }));
    setTimeout(() => get().dismiss(id), AUTO_DISMISS_MS);
  },

  success: (message, title) => get().show('success', message, title),
  error: (message, title) => get().show('error', message, title),
  info: (message, title) => get().show('info', message, title),
  warning: (message, title) => get().show('warning', message, title),

  dismiss: (id) => {
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
}));

/** Convenience helper for calling from non-React contexts (stores, API code). */
export const toast = {
  success: (message: string, title?: string) =>
    useToastStore.getState().success(message, title),
  error: (message: string, title?: string) =>
    useToastStore.getState().error(message, title),
  info: (message: string, title?: string) =>
    useToastStore.getState().info(message, title),
  warning: (message: string, title?: string) =>
    useToastStore.getState().warning(message, title),
};
