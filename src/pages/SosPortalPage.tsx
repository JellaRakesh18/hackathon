import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ImagePlus, MapPin, RadioTower, ShieldCheck } from 'lucide-react';
import { Coordinates, EmergencyType, SeverityLevel, SosStatus } from '../../shared/types';
import { useApp } from '../context/AppContext';
import { CommandMap } from '../components/CommandMap';
import { StatusBadge } from '../components/StatusBadge';
import { api } from '../services/api';

const TYPES: EmergencyType[] = [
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

export const SosPortalPage: React.FC = () => {
  const { state, setState, pushToast, role } = useApp();

  const [category, setCategory] = useState<EmergencyType>('Flood');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [location, setLocation] = useState('Vijayawada');
  const [pickedCoords, setPickedCoords] = useState<Coordinates>({ lat: 16.5062, lng: 80.648 });
  const [peopleAffected, setPeopleAffected] = useState(15);
  const [description, setDescription] = useState('');
  const [contact, setContact] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!state) return null;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setAttachmentName('');
      setAttachmentDataUrl('');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 450 * 1024) {
      pushToast({
        title: 'Invalid Photo',
        message: 'Choose a PNG, JPEG, or WebP file under 450 KB.',
        tone: 'warning',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentName(file.name);
        setAttachmentDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location.trim() || description.trim().length < 5) {
      pushToast({ title: 'Required Fields', message: 'Enter location and description (5+ chars).', tone: 'warning' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.submitSos({
        category,
        severity,
        location,
        coordinates: pickedCoords,
        description,
        peopleAffected,
        contact,
        attachmentName: attachmentName || undefined,
        attachmentDataUrl: attachmentDataUrl || undefined,
      });
      setState(res.state);
      setDescription('');
      setContact('');
      setAttachmentName('');
      setAttachmentDataUrl('');
      pushToast({
        title: 'SOS Confirmed & Queued',
        message: 'Report saved to backend and awaiting authorized operator verification.',
        tone: 'info',
      });
    } catch (err) {
      pushToast({ title: 'Submission Failed', message: String(err), tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (id: string, status: SosStatus, promoteToEmergency = false) => {
    if (role === 'Viewer') {
      pushToast({ title: 'Access Denied', message: 'Viewer role cannot verify SOS reports.', tone: 'warning' });
      return;
    }
    try {
      const next = await api.updateSos(id, { status, actorRole: role, promoteToEmergency });
      setState(next);
      pushToast({
        title: promoteToEmergency ? 'SOS Promoted to Confirmed Emergency' : `SOS Updated: ${status}`,
        message: `Updated ${id} as ${role}.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Update Failed', message: String(err), tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-2xl p-4 border-amber-500/30 bg-amber-500/5 flex items-start gap-3 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div>
          <b>Public SOS Verification Policy:</b> Public submissions enter as <b>Submitted (Unverified)</b> and are never treated as confirmed emergencies until verified by an authorized operator. Contact details are automatically masked for privacy.
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 glass-panel rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <RadioTower className="w-5 h-5 text-red-400" />
            <h2 className="text-lg font-bold text-white">Submit Public SOS Report</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as EmergencyType)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  {TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Severity</label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                >
                  {SEVERITIES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">People Affected</label>
                <input
                  type="number"
                  min={1}
                  value={peopleAffected}
                  onChange={(e) => setPeopleAffected(Number(e.target.value))}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Location Name *</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Landmark, street, ward, city..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-cyan-300">
                <MapPin className="w-3.5 h-3.5" />
                Picked Map Coords: {pickedCoords.lat}, {pickedCoords.lng}
              </span>
              <span className="text-[10px] text-slate-400">Click map below to update</span>
            </div>

            <div>
              <label className="block text-slate-300 font-medium mb-1">Situation Description *</label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Water depth, trapped people, urgent medical needs..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  Optional Contact (Auto-Masked)
                </label>
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Phone number (optional)"
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-slate-300 font-medium mb-1">Attach Photo (&lt;450KB)</label>
                <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-cyan-400 px-3 py-2 text-xs text-slate-300 cursor-pointer truncate">
                  <ImagePlus className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{attachmentName || 'Attach Image'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-gradient-to-r from-red-500 to-orange-600 text-white hover:brightness-110 transition"
            >
              {submitting ? 'Submitting SOS...' : 'Submit SOS Report'}
            </button>
          </form>
        </div>

        <div className="xl:col-span-7 space-y-4">
          <CommandMap
            state={state}
            heightClass="h-[270px]"
            onMapClick={(coords) => {
              setPickedCoords(coords);
              pushToast({
                title: 'Map Coordinates Selected',
                message: `Set SOS pin to ${coords.lat}, ${coords.lng}`,
                tone: 'info',
              });
            }}
          />

          <div className="glass-panel rounded-2xl p-5">
            <h3 className="text-base font-bold text-white mb-3">
              SOS Intake Queue ({(state.sosReports || []).length})
            </h3>
            <div className="space-y-3">
              {(state.sosReports || []).map((sos) => (
                <div key={sos.id} className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-code text-cyan-400 font-bold">{sos.id}</span>
                      <span className="font-semibold text-white">{sos.category} — {sos.location}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {sos.possibleDuplicateOf && (
                        <StatusBadge label={`Possible Dup: ${sos.possibleDuplicateOf}`} tone="high" />
                      )}
                      <StatusBadge label={sos.status} />
                    </div>
                  </div>

                  <p className="text-slate-300">{sos.description}</p>
                  {sos.attachmentDataUrl && (
                    <img
                      src={sos.attachmentDataUrl}
                      alt={sos.attachmentName || 'SOS field photo'}
                      className="max-h-28 rounded-lg border border-slate-700 object-cover"
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] text-slate-400">
                    <span>
                      Affected: <b className="text-white">{sos.peopleAffected}</b> • Coords: {sos.coordinates.lat}, {sos.coordinates.lng}
                      {sos.contactMasked && ` • Contact: ${sos.contactMasked}`}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={() => handleVerify(sos.id, 'Under Review')}
                        disabled={role === 'Viewer'}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 disabled:opacity-40"
                      >
                        Review
                      </button>
                      <button
                        onClick={() => handleVerify(sos.id, 'Verified')}
                        disabled={role === 'Viewer'}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 disabled:opacity-40"
                      >
                        <ShieldCheck className="w-3 h-3" /> Verify
                      </button>
                      <button
                        onClick={() => handleVerify(sos.id, 'Assigned', true)}
                        disabled={role === 'Viewer' || Boolean(sos.assignedEmergencyId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/20 text-cyan-200 border border-cyan-500/35 disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3 h-3" /> {sos.assignedEmergencyId ? `Linked ${sos.assignedEmergencyId}` : 'Promote to Incident'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
