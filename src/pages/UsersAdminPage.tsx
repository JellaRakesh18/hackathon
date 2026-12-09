import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Shield, Users } from 'lucide-react';
import { AuthUserProfile, UserRole } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const ROLES: UserRole[] = [
  'Administrator',
  'Emergency Operator',
  'Logistics Manager',
  'Viewer',
];

export const UsersAdminPage: React.FC = () => {
  const { sessionUser, role, pushToast } = useApp();
  const [users, setUsers] = useState<AuthUserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const res = await api.getUsers();
      setUsers(res.users);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (role === 'Administrator') {
      loadUsers();
    } else {
      setLoading(false);
    }
  }, [role, loadUsers]);

  const handleRoleUpdate = async (userId: string, nextRole: UserRole) => {
    try {
      const res = await api.updateUserRole(userId, nextRole);
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: res.user.role } : u)));
      pushToast({
        title: 'Role Updated',
        message: `${res.user.phone || res.user.email || res.user.fullName} assigned role ${res.user.role}.`,
        tone: 'success',
      });
    } catch (e) {
      pushToast({ title: 'Update Failed', message: String(e), tone: 'error' });
    }
  };

  if (role !== 'Administrator') {
    return (
      <div className="glass-panel rounded-2xl p-6 border-red-500/35 text-center space-y-2">
        <Shield className="w-8 h-8 text-red-400 mx-auto" />
        <h2 className="text-lg font-bold text-white">Administrator Access Required</h2>
        <p className="text-xs text-slate-300">
          Your current verified role (<b>{role}</b>) does not have permission to manage users and roles.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-cyan-400" />
            User &amp; Role-Based Access Management
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Backed by Supabase Auth &amp; Postgres RLS (`public.user_profiles`)
          </p>
        </div>
        <button
          onClick={loadUsers}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Users
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 text-xs">
        <div className="glass-panel rounded-2xl p-4">
          <div className="font-bold text-cyan-300">Administrator</div>
          <p className="text-slate-400 mt-1">Full access, user/role management, emergencies, missions, fleet, supplies, reset.</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="font-bold text-orange-300">Emergency Operator</div>
          <p className="text-slate-400 mt-1">Create/update emergencies, verify SOS reports, request resources, plan missions.</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="font-bold text-emerald-300">Logistics Manager</div>
          <p className="text-slate-400 mt-1">Manage warehouses, supplies, fleet vehicles, smart route dispatches, relief fulfillment.</p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="font-bold text-slate-300">Viewer</div>
          <p className="text-slate-400 mt-1">Read-only dashboard, maps, weather, and analytics access with masked PII.</p>
        </div>
      </div>

      {err && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200">
          {err}
        </div>
      )}

      <div className="glass-panel rounded-2xl p-5">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-3">Operator</th>
                <th className="py-2.5 px-2">Mobile / Account</th>
                <th className="py-2.5 px-2">Current Role</th>
                <th className="py-2.5 pl-2 text-right">Assign Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => {
                const isSelf = u.id === sessionUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-900/40">
                    <td className="py-3 pr-3 font-semibold text-white">
                      {u.fullName || 'Operator'} {isSelf && <span className="text-cyan-400">(You)</span>}
                    </td>
                    <td className="py-3 px-2 text-slate-300 font-mono-code">{u.phone || u.email || u.id.slice(0, 8)}</td>
                    <td className="py-3 px-2">
                      <StatusBadge label={u.role} />
                    </td>
                    <td className="py-3 pl-2 text-right">
                      <select
                        value={u.role}
                        disabled={isSelf}
                        onChange={(e) => handleRoleUpdate(u.id, e.target.value as UserRole)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1 text-xs text-slate-200 disabled:opacity-50"
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
