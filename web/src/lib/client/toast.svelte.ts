export type ToastType = 'success' | 'error' | 'info';
export type Toast = { id: number; type: ToastType; message: string };

const DURATIONS: Record<ToastType, number> = { success: 4000, info: 4000, error: 6000 };

let items = $state<Toast[]>([]);
let nextId = 0;

function dismiss(id: number) {
  items = items.filter((item) => item.id !== id);
}

function push(type: ToastType, message: string) {
  const id = ++nextId;
  items = [...items, { id, type, message }];
  setTimeout(() => dismiss(id), DURATIONS[type]);
}

export const toasts = {
  get all() {
    return items;
  }
};

export const toast = {
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
  info: (message: string) => push('info', message),
  dismiss
};
