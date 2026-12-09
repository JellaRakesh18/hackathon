import React, { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { NotificationCategory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const CATEGORIES: Array<'All' | NotificationCategory> = [
  'All',
  'Emergency',
  'Supply Shortage',
  'Route Warning',
  'Relief Request',
  'Vehicle Delay',
  'Delivery Completed',
  'AI Swarm',
];

export const NotificationsPage: React.FC = () => {
  const { state, setState, pushToast } = useApp();
  const [catFilter, setCatFilter] = useState<'All' | NotificationCategory>('All');

  if (!state) return null;

  const filtered = state.notifications.filter((n) =>
    catFilter === 'All' ? true : n.category === catFilter
  );

  const handleMarkRead = async (id: string) => {
    const next = await api.markNotificationRead(id);
    setState(next);
  };

  const handleMarkAll = async () => {
    const next = await api.markAllNotificationsRead();
    setState(next);
    pushToast({ title: 'Alerts Cleared', message: 'All notifications marked as read.', tone: 'info' });
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-cyan-400" />
            Notification Centre & Alert History
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Automated alerts for emergencies, low stock, route warnings, vehicle delays, and completed deliveries
          </p>
        </div>

        <button
          onClick={handleMarkAll}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition"
        >
          <CheckCheck className="w-4 h-4" />
          Mark All Read
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCatFilter(c)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              catFilter === c
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((n) => (
          <div
            key={n.id}
            className={`glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              n.read ? 'opacity-70' : 'border-cyan-400/35'
            }`}
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge label={n.category} tone="info" />
                <StatusBadge label={n.severity} />
                {!n.read && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300">
                    NEW
                  </span>
                )}
                <span className="text-[11px] text-slate-500">
                  {new Date(n.timestamp).toLocaleString()}
                </span>
              </div>
              <h4 className="text-sm font-bold text-white">{n.title}</h4>
              <p className="text-xs text-slate-300">{n.message}</p>
            </div>

            {!n.read && (
              <button
                onClick={() => handleMarkRead(n.id)}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 shrink-0"
              >
                Mark Read
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
