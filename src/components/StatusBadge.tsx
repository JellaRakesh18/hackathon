import React from 'react';

interface StatusBadgeProps {
  label: string;
  tone?: 'critical' | 'high' | 'medium' | 'low' | 'success' | 'info' | 'neutral';
  pulse?: boolean;
}

const TONE_MAP: Record<NonNullable<StatusBadgeProps['tone']>, string> = {
  critical: 'bg-red-500/15 text-red-300 border-red-500/40',
  high: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
  medium: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  low: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  success: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  info: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  neutral: 'bg-slate-700/40 text-slate-300 border-slate-600/50',
};

export function inferTone(value: string): NonNullable<StatusBadgeProps['tone']> {
  const v = value.toLowerCase();
  if (v.includes('critical') || v.includes('blocked') || v.includes('rejected') || v.includes('unavailable')) {
    return 'critical';
  }
  if (v.includes('high') || v.includes('warning') || v.includes('delayed') || v.includes('low stock') || v.includes('limited')) {
    return 'high';
  }
  if (v.includes('medium') || v.includes('pending') || v.includes('analyzing') || v.includes('assigned')) {
    return 'medium';
  }
  if (
    v.includes('optimal') ||
    v.includes('delivered') ||
    v.includes('completed') ||
    v.includes('available') ||
    v.includes('fulfilled') ||
    v.includes('resolved') ||
    v.includes('clear') ||
    v.includes('approved')
  ) {
    return 'success';
  }
  if (v.includes('active') || v.includes('responding') || v.includes('delivering') || v.includes('transit') || v.includes('dispatched')) {
    return 'info';
  }
  return 'neutral';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ label, tone, pulse }) => {
  const resolved = tone || inferTone(label);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border tracking-wide whitespace-nowrap ${TONE_MAP[resolved]}`}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-75" />
          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-current" />
        </span>
      )}
      {label}
    </span>
  );
};
