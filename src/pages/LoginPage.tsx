import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Compass,
  ImagePlus,
  Loader2,
  Phone,
  RadioTower,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { EmergencyType, SeverityLevel, SosStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';

const SOS_CATEGORIES: EmergencyType[] = [
  'Flood',
  'Cyclone',
  'Earthquake',
  'Fire',
  'Medical Emergency',
  'Road accident',
  'Building damage',
  'Missing-person report',
  'Other',
];

const SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];

const COUNTRY_CODES = [
  { code: '+91', label: 'India (+91)' },
  { code: '+1', label: 'USA / Canada (+1)' },
  { code: '+44', label: 'United Kingdom (+44)' },
  { code: '+65', label: 'Singapore (+65)' },
  { code: '+971', label: 'UAE (+971)' },
];

export const LoginPage: React.FC = () => {
  const { sendPhoneOtp, verifyPhoneOtp, pushToast } = useApp();

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobileNumber, setMobileNumber] = useState('');
  const [formattedPhone, setFormattedPhone] = useState('');

  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [resendSeconds, setResendSeconds] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [phoneAuthStatus, setPhoneAuthStatus] = useState<{
    phoneEnabled: boolean;
    smsProvider: string | null;
    checking: boolean;
  }>({ phoneEnabled: true, smsProvider: null, checking: true });

  const checkPhoneProviderStatus = () => {
    setPhoneAuthStatus((prev) => ({ ...prev, checking: true }));
    api
      .getPhoneAuthStatus()
      .then((res) => {
        setPhoneAuthStatus({
          phoneEnabled: res.phoneEnabled,
          smsProvider: res.smsProvider,
          checking: false,
        });
      })
      .catch(() => {
        setPhoneAuthStatus((prev) => ({ ...prev, checking: false }));
      });
  };

  useEffect(() => {
    checkPhoneProviderStatus();
  }, []);

  // Public Citizen SOS Modal Toggle + Tracker + Judge Guide
  const [showPublicSos, setShowPublicSos] = useState(false);
  const [showJudgeGuide, setShowJudgeGuide] = useState(false);
  const [sosCategory, setSosCategory] = useState<EmergencyType>('Flood');
  const [sosSeverity, setSosSeverity] = useState<SeverityLevel>('High');
  const [sosLocation, setSosLocation] = useState('Vijayawada');
  const [sosPeople, setSosPeople] = useState(5);
  const [sosDesc, setSosDesc] = useState('');
  const [sosContact, setSosContact] = useState('');
  const [sosAttachmentName, setSosAttachmentName] = useState('');
  const [sosAttachmentDataUrl, setSosAttachmentDataUrl] = useState('');
  const [sosSubmitting, setSosSubmitting] = useState(false);
  const [sosSentId, setSosSentId] = useState<string | null>(null);
  const [trackIdInput, setTrackIdInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackedReport, setTrackedReport] = useState<{
    id: string;
    category: EmergencyType;
    severity: SeverityLevel;
    location: string;
    status: SosStatus;
    possibleDuplicateOf: string | null;
    assignedEmergencyId: string | null;
    attachmentName: string | null;
    submittedAt: string;
  } | null>(null);

  // 60-second resend countdown timer
  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const validateLocalPhone = (): { valid: boolean; e164: string; err?: string } => {
    const digits = mobileNumber.replace(/\D/g, '');
    if (countryCode === '+91') {
      if (!/^[6-9]\d{9}$/.test(digits)) {
        return {
          valid: false,
          e164: '',
          err: 'Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
        };
      }
      return { valid: true, e164: `+91${digits}` };
    }
    if (digits.length < 7 || digits.length > 14) {
      return { valid: false, e164: '', err: 'Please enter a valid mobile number (7-14 digits).' };
    }
    return { valid: true, e164: `${countryCode}${digits}` };
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const check = validateLocalPhone();
    if (!check.valid) {
      setFormError(check.err || 'Invalid mobile number.');
      return;
    }

    setSubmitting(true);
    try {
      await sendPhoneOtp(check.e164);
      setFormattedPhone(check.e164);
      setOtpDigits(['', '', '', '', '', '']);
      try {
        sessionStorage.setItem(`rescuenet_otp_until_${check.e164}`, String(Date.now() + 60000));
      } catch {
        // Ignore storage restrictions
      }
      setResendSeconds(60);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to send SMS OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setFormError(null);

    const enteredOTP = otpDigits.join('');
    if (!/^\d{6}$/.test(enteredOTP)) {
      setFormError('Please enter all 6 digits of your SMS OTP.');
      return;
    }

    setSubmitting(true);
    try {
      await verifyPhoneOtp(formattedPhone, enteredOTP);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-digit paste
    if (clean.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6 - index && i < clean.length; i++) {
        next[index + i] = clean[i];
      }
      setOtpDigits(next);
      const focusIdx = Math.min(5, index + clean.length);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean[0];
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleChangeNumber = () => {
    setStep('phone');
    setFormError(null);
    setOtpDigits(['', '', '', '', '', '']);
  };

  const handleSosImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSosAttachmentName('');
      setSosAttachmentDataUrl('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 450 * 1024) {
      pushToast({
        title: 'Invalid Attachment',
        message: 'Upload a PNG, JPEG, or WebP image under 450 KB.',
        tone: 'warning',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSosAttachmentName(file.name);
        setSosAttachmentDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePublicSosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSosSubmitting(true);
    try {
      const res = await api.submitSos({
        category: sosCategory,
        severity: sosSeverity,
        location: sosLocation,
        description: sosDesc,
        peopleAffected: sosPeople,
        contact: sosContact,
        attachmentName: sosAttachmentName || undefined,
        attachmentDataUrl: sosAttachmentDataUrl || undefined,
      });
      const sosObj = res.sos as { id?: string } | null;
      const newId = sosObj?.id || 'SOS-SUBMITTED';
      setSosSentId(newId);
      setTrackIdInput(newId);
      setSosDesc('');
      setSosContact('');
      setSosAttachmentName('');
      setSosAttachmentDataUrl('');
      pushToast({
        title: 'Public SOS Confirmed by Backend',
        message: `Report ${newId} saved and queued for operator verification.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'SOS Failed', message: err instanceof Error ? err.message : String(err), tone: 'error' });
    } finally {
      setSosSubmitting(false);
    }
  };

  const handleTrackReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    setTrackedReport(null);
    const clean = trackIdInput.trim().toUpperCase();
    if (!clean) return;
    setTrackingLoading(true);
    try {
      const res = await api.trackSos(clean);
      setTrackedReport(res);
    } catch (err) {
      setTrackError(err instanceof Error ? err.message : 'Unable to locate report ID.');
    } finally {
      setTrackingLoading(false);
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
                Mobile OTP Access &amp; Disaster Logistics Swarm
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Verify your mobile number via Supabase SMS OTP to access satellite GIS operations, AI Mission Planner, fleet telemetry, and supply coordination.
              </p>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <b className="text-white">Server-Enforced Role-Based Access</b>
                  <p className="text-slate-400 mt-0.5">
                    Every API request is verified via Supabase JWT and Postgres Row-Level Security (Administrator, Emergency Operator, Logistics Manager, Viewer).
                  </p>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <div>
                  <b className="text-white">6-Digit SMS Verification</b>
                  <p className="text-slate-400 mt-0.5">
                    New phone registrations start securely with read-only <b>Viewer</b> access until an Administrator assigns operational permissions.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-5 mt-5 border-t border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowPublicSos((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-200 border border-red-500/35 transition"
            >
              <RadioTower className="w-4 h-4 text-red-400" />
              {showPublicSos ? 'Back to Mobile OTP Login' : 'Submit & Track Public Citizen SOS (No Login)'}
            </button>
            <button
              type="button"
              onClick={() => setShowJudgeGuide((v) => !v)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800/90 hover:bg-slate-700 text-cyan-200 border border-cyan-500/30 transition"
            >
              <BookOpen className="w-4 h-4 text-cyan-400" />
              {showJudgeGuide ? 'Hide Hackathon Overview & Judge Guide' : 'Hackathon Overview & Judge Demo Guide'}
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
                  Confirmed by backend: SOS Report <b>{sosSentId}</b> saved and queued as Unverified (Simulated / Demo Queue).
                </div>
              )}

              <form onSubmit={handlePublicSosSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sos-category" className="block text-slate-300 mb-1">Emergency Category</label>
                    <select
                      id="sos-category"
                      name="sosCategory"
                      value={sosCategory}
                      onChange={(e) => setSosCategory(e.target.value as EmergencyType)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    >
                      {SOS_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="sos-severity" className="block text-slate-300 mb-1">Severity</label>
                    <select
                      id="sos-severity"
                      name="sosSeverity"
                      value={sosSeverity}
                      onChange={(e) => setSosSeverity(e.target.value as SeverityLevel)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    >
                      {SEVERITIES.map((sev) => (
                        <option key={sev} value={sev}>{sev}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sos-location" className="block text-slate-300 mb-1">Location *</label>
                    <input
                      id="sos-location"
                      name="sosLocation"
                      type="text"
                      required
                      value={sosLocation}
                      onChange={(e) => setSosLocation(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sos-people" className="block text-slate-300 mb-1">People Affected</label>
                    <input
                      id="sos-people"
                      name="sosPeople"
                      type="number"
                      min={1}
                      value={sosPeople}
                      onChange={(e) => setSosPeople(Number(e.target.value))}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="sos-desc" className="block text-slate-300 mb-1">Description *</label>
                  <textarea
                    id="sos-desc"
                    name="sosDesc"
                    rows={2}
                    required
                    minLength={5}
                    value={sosDesc}
                    onChange={(e) => setSosDesc(e.target.value)}
                    placeholder="Describe hazard and urgent needs..."
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sos-contact" className="block text-slate-300 mb-1">Optional Contact Phone</label>
                    <input
                      id="sos-contact"
                      name="sosContact"
                      type="text"
                      value={sosContact}
                      onChange={(e) => setSosContact(e.target.value)}
                      placeholder="+91 98..."
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sos-image" className="block text-slate-300 mb-1">Attach Photo (PNG/JPEG, &lt;450KB)</label>
                    <label
                      htmlFor="sos-image"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-cyan-400 px-3 py-2 text-slate-300 cursor-pointer truncate"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span className="truncate">{sosAttachmentName || 'Choose Image'}</span>
                    </label>
                    <input
                      id="sos-image"
                      name="sosImage"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleSosImageChange}
                      className="sr-only"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={sosSubmitting}
                  className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-red-500 to-orange-600 text-white disabled:opacity-60"
                >
                  {sosSubmitting ? 'Submitting to Database...' : 'Submit Public SOS'}
                </button>
              </form>

              {/* Public Report Tracker */}
              <div className="pt-3 border-t border-slate-800 space-y-2 text-xs">
                <form onSubmit={handleTrackReport} className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      id="sos-track-id"
                      name="trackId"
                      type="text"
                      aria-label="Track SOS Report ID"
                      value={trackIdInput}
                      onChange={(e) => setTrackIdInput(e.target.value)}
                      placeholder="Track Report ID (e.g. SOS-912)..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={trackingLoading}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-700 font-medium"
                  >
                    {trackingLoading ? '...' : 'Track'}
                  </button>
                </form>
                {trackError && <p className="text-red-300 text-[11px]">{trackError}</p>}
                {trackedReport && (
                  <div className="p-2.5 rounded-xl bg-slate-900/80 border border-cyan-500/30 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-code font-bold text-cyan-300">{trackedReport.id}</span>
                      <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 font-semibold">
                        Status: {trackedReport.status}
                      </span>
                    </div>
                    <p className="text-slate-300">
                      {trackedReport.category} ({trackedReport.severity}) • {trackedReport.location}
                    </p>
                    {trackedReport.assignedEmergencyId && (
                      <p className="text-emerald-300 text-[11px]">
                        Promoted to Incident: <b>{trackedReport.assignedEmergencyId}</b>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ) : step === 'phone' ? (
            <div className="space-y-5">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                  Step 1 of 2 • Phone Authentication
                </span>
                <h3 className="text-xl font-bold text-white mt-1">Sign In with Mobile Number</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Enter your mobile number to receive a 6-digit SMS verification code.
                </p>
              </div>

              {!phoneAuthStatus.checking && !phoneAuthStatus.phoneEnabled && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-100 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      Supabase Phone Auth Disabled
                    </span>
                    <button
                      type="button"
                      onClick={checkPhoneProviderStatus}
                      className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" /> Re-check
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Live project status: <b>Phone Provider = Off</b> (SMS adapter: <code>{phoneAuthStatus.smsProvider || 'none'}</code>). Enable <b>Phone</b> and enter Twilio credentials in{' '}
                    <a
                      href="https://supabase.com/dashboard/project/dfwulrjuaovprwseyfzw/auth/providers"
                      target="_blank"
                      rel="noreferrer"
                      className="text-cyan-300 underline"
                    >
                      Supabase Auth Providers
                    </a>{' '}
                    to send real SMS OTPs.
                  </p>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{formError}</span>
                </div>
              )}

              <form onSubmit={handleSendOtp} className="space-y-4 text-xs">
                <div>
                  <label htmlFor="login-mobile" className="block text-slate-300 font-medium mb-1.5">Country Code &amp; Mobile Number *</label>
                  <div className="flex gap-2">
                    <select
                      id="login-country-code"
                      name="countryCode"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                      aria-label="Country Code"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>

                    <div className="relative flex-1">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        id="login-mobile"
                        name="mobileNumber"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        required
                        maxLength={countryCode === '+91' ? 10 : 14}
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value.replace(/\D/g, ''))}
                        placeholder={countryCode === '+91' ? '9876543210' : 'Mobile digits'}
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white tracking-wider focus:border-cyan-400 focus:outline-none"
                      />
                    </div>
                  </div>
                  {countryCode === '+91' && (
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Format: 10-digit Indian mobile number (starts with 6–9).
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/25 hover:brightness-110 transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending SMS OTP...
                    </>
                  ) : (
                    'Continue'
                  )}
                </button>
              </form>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                    Step 2 of 2 • OTP Verification
                  </span>
                  <h3 className="text-xl font-bold text-white mt-1">Enter 6-Digit OTP</h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Sent to <b className="text-cyan-300 font-mono-code">{formattedPhone}</b>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleChangeNumber}
                  className="inline-flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 hover:underline shrink-0 mt-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Change Mobile Number
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div className="grid grid-cols-6 gap-2 sm:gap-3">
                  {otpDigits.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      aria-label={`OTP digit ${idx + 1}`}
                      className="h-12 sm:h-14 text-center text-lg font-bold font-mono-code rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 focus:outline-none text-white"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/25 hover:brightness-110 transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Verifying OTP...
                    </>
                  ) : (
                    'Verify OTP'
                  )}
                </button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-400">
                    {resendSeconds > 0 ? (
                      <>Resend OTP in <b className="text-cyan-300 font-mono-code">{resendSeconds}s</b></>
                    ) : (
                      'Did not receive the SMS?'
                    )}
                  </span>
                  <button
                    type="button"
                    disabled={resendSeconds > 0 || submitting}
                    onClick={() => handleSendOtp()}
                    className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Resend OTP
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Judge Architecture & Live Overview Modal */}
      {showJudgeGuide && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Hackathon Platform Overview"
        >
          <div className="glass-panel rounded-3xl p-6 max-w-3xl w-full max-h-[85vh] overflow-y-auto border-cyan-500/35 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-cyan-400" />
                <h3 className="text-base font-bold text-white">
                  RescueNet AI (PS-02) — Judge Architecture &amp; Live Demo Guide
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowJudgeGuide(false)}
                aria-label="Close Judge Guide"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1">
                <b className="text-cyan-300">1. Problem &amp; Beneficiaries</b>
                <p className="text-slate-300">
                  Solves slow, siloed disaster supply coordination across Indian cities (Vijayawada, Hyderabad, Chennai, Bengaluru, Anantapur) for EOC commanders, logistics teams, relief camps, and affected citizens.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1">
                <b className="text-cyan-300">2. 7-Agent Modular Swarm</b>
                <p className="text-slate-300">
                  Emergency Detection → Weather Intelligence → Supply Chain → Route Optimisation → Resource Allocation → Delivery Coordination → Master Orchestrator. Runs deterministic fallback safely and never dispatches vehicles without human confirmation.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1">
                <b className="text-cyan-300">3. Live Database &amp; Auth Security</b>
                <p className="text-slate-300">
                  Backed by 17 Supabase Postgres tables with Row-Level Security (`private.has_role`), server-enforced JWT verification, masked PII for `Viewer` &amp; Citizen SOS, OTP rate limiting, and `nosniff`/`DENY` headers.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-1">
                <b className="text-cyan-300">4. Live vs Simulated Clarity</b>
                <p className="text-slate-300">
                  <b>Live:</b> Esri satellite tiles, Open-Meteo weather telemetry, OSM Nominatim geocoding, Supabase Postgres SOS persistence.<br />
                  <b>Simulated:</b> Fleet GPS positions, emergency datasets, warehouse stocks, and route ETAs.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 space-y-1">
              <b className="text-white">Quick Judge Try-It-Now (No Login Required):</b>
              <p className="text-slate-200">
                Click <b>Submit &amp; Track Public Citizen SOS</b> to submit a real SOS report into Supabase Postgres, get a tracking ID (e.g. `SOS-942`), and track its verification status live using the Tracker box.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
