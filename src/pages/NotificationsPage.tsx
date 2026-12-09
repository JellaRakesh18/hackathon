import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Info, Shield, SlidersHorizontal } from 'lucide-react';
import { NotificationCategory } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const CATEGORIES: Array<'All' | NotificationCategory> = [
  'All',
  'Emergency',
  'SOS Report',
  'Weather Alert',
  'Supply Shortage',
  'Route Warning',
  'Relief Request',
  'Vehicle Delay',
  'Delivery Completed',
  'AI Swarm',
];

export const NotificationsPage: React.FC = () => {
  const { state, setState, pushToast, role } = useApp();
  const [catFilter, setCatFilter] = useState<'All' | NotificationCategory>('All');
  const [showPrefs, setShowPrefs] = useState(false);
  const [smsConfigured, setSmsConfigured] = useState(false);

  useEffect(() => {
    api
      .getPhoneAuthStatus()
      .then((s) => setSmsConfigured(Boolean(s.phoneEnabled)))
      .catch(() => {});
  }, []);
  const [prefs, setPrefs] = useState({
    criticalSound: true,
    weatherAlerts: true,
    sosIntake: true,
    supplyThreshold: true,
  });

  if (!state) return null;

  const filtered = state.notifications.filter((n) =>
    catFilter === 'All' ? true : n.category === catFilter
  );

  const handleMarkRead = async (id: string) => {
    const next = await api.markNotificationRead(id);
    setState(next);
  };

  const handleAck = async (id: string) => {
    const next = await api.ackNotification(id, role);
    setState(next);
    pushToast({
      title: 'Alert Acknowledged',
      message: `Acknowledged by ${role}.`,
      tone: 'success',
    });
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
            Real-Time Alert Center & Audit History
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Centralized alerts for emergencies, SOS reports, weather warnings, low stock, and fleet delays
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowPrefs((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            Preferences
          </button>
          <button
            onClick={handleMarkAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition"
          >
            <CheckCheck className="w-4 h-4" />
            Mark All Read
          </button>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-slate-900/80 border border-cyan-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-2 text-slate-200">
          <Info className="w-4 h-4 text-cyan-400 shrink-0" />
          <b>Notification Channels:</b> In-App Real-Time Feed is <b>Active</b>.{' '}
          {smsConfigured
            ? 'SMS Alert Provider Connected.'
            : 'External SMS / Email / Push dispatch is NOT configured — using In-App Alert Fallback only.'}
        </span>
        <StatusBadge label={smsConfigured ? 'In-App + SMS Active' : 'In-App Fallback Only'} tone={smsConfigured ? 'success' : 'medium'} />
      </div>

      {showPrefs && (
        <div className="glass-panel rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {(
            [
              ['criticalSound', 'Critical Priority Highlighting'],
              ['weatherAlerts', 'Weather & Flood Alerts'],
              ['sosIntake', 'Public SOS Notifications'],
              ['supplyThreshold', 'Low-Stock Threshold Alerts'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={prefs[k]}
                onChange={(e) => setPrefs((p) => ({ ...p, [k]: e.target.checked }))}
                className="rounded border-slate-600 bg-slate-950 text-cyan-500"
              />
              <span className="text-slate-200">{label}</span>
            </label>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCatFilter(c)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition ${catFilter === c
                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-white'
              }`}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 space-y-3">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={`glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${n.read ? 'opacity-75' : 'border-cyan-400/35'
                }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={n.category} tone="info" />
                  <StatusBadge label={n.severity} />
                  {n.acknowledged && (
                    <StatusBadge label={`Ack: ${n.acknowledgedBy || 'Operator'}`} tone="success" />
                  )}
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

              <div className="flex items-center gap-2 shrink-0">
                {!n.acknowledged && (
                  <button
                    onClick={() => handleAck(n.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30"
                  >
                    Acknowledge
                  </button>
                )}
                {!n.read && (
                  <button
                    onClick={() => handleMarkRead(n.id)}
                    className="px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="xl:col-span-4 glass-panel rounded-2xl p-5 space-y-3 h-fit">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-bold text-white">Security & Operator Audit Log</h3>
          </div>
          <div className="space-y-2 text-xs max-h-[420px] overflow-y-auto pr-1">
            {(state.auditLogs || []).map((log) => (
              <div key={log.id} className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-300">{log.actorRole}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="font-mono-code text-[11px] text-cyan-300 mt-0.5">
                  {log.action} • {log.target}
                </div>
                <p className="text-slate-400 mt-0.5">{log.details}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
