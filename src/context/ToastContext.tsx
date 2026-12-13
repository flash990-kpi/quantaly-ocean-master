'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import type { ToastMessage } from '@/types';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

interface ToastContextValue {
  toast: (options: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    (options: Omit<ToastMessage, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, ...options }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const variantStyles: Record<ToastMessage['variant'], string> = {
    success: 'bg-emerald-950/95 border-emerald-500/60 text-emerald-100',
    error: 'bg-red-950/95 border-red-500/60 text-red-100',
    warning: 'bg-amber-950/95 border-amber-500/60 text-amber-100',
    info: 'bg-slate-900/95 border-cyan-500/50 text-cyan-100',
  };

  const renderIcon = (variant: ToastMessage['variant']) => {
    switch (variant) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />;
    }
  };

  return (
    <ToastContext.Provider value={{ toast, dismissToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto p-3.5 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-start gap-2.5 text-xs animate-in fade-in slide-in-from-bottom-2 ${variantStyles[item.variant]}`}
          >
            {renderIcon(item.variant)}
            <div className="flex-1 min-w-0">
              <p className="font-bold leading-snug">{item.title}</p>
              {item.description && (
                <p className="text-[11px] opacity-85 mt-0.5 leading-snug">{item.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="opacity-70 hover:opacity-100 p-0.5"
              aria-label="Chiudi notifica"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast deve essere utilizzato dentro ToastProvider');
  }
  return ctx;
}
