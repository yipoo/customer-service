'use client';
import * as React from 'react';
import { cn } from '../utils';

interface Toast {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
}

interface ToastCtx {
  toasts: Toast[];
  notify: (message: string, type?: Toast['type']) => void;
}

const Ctx = React.createContext<ToastCtx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const notify = React.useCallback((message: string, type: Toast['type'] = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  return (
    <Ctx.Provider value={{ toasts, notify }}>
      {children}
      <div className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto rounded-md px-4 py-2 shadow-md text-sm font-medium border',
              t.type === 'info' && 'bg-white text-slate-900 border-slate-200',
              t.type === 'success' && 'bg-emerald-50 text-emerald-800 border-emerald-200',
              t.type === 'warning' && 'bg-amber-50 text-amber-800 border-amber-200',
              t.type === 'error' && 'bg-red-50 text-red-800 border-red-200',
            )}
          >
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(Ctx);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
