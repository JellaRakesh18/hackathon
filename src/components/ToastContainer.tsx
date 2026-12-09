import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((toast) => {
        const style =
          toast.tone === 'success'
            ? 'border-emerald-500/40 bg-slate-900/95 text-emerald-100'
            : toast.tone === 'warning'
            ? 'border-orange-500/45 bg-slate-900/95 text-orange-100'
            : toast.tone === 'error'
            ? 'border-red-500/50 bg-slate-900/95 text-red-100'
            : 'border-cyan-500/40 bg-slate-900/95 text-cyan-100';

        const Icon =
          toast.tone === 'success'
            ? CheckCircle2
            : toast.tone === 'warning'
            ? AlertTriangle
            : toast.tone === 'error'
            ? XCircle
            : Info;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto glass-panel rounded-xl p-3.5 border shadow-2xl flex items-start gap-3 transition-all ${style}`}
          >
            <Icon className="w-5 h-5 shrink-0 mt-0.5 text-current" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold tracking-wide uppercase">{toast.title}</p>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{toast.message}</p>
            </div>
            <button
              onClick={() => dismissToast(toast.id)}
              className="text-slate-400 hover:text-white p-0.5 rounded"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
