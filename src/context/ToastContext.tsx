'use client';

import React, { createContext, useContext, useState, useCallback } from 'react';
import type { ToastMessage } from '@/types';
import { CheckCircle2, AlertTriangle, Info, XCircle, X, ArrowUpRight } from 'lucide-react';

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

  const toast = useCallback((options: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, ...options }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const variantStyles: Record<ToastMessage['variant'], string> = {
    success: 'bg-[#0D0E10] border-emerald-500/40 text-white',
    error: 'bg-[#0D0E10] border-rose-500/40 text-white',
    warning: 'bg-[#0D0E10] border-amber-500/40 text-white',
    info: 'bg-[#0D0E10] border-[#FF6B2B]/45 text-white',
  };

  const renderIcon = (item: ToastMessage) => {
    if (item.iconSrc) {
      return (
        <div className="w-8 h-8 rounded-xl bg-[#050506] border border-[#262930] p-1 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.iconSrc}
            alt="Quantaly"
            className="w-full h-full object-contain rounded-lg"
          />
        </div>
      );
    }

    switch (item.variant) {
      case 'success':
        return <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />;
      case 'error':
        return <XCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />;
      default:
        return <Info className="w-4 h-4 text-[#FF6B2B] flex-shrink-0 mt-0.5" />;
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
            className={`pointer-events-auto p-3.5 rounded-2xl border shadow-2xl flex items-start gap-3 text-xs backdrop-blur-md ${variantStyles[item.variant]}`}
          >
            {renderIcon(item)}
            <div className="flex-1 min-w-0">
              <p className="font-semibold leading-snug text-white">{item.title}</p>
              {item.description && (
                <p className="text-xs text-[#9A9DA6] mt-0.5 leading-snug">{item.description}</p>
              )}
              {item.onClick && (
                <button
                  type="button"
                  onClick={() => {
                    item.onClick?.();
                    dismissToast(item.id);
                  }}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF6B2B] hover:text-[#FF7E45] transition-colors"
                >
                  <span>{item.actionLabel || 'Apri ora'}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="text-[#9A9DA6] hover:text-white p-0.5 transition-colors"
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
