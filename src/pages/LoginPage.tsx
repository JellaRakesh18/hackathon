import React, { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Lock,
  Mail,
  RadioTower,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { EmergencyType } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

export const LoginPage: React.FC = () => {
  const { signIn, signUp, pushToast } = useApp();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  // Public Citizen SOS Modal Toggle
  const [showPublicSos, setShowPublicSos] = useState(false);
  const [sosCategory, setSosCategory] = useState<EmergencyType>('Flood');
  const [sosLocation, setSosLocation] = useState('Vijayawada');
  const [sosPeople, setSosPeople] = useState(5);
  const [sosDesc, setSosDesc] = useState('');
  const [sosContact, setSosContact] = useState('');
  const [sosSentId, setSosSentId] = useState<string | null>(null);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setInfoNotice(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signIn(email, password);
      } else {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        const res = await signUp(email, password, fullName);
        if (res.needsEmailConfirmation) {
          setInfoNotice(
            'Account created! Please check your email inbox to confirm your account before signing in (or disable "Confirm email" in Supabase Auth settings).'
          );
          setMode('login');
        }
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePublicSosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.submitSos({
        category: sosCategory,
        location: sosLocation,
        description: sosDesc,
        peopleAffected: sosPeople,
        contact: sosContact,
      });
      const sosObj = res.sos as { id?: string } | null;
      setSosSentId(sosObj?.id || 'SOS-SUBMITTED');
      setSosDesc('');
      setSosContact('');
      pushToast({
        title: 'Public SOS Submitted',
        message: 'Queued for operator verification.',
        tone: 'info',
      });
    } catch (err) {
      pushToast({ title: 'SOS Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="min-h-screen bg-[#060b16] text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Brand & Security Info Panel */}
        <div className="lg:col-span-6 glass-panel rounded-3xl p-6 sm:p-8 flex flex-col justify-between border-cyan-500/25">
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
                <Compass className="w-7 h-7 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white tracking-tight">RescueNet AI</h1>
                <p className="text-xs text-cyan-300 font-medium">
                  Emergency Operations Centre • PS-02
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-white leading-snug">
                Authenticated Command &amp; Disaster Logistics Swarm
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sign in with your Supabase Auth credentials to access satellite GIS operations, AI Mission Planner, fleet telemetry, and supply coordination.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <b className="text-white">Server-Enforced Role-Based Access</b>
                  <p className="text-slate-400 mt-0.5">
                    Every API request is verified via Supabase JWT and Postgres Row-Level Security (`Administrator`, `Emergency Operator`, `Logistics Manager`, `Viewer`).
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start gap-2.5">
                <UserPlus className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <b className="text-white">First-User Admin Bootstrap</b>
                  <p className="text-slate-400 mt-0.5">
                    The first registered operator automatically receives <b>Administrator</b> access; subsequent accounts default to <b>Viewer</b> until promoted.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-5 mt-5 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setShowPublicSos((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-500/35 transition"
            >
              <RadioTower className="w-4 h-4 text-red-400" />
              {showPublicSos ? 'Hide Public Citizen SOS Form' : 'Submit Public Citizen SOS (No Login Required)'}
            </button>
          </div>
        </div>

        {/* Auth Form or Public SOS Panel */}
        <div className="lg:col-span-6 glass-panel rounded-3xl p-6 sm:p-8 border-cyan-500/20 flex flex-col justify-center">
          {showPublicSos ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <RadioTower className="w-5 h-5 text-red-400" />
                  Public Citizen SOS Intake
                </h3>
                <button
                  onClick={() => setShowPublicSos(false)}
                  className="text-xs text-cyan-300 hover:underline"
                >
                  Back to Login
                </button>
              </div>
              <p className="text-xs text-slate-400">
                Reports are queued as unverified until reviewed by an Emergency Operator. Phone numbers are masked.
              </p>

              {sosSentId && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-xs text-emerald-200">
                  SOS Report <b>{sosSentId}</b> submitted for operator verification.
                </div>
              )}

              <form onSubmit={handlePublicSosSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1">Emergency Type</label>
                    <select
                      value={sosCategory}
                      onChange={(e) => setSosCategory(e.target.value as EmergencyType)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    >
                      <option>Flood</option>
                      <option>Cyclone</option>
                      <option>Earthquake</option>
                      <option>Fire</option>
                      <option>Medical Emergency</option>
                      <option>Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1">People Affected</label>
                    <input
                      type="number"
                      min={1}
                      value={sosPeople}
                      onChange={(e) => setSosPeople(Number(e.target.value))}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Location *</label>
                  <input
                    type="text"
                    required
                    value={sosLocation}
                    onChange={(e) => setSosLocation(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Description *</label>
                  <textarea
                    rows={3}
                    required
                    value={sosDesc}
                    onChange={(e) => setSosDesc(e.target.value)}
                    placeholder="Describe hazard and urgent needs..."
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Optional Contact Phone</label>
                  <input
                    type="text"
                    value={sosContact}
                    onChange={(e) => setSosContact(e.target.value)}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-red-500 to-orange-600 text-white"
                >
                  Submit Public SOS
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex rounded-xl bg-slate-950/80 p-1 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFormError(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                    mode === 'login'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Operator Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setFormError(null);
                  }}
                  className={`flex-1 py-2 rounded-lg text-xs font-semibold transition ${
                    mode === 'signup'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {infoNotice && (
                <div className="p-3 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-xs text-cyan-100">
                  {infoNotice}
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4 text-xs">
                {mode === 'signup' && (
                  <div>
                    <label className="block text-slate-300 font-medium mb-1">Full Name *</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Rakesh Jella"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Email Address *</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="operator@organization.in"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-300 font-medium mb-1">Password *</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/20 hover:brightness-110 transition disabled:opacity-60"
                >
                  {submitting
                    ? 'Authenticating with Supabase...'
                    : mode === 'login'
                    ? 'Sign In to Command Centre'
                    : 'Register Supabase Account'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
